import { BrowserWindow } from 'electron'
import { ThreadType } from 'zca-js'
import { existsSync } from 'fs'
import { basename } from 'path'
import { classifyError, errorText, TargetError } from '../shared/errors'
import { createPacer } from '../shared/settings'
import { honorificFor, renderTemplate } from '../shared/template'
import type { Campaign, CampaignTarget, TodayStats } from '../shared/types'
import { holderOf, release, tryAcquire } from './accountLock'
import { removeAttachments } from './attachments'
import {
  campaignIdsOfAccount,
  countSentSince,
  deleteCampaign,
  dueScheduledCampaigns,
  getCampaign,
  hasScheduledWithin,
  markTarget,
  markTargetPending,
  markTargetSending,
  nextPendingTarget,
  queuedCampaignIds,
  renameTarget,
  retryFailedTargets,
  setCampaignNote,
  setCampaignStatus
} from './campaignDb'
import { getAccountBlock, getGender, setAccountBlock } from './db'
import { setPowerReason } from './power'
import { log } from './logger'
import { getSettings } from './settings'
import { getApi, markOffline, notifyAccountsChanged } from './zalo'

/** Lỗi chưa phân loại được liên tiếp bao nhiêu lần thì tự dừng */
const MAX_UNKNOWN_FAILURES = 5
/** Lỗi của người nhận liên tiếp bao nhiêu lần thì dừng để người dùng kiểm tra (danh sách có thể sai hàng loạt) */
const MAX_TARGET_FAILURES = 20
const MAX_NETWORK_FAILURES = 3
const NETWORK_BACKOFF_SECONDS = 30
const STARTABLE = ['draft', 'scheduled', 'paused']

type Control = { stop: boolean }
const running = new Map<number, Control>()

const holderKey = (id: number): string => 'campaign:' + id
const fmtTime = (t: number): string => new Date(t).toLocaleString('vi-VN')

function notify(): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('campaign:changed')
}

function startOfToday(): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function msUntilTomorrow(): number {
  const d = new Date()
  d.setHours(24, 0, 5, 0)
  return d.getTime() - Date.now()
}

/** Ngủ nhưng thoát sớm khi chiến dịch bị tạm dừng hoặc hủy */
async function sleepUnlessStopped(ms: number, ctl: Control): Promise<void> {
  const end = Date.now() + ms
  while (!ctl.stop && Date.now() < end) {
    await new Promise((r) => setTimeout(r, Math.min(1000, end - Date.now())))
  }
}

const honorific = (gender: number | null | undefined, isGroup: boolean): string =>
  honorificFor(gender, isGroup, getSettings().message.genderPersonalization)

/** Gửi cho một người và trả về nội dung thật đã gửi (sau khi thay biến) để lưu vào nhật ký */
async function sendOne(campaign: Campaign, target: CampaignTarget): Promise<string> {
  const api = getApi(campaign.accountId)
  if (!api) throw new Error('Tài khoản chưa kết nối Zalo')
  if (campaign.kind === 'friend') {
    // threadId là số điện thoại: tra người dùng rồi gửi lời mời kèm lời nhắn dùng chung
    const user = await api.findUser(target.threadId)
    if (!user?.uid) throw new TargetError('Không tìm thấy tài khoản Zalo với số này')
    const display = user.display_name || user.zalo_name || target.threadId
    renameTarget(target.id, display)
    const text = renderTemplate(campaign.template, display, honorific(user.gender, false))
    await api.sendFriendRequest(text, user.uid)
    return text
  }
  const text = renderTemplate(
    campaign.template,
    target.name,
    honorific(getGender(campaign.accountId, target.threadId), target.threadType === 1)
  )
  await api.sendMessage(
    { msg: text, attachments: campaign.attachments.length ? campaign.attachments : undefined },
    target.threadId,
    target.threadType === 1 ? ThreadType.Group : ThreadType.User
  )
  return text
}

async function runLoop(id: number, ctl: Control): Promise<void> {
  let unknownFailures = 0
  let targetFailures = 0
  let networkFailures = 0
  const first = getCampaign(id)
  if (!first) return
  // Nhịp gửi lấy từ Cấu hình mỗi lần nên chỉnh xong áp dụng ngay cho chiến dịch đang chạy
  const pacer = createPacer(() => getSettings()[first.kind === 'friend' ? 'friend' : 'message'])

  while (!ctl.stop) {
    const campaign = getCampaign(id)
    if (!campaign) return

    if (!getApi(campaign.accountId)) {
      setCampaignStatus(id, 'paused', 'Tài khoản của chiến dịch chưa kết nối Zalo')
      return
    }

    const block = getAccountBlock(campaign.accountId)
    if (block) {
      setCampaignStatus(id, 'paused', 'Tài khoản tạm nghỉ đến ' + fmtTime(block.until) + ': ' + block.reason)
      return
    }

    if (countSentSince(campaign.accountId, campaign.kind, startOfToday()) >= campaign.dailyLimit) {
      setCampaignNote(id, 'Đã đạt giới hạn trong ngày, chờ sang ngày mới')
      notify()
      await sleepUnlessStopped(msUntilTomorrow(), ctl)
      continue
    }

    const target = nextPendingTarget(id)
    if (!target) {
      setCampaignStatus(id, 'done')
      return
    }

    let sentUnits = 0
    markTargetSending(target.id)
    try {
      const sentText = await sendOne(campaign, target)
      markTarget(target.id, 'sent', null, sentText)
      sentUnits = 1
      unknownFailures = targetFailures = networkFailures = 0
    } catch (err) {
      const kind = classifyError(err)
      const text = errorText(err)

      if (kind === 'account') {
        // Không phải lỗi của người nhận nên giữ mục này ở trạng thái chờ gửi, cho tài khoản nghỉ rồi mới gửi lại
        const hours = getSettings().safety.cooldownHours
        const until = Date.now() + hours * 3_600_000
        markTargetPending(target.id)
        setAccountBlock(campaign.accountId, until, text)
        log.warn('Chiến dịch #' + id + ': Zalo báo giới hạn, tài khoản nghỉ ' + hours + ' giờ. ' + text)
        setCampaignStatus(id, 'paused', 'Zalo báo giới hạn: ' + text + '. Tài khoản tạm nghỉ ' + hours + ' giờ')
        notifyAccountsChanged()
        return
      }
      if (kind === 'session') {
        markTargetPending(target.id)
        markOffline(campaign.accountId)
        log.warn('Chiến dịch #' + id + ': phiên đăng nhập hết hạn. ' + text)
        setCampaignStatus(id, 'paused', 'Phiên đăng nhập Zalo đã hết hạn, hãy kết nối lại tài khoản')
        return
      }
      if (kind === 'network') {
        markTargetPending(target.id)
        log.warn('Chiến dịch #' + id + ': lỗi mạng. ' + text)
        networkFailures++
        if (networkFailures >= MAX_NETWORK_FAILURES) {
          setCampaignStatus(id, 'paused', 'Mất kết nối mạng hoặc Zalo không phản hồi: ' + text)
          return
        }
        const wait = NETWORK_BACKOFF_SECONDS * networkFailures
        setCampaignNote(id, 'Lỗi mạng, thử lại sau ' + wait + ' giây')
        notify()
        await sleepUnlessStopped(wait * 1000, ctl)
        continue
      }

      // Lỗi của riêng người nhận (hoặc chưa phân loại được): ghi lại và gửi tiếp
      markTarget(target.id, 'failed', text)
      log.info('Chiến dịch #' + id + ': mục #' + target.id + ' lỗi (' + kind + '). ' + text)
      if (kind === 'target') targetFailures++
      else unknownFailures++
      if (!ctl.stop && unknownFailures >= MAX_UNKNOWN_FAILURES) {
        setCampaignStatus(id, 'paused', 'Tự dừng do ' + unknownFailures + ' lần gửi lỗi không rõ nguyên nhân liên tiếp')
        return
      }
      if (!ctl.stop && targetFailures >= MAX_TARGET_FAILURES) {
        setCampaignStatus(id, 'paused', 'Tự dừng do ' + targetFailures + ' người nhận lỗi liên tiếp, hãy kiểm tra lại danh sách')
        return
      }
    }
    if (!ctl.stop) setCampaignNote(id, null)
    notify()

    if (!nextPendingTarget(id)) {
      setCampaignStatus(id, 'done')
      return
    }
    await sleepUnlessStopped(pacer.next(sentUnits) * 1000, ctl)
  }
}

/** Tên việc đang giữ quyền gửi của tài khoản, dùng trong thông báo hàng chờ */
function holderLabel(accountId: string): string {
  const h = holderOf(accountId)
  if (h?.startsWith('campaign:')) {
    const c = getCampaign(Number(h.slice('campaign:'.length)))
    return c ? 'chiến dịch "' + c.name + '"' : 'một chiến dịch khác'
  }
  return h === 'test' ? 'một tin gửi thử' : 'thao tác thêm/mời nhóm'
}

/**
 * Bắt đầu hoặc tiếp tục chiến dịch. Mỗi tài khoản chỉ chạy một việc một lúc nên nếu tài khoản đang bận,
 * chiến dịch được xếp vào hàng chờ. Trả về thông báo lỗi nếu không chạy được (tài khoản nghỉ, chưa kết nối)
 */
export function startCampaign(id: number, fromQueue = false): string | null {
  const campaign = getCampaign(id)
  if (!campaign || running.has(id)) return null
  if (!STARTABLE.includes(campaign.status) && !(fromQueue && campaign.status === 'queued')) return null

  const refuse = (message: string): string => {
    setCampaignStatus(id, 'paused', message)
    notify()
    return message
  }

  const missing = campaign.attachments.find((p) => !existsSync(p))
  if (missing) return refuse('File đính kèm không còn tồn tại: ' + basename(missing))

  const block = getAccountBlock(campaign.accountId)
  if (block) return refuse('Tài khoản tạm nghỉ đến ' + fmtTime(block.until) + ': ' + block.reason)
  if (!getApi(campaign.accountId)) return refuse('Tài khoản chưa kết nối Zalo')

  if (!tryAcquire(campaign.accountId, holderKey(id))) {
    setCampaignStatus(id, 'queued', 'Chờ ' + holderLabel(campaign.accountId) + ' xong')
    notify()
    return null
  }

  const ctl: Control = { stop: false }
  running.set(id, ctl)
  setCampaignStatus(id, 'running')
  log.info('Chiến dịch #' + id + ' (' + campaign.kind + ') bắt đầu chạy')
  notify()
  void runLoop(id, ctl)
    .catch((err) => {
      log.error('Chiến dịch #' + id + ' lỗi ngoài dự kiến: ' + errorText(err))
      setCampaignStatus(id, 'paused', 'Lỗi: ' + errorText(err))
    })
    .finally(() => {
      log.info('Chiến dịch #' + id + ' dừng với trạng thái ' + getCampaign(id)?.status)
      running.delete(id)
      release(campaign.accountId, holderKey(id))
      notify()
      startNextQueued(campaign.accountId)
    })
  return null
}

/** Khi tài khoản rảnh, chạy chiến dịch xếp hàng lâu nhất của tài khoản đó */
export function startNextQueued(accountId: string): void {
  if (holderOf(accountId)) return
  for (const id of queuedCampaignIds(accountId)) {
    startCampaign(id, true)
    if (holderOf(accountId)) return
  }
}

export function pauseCampaign(id: number): void {
  const ctl = running.get(id)
  if (ctl) ctl.stop = true
  else if (getCampaign(id)?.status !== 'queued') return
  setCampaignStatus(id, 'paused')
  notify()
}

export function cancelCampaign(id: number): void {
  const ctl = running.get(id)
  if (ctl) ctl.stop = true
  const campaign = getCampaign(id)
  if (campaign && campaign.status !== 'done') setCampaignStatus(id, 'cancelled')
  notify()
}

export function retryFailed(id: number): void {
  const campaign = getCampaign(id)
  if (!campaign || running.has(id)) return
  retryFailedTargets(id)
  if (campaign.status === 'done' || campaign.status === 'cancelled') setCampaignStatus(id, 'paused')
  notify()
}

export function isRunning(id: number): boolean {
  return running.has(id)
}

/** Quá giờ hẹn bao lâu thì không tự chạy nữa (ví dụ máy tắt đúng giờ hẹn rồi mở lại giữa đêm) */
const STALE_SCHEDULE_MS = 2 * 3_600_000

/** Phạm vi "sắp đến": chiến dịch hẹn giờ trong vòng bao lâu thì giữ máy thức */
const KEEP_AWAKE_AHEAD_MS = 24 * 3_600_000

/** Giữ máy thức khi có chiến dịch hẹn giờ sắp đến (nếu bật trong Cấu hình) */
function updateScheduleAwake(): void {
  setPowerReason('schedule', getSettings().app.keepAwakeForSchedule && hasScheduledWithin(KEEP_AWAKE_AHEAD_MS))
}

export function startScheduler(): void {
  updateScheduleAwake()
  setInterval(() => {
    updateScheduleAwake()
    for (const { id, scheduledAt } of dueScheduledCampaigns(Date.now())) {
      if (Date.now() - scheduledAt > STALE_SCHEDULE_MS) {
        setCampaignStatus(id, 'paused', 'Đã quá giờ hẹn (' + fmtTime(scheduledAt) + ') nên không tự chạy. Bấm Tiếp tục nếu vẫn muốn gửi')
        log.warn('Chiến dịch #' + id + ' quá giờ hẹn, chuyển sang tạm dừng')
        notify()
      } else {
        // App vừa mở thì tài khoản có thể chưa đăng nhập lại xong: chờ lượt kiểm tra sau, không dừng chiến dịch.
        // Nếu tài khoản không kết nối được, chiến dịch sẽ bị đánh dấu quá giờ hẹn ở trên sau 2 giờ
        const campaign = getCampaign(id)
        if (campaign && !getApi(campaign.accountId)) {
          const waiting = 'Đến giờ hẹn nhưng tài khoản chưa kết nối Zalo, đang chờ để chạy'
          if (campaign.note !== waiting) {
            setCampaignNote(id, waiting)
            notify()
          }
          continue
        }
        startCampaign(id)
      }
    }
  }, 15_000)
}

/** Dừng và xóa mọi chiến dịch của một tài khoản (dùng khi gỡ tài khoản) */
export function purgeAccountCampaigns(accountId: string): void {
  for (const id of campaignIdsOfAccount(accountId)) {
    const ctl = running.get(id)
    if (ctl) ctl.stop = true
    deleteCampaign(id)
    removeAttachments(id)
  }
  notify()
}

export function todayStats(accountId: string): TodayStats {
  const since = startOfToday()
  return {
    message: countSentSince(accountId, 'message', since),
    friend: countSentSince(accountId, 'friend', since)
  }
}

/** Gửi tin thử cho chính tài khoản đang dùng để xem tin hiển thị thế nào (không tính vào hạn mức chiến dịch) */
export async function sendTest(
  accountId: string,
  template: string,
  attachments: string[],
  recipient: { userId: string; name: string } | null
): Promise<void> {
  const api = getApi(accountId)
  if (!api) throw new Error('Tài khoản chưa kết nối Zalo')
  const missing = attachments.find((p) => !existsSync(p))
  if (missing) throw new Error('File đính kèm không còn tồn tại: ' + basename(missing))
  const block = getAccountBlock(accountId)
  if (block) throw new Error('Tài khoản tạm nghỉ đến ' + fmtTime(block.until) + ': ' + block.reason)
  if (!tryAcquire(accountId, 'test')) {
    throw new Error('Tài khoản đang chạy ' + holderLabel(accountId) + '. Hãy đợi xong rồi gửi thử')
  }
  try {
    const { profile } = await api.fetchAccountInfo()
    // Mặc định gửi cho chính mình, hoặc cho một người bạn được chọn nếu Zalo không cho gửi tin cho chính mình
    const to = recipient ?? { userId: profile.userId, name: profile.displayName }
    const gender = recipient ? getGender(accountId, recipient.userId) : profile.gender
    const text = renderTemplate(template, to.name, honorific(gender, false))
    try {
      await api.sendMessage(
        { msg: '[Gửi thử] ' + text, attachments: attachments.length ? attachments : undefined },
        to.userId,
        ThreadType.User
      )
    } catch (err) {
      log.warn('Gửi thử lỗi (' + (recipient ? 'người bạn được chọn' : 'chính mình') + ', ' + attachments.length + ' file đính kèm): ' + errorText(err))
      throw new Error(errorText(err))
    }
  } finally {
    release(accountId, 'test')
    startNextQueued(accountId)
  }
}
