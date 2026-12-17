import type { API } from 'zca-js'
import { classifyError, errorText } from '../shared/errors'
import { createPacer } from '../shared/settings'
import type { GroupOpInput, GroupOpResult, SyncProgress } from '../shared/types'
import { release, tryAcquire } from './accountLock'
import { startNextQueued } from './campaign'
import { getAccountBlock, setAccountBlock } from './db'
import { getGroupMemberIds } from './groupScan'
import { getSettings } from './settings'
import { getApi, markOffline, notifyAccountsChanged } from './zalo'

const HOLDER = 'groupop'
const MAX_NETWORK_FAILURES = 3
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const randomMs = (minSec: number, maxSec: number): number => (minSec + Math.random() * (maxSec - minSec)) * 1000

type Progress = (p: Omit<SyncProgress, 'accountId'>) => void
type Person = { userId: string; name?: string }
type Prepared = { people: Person[]; stopReason: string | null }

let cancelled = false
export const cancelGroupOp = (): void => {
  cancelled = true
}

/** Kiểm tra tài khoản được phép gửi và giành quyền gửi. Ném lỗi nếu tài khoản đang nghỉ hoặc đang chạy chiến dịch */
function begin(accountId: string): API {
  const api = getApi(accountId)
  if (!api) throw new Error('Tài khoản chưa kết nối Zalo')
  const block = getAccountBlock(accountId)
  if (block) {
    throw new Error('Tài khoản tạm nghỉ đến ' + new Date(block.until).toLocaleString('vi-VN') + ': ' + block.reason)
  }
  if (!tryAcquire(accountId, HOLDER)) {
    throw new Error('Tài khoản đang chạy chiến dịch hoặc một thao tác nhóm khác. Hãy tạm dừng hoặc đợi xong rồi thử lại')
  }
  cancelled = false
  return api
}

function end(accountId: string): void {
  release(accountId, HOLDER)
  startNextQueued(accountId)
}

/**
 * Nếu lỗi là của cả tài khoản (Zalo giới hạn, hết phiên đăng nhập) thì xử lý tài khoản và trả về lý do dừng.
 * Trả về null nếu chỉ là lỗi của riêng người đó
 */
function fatalReason(accountId: string, err: unknown): string | null {
  const kind = classifyError(err)
  if (kind === 'account') {
    const hours = getSettings().safety.cooldownHours
    setAccountBlock(accountId, Date.now() + hours * 3_600_000, errorText(err))
    notifyAccountsChanged()
    return 'Zalo báo giới hạn: ' + errorText(err) + '. Tài khoản tạm nghỉ ' + hours + ' giờ'
  }
  if (kind === 'session') {
    markOffline(accountId)
    return 'Phiên đăng nhập Zalo đã hết hạn, hãy kết nối lại tài khoản'
  }
  return null
}

/** Những người chưa được xử lý khi thao tác bị dừng giữa chừng được ghi là "bỏ qua" kèm lý do */
function markUnprocessed(people: Person[], results: GroupOpResult[], reason: string): void {
  const done = new Set(results.map((r) => r.userId))
  for (const p of people) {
    if (!done.has(p.userId)) results.push({ ...p, ok: false, skipped: true, error: 'Chưa xử lý: ' + reason })
  }
}

/**
 * Chuẩn bị danh sách cần xử lý: tra số điện thoại ra UID, bỏ người đã ở trong nhóm và người trùng.
 * Người bị loại hoặc không tra được ghi thẳng vào results
 */
async function prepare(
  api: API,
  accountId: string,
  groupId: string,
  input: GroupOpInput,
  progress: Progress,
  results: GroupOpResult[]
): Promise<Prepared> {
  progress({ step: 'Đang kiểm tra thành viên hiện có của nhóm' })
  let inGroup = new Set<string>()
  try {
    inGroup = new Set(await getGroupMemberIds(accountId, groupId))
  } catch {
    /* không đọc được thì bỏ qua bước lọc, Zalo vẫn sẽ báo lỗi với người đã ở trong nhóm */
  }

  const queue = new Map<string, Person>()
  const enqueue = (person: Person): void => {
    if (inGroup.has(person.userId)) {
      results.push({ ...person, ok: false, skipped: true, error: 'Đã ở trong nhóm' })
    } else if (!queue.has(person.userId)) queue.set(person.userId, person)
  }

  for (const userId of input.userIds) enqueue({ userId })

  const phones = [...new Set(input.phones)]
  let stopReason: string | null = null
  for (let i = 0; i < phones.length && !cancelled; i++) {
    const phone = phones[i]
    try {
      const user = await api.findUser(phone)
      if (!user?.uid) throw new Error('Không tìm thấy tài khoản Zalo với số này')
      enqueue({ userId: user.uid, name: (user.display_name || user.zalo_name || phone) + ' (' + phone + ')' })
    } catch (err) {
      stopReason = fatalReason(accountId, err)
      if (stopReason) {
        for (const rest of phones.slice(i)) {
          results.push({ userId: rest, name: rest, ok: false, skipped: true, error: 'Chưa tra số: ' + stopReason })
        }
        break
      }
      results.push({ userId: phone, name: phone, ok: false, error: errorText(err) })
    }
    progress({ step: 'Đang tra số điện thoại', done: i + 1, total: phones.length })
    if (i < phones.length - 1) await sleep(randomMs(1.5, 3))
  }

  return { people: [...queue.values()], stopReason }
}

/** Thêm trực tiếp người vào nhóm, gửi theo từng lô nhỏ để biết người nào bị Zalo từ chối */
export async function addMembers(
  accountId: string,
  groupId: string,
  input: GroupOpInput,
  progress: Progress
): Promise<GroupOpResult[]> {
  const api = begin(accountId)
  try {
    const results: GroupOpResult[] = []
    const { people, stopReason: prepStop } = await prepare(api, accountId, groupId, input, progress, results)
    if (prepStop) {
      markUnprocessed(people, results, prepStop)
      return results
    }

    const pacer = createPacer(() => getSettings().group)
    const batch = getSettings().group.maxPerBatch
    let stopReason: string | null = null
    let networkFailures = 0

    for (let i = 0; i < people.length; i += batch) {
      if (cancelled) break
      const chunk = people.slice(i, i + batch)
      try {
        const res = await api.addUserToGroup(
          chunk.map((p) => p.userId),
          groupId
        )
        const failed = new Set(res.errorMembers ?? [])
        const codeOf = new Map<string, string>()
        for (const [code, ids] of Object.entries(res.error_data ?? {})) for (const id of ids) codeOf.set(id, code)
        for (const p of chunk) {
          if (failed.has(p.userId) || codeOf.has(p.userId)) {
            results.push({ ...p, ok: false, error: 'Zalo từ chối (mã lỗi ' + (codeOf.get(p.userId) ?? '?') + ')' })
          } else results.push({ ...p, ok: true })
        }
        networkFailures = 0
      } catch (err) {
        stopReason = fatalReason(accountId, err)
        if (!stopReason && classifyError(err) === 'network' && ++networkFailures >= MAX_NETWORK_FAILURES) {
          stopReason = 'Mất kết nối mạng hoặc Zalo không phản hồi: ' + errorText(err)
        }
        if (stopReason) break
        for (const p of chunk) results.push({ ...p, ok: false, error: errorText(err) })
      }
      progress({ step: 'Đang thêm vào nhóm', done: Math.min(i + batch, people.length), total: people.length })
      const wait = pacer.next(chunk.length)
      if (i + batch < people.length) await sleep(wait * 1000)
    }
    if (stopReason) markUnprocessed(people, results, stopReason)
    return results
  } finally {
    end(accountId)
  }
}

/** Gửi lời mời vào nhóm cho từng người, họ cần đồng ý mới vào nhóm */
export async function inviteMembers(
  accountId: string,
  groupId: string,
  input: GroupOpInput,
  progress: Progress
): Promise<GroupOpResult[]> {
  const api = begin(accountId)
  try {
    const results: GroupOpResult[] = []
    const { people, stopReason: prepStop } = await prepare(api, accountId, groupId, input, progress, results)
    if (prepStop) {
      markUnprocessed(people, results, prepStop)
      return results
    }

    const pacer = createPacer(() => getSettings().group)
    let stopReason: string | null = null
    let networkFailures = 0

    for (let i = 0; i < people.length; i++) {
      if (cancelled) break
      const p = people[i]
      try {
        const res = await api.inviteUserToGroups(p.userId, groupId)
        const r = res.grid_message_map?.[groupId]
        if (!r || r.error_code === 0) results.push({ ...p, ok: true })
        else results.push({ ...p, ok: false, error: r.error_message || 'Mã lỗi ' + r.error_code })
        networkFailures = 0
      } catch (err) {
        stopReason = fatalReason(accountId, err)
        if (!stopReason && classifyError(err) === 'network' && ++networkFailures >= MAX_NETWORK_FAILURES) {
          stopReason = 'Mất kết nối mạng hoặc Zalo không phản hồi: ' + errorText(err)
        }
        if (stopReason) break
        results.push({ ...p, ok: false, error: errorText(err) })
      }
      progress({ step: 'Đang gửi lời mời vào nhóm', done: i + 1, total: people.length })
      const wait = pacer.next()
      if (i < people.length - 1) await sleep(wait * 1000)
    }
    if (stopReason) markUnprocessed(people, results, stopReason)
    return results
  } finally {
    end(accountId)
  }
}
