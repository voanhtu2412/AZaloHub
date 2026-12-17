import { BrowserWindow, nativeImage } from 'electron'
import { statSync } from 'fs'
import { Zalo, LoginQRCallbackEventType, type API, type Credentials } from 'zca-js'
import { classifyError } from '../shared/errors'
import type {
  Account,
  AccountInfo,
  Friend,
  Group,
  Label,
  LoginEvent,
  MyRole,
  SyncProgress,
  SyncResult
} from '../shared/types'
import {
  clearLegacySession,
  loadLegacySession,
  loadSessions,
  removeSession,
  saveSession
} from './session'
import {
  deleteAccountData,
  getAccountBlock,
  listAccounts,
  replaceContacts,
  replaceFriends,
  replaceGroups,
  replaceLabels,
  upsertAccount
} from './db'

const GROUP_CHUNK = 50
const CONTACT_CHUNK = 30
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Các tài khoản đang đăng nhập, khóa theo userId */
const apis = new Map<string, API>()
let abortLogin: (() => unknown) | null = null

// zca-js không còn kèm sharp nên tự cung cấp hàm đọc kích thước ảnh bằng nativeImage của Electron
const createZalo = (): Zalo =>
  new Zalo({
    imageMetadataGetter: async (path) => {
      const img = nativeImage.createFromPath(path)
      if (img.isEmpty()) return null
      const { width, height } = img.getSize()
      return { width, height, size: statSync(path).size }
    }
  })

export const getApi = (accountId: string): API | null => apis.get(accountId) ?? null

export const getAccounts = (): Account[] =>
  listAccounts().map((a) => {
    const block = getAccountBlock(a.userId)
    return { ...a, online: apis.has(a.userId), blockedUntil: block?.until ?? null, blockReason: block?.reason ?? null }
  })

/** Báo cho giao diện tải lại danh sách tài khoản (trạng thái kết nối hoặc tạm nghỉ đã đổi) */
export function notifyAccountsChanged(): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('accounts:changed')
}

/** Phiên đăng nhập đã hỏng: bỏ kết nối đang giữ để giao diện hiện "Chưa kết nối" */
/** Chạy một thao tác Zalo, nếu lỗi là hết phiên đăng nhập thì đánh dấu tài khoản chưa kết nối rồi ném lại lỗi */
export async function guardSession<T>(accountId: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    if (classifyError(err) === 'session') markOffline(accountId)
    throw err
  }
}

export function markOffline(accountId: string): void {
  apis.delete(accountId)
  notifyAccountsChanged()
}

async function fetchProfile(a: API): Promise<AccountInfo> {
  const { profile } = await a.fetchAccountInfo()
  return { userId: profile.userId, displayName: profile.displayName, avatar: profile.avatar }
}

async function register(api: API, credentials: Credentials): Promise<AccountInfo> {
  const info = await fetchProfile(api)
  saveSession(info.userId, credentials)
  upsertAccount(info)
  apis.set(info.userId, api)
  return info
}

/** Đăng nhập lại tất cả tài khoản đã lưu. Tài khoản lỗi vẫn được giữ ở trạng thái offline */
export async function resumeAll(): Promise<Account[]> {
  const legacy = loadLegacySession()
  if (legacy) {
    try {
      await register(await createZalo().login(legacy), legacy)
    } catch {
      /* session cũ hỏng thì bỏ */
    }
    clearLegacySession()
  }

  const sessions = loadSessions()
  await Promise.allSettled(
    Object.entries(sessions)
      .filter(([id]) => !apis.has(id))
      .map(async ([id, credentials]) => {
        const api = await createZalo().login(credentials)
        apis.set(id, api)
      })
  )
  return getAccounts()
}

export async function reconnect(accountId: string): Promise<Account[]> {
  const credentials = loadSessions()[accountId]
  if (!credentials) throw new Error('Không còn session cho tài khoản này, hãy đăng nhập lại bằng QR')
  try {
    apis.set(accountId, await createZalo().login(credentials))
  } catch (err) {
    throw new Error('Kết nối lại thất bại: ' + (err instanceof Error ? err.message : String(err)))
  }
  return getAccounts()
}

export async function loginWithQR(emit: (e: LoginEvent) => void): Promise<void> {
  try {
    let credentials: Credentials | null = null
    const loggedIn = await createZalo().loginQR({}, (event) => {
      switch (event.type) {
        case LoginQRCallbackEventType.QRCodeGenerated: {
          abortLogin = event.actions.abort
          const img = event.data.image
          emit({ type: 'qr', image: img.startsWith('data:') ? img : 'data:image/png;base64,' + img })
          break
        }
        case LoginQRCallbackEventType.QRCodeScanned:
          abortLogin = event.actions.abort
          emit({ type: 'scanned', displayName: event.data.display_name, avatar: event.data.avatar })
          break
        case LoginQRCallbackEventType.QRCodeExpired:
          emit({ type: 'expired' })
          event.actions.retry()
          break
        case LoginQRCallbackEventType.QRCodeDeclined:
          emit({ type: 'declined' })
          break
        case LoginQRCallbackEventType.GotLoginInfo:
          credentials = {
            imei: event.data.imei,
            userAgent: event.data.userAgent,
            cookie: event.data.cookie
          }
          break
      }
    })
    abortLogin = null
    if (!credentials) throw new Error('Không nhận được thông tin đăng nhập')
    emit({ type: 'success', account: await register(loggedIn, credentials) })
  } catch (err) {
    abortLogin = null
    emit({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}

export function cancelLogin(): void {
  abortLogin?.()
  abortLogin = null
}

/** Gỡ tài khoản: xóa session và dữ liệu đồng bộ (chiến dịch do campaignDb xử lý riêng) */
export function removeAccount(accountId: string): void {
  apis.delete(accountId)
  removeSession(accountId)
  deleteAccountData(accountId)
}

type GroupInfo = Awaited<ReturnType<API['getGroupInfo']>>['gridInfoMap'][string]

/** Vai trò của tài khoản trong nhóm. ID có thể kèm hậu tố phiên bản (_0) nên so sánh sau khi bỏ hậu tố */
function roleIn(g: GroupInfo, accountId: string): MyRole {
  const same = (id: string): boolean => id.replace(/_\d+$/, '') === accountId
  if (same(g.creatorId ?? '')) return 'owner'
  if ((g.adminIds ?? []).some(same)) return 'admin'
  return 'member'
}

export async function syncAll(
  accountId: string,
  progress: (p: Omit<SyncProgress, 'accountId'>) => void
): Promise<SyncResult> {
  const a = getApi(accountId)
  if (!a) throw new Error('Tài khoản chưa kết nối Zalo')

  progress({ step: 'Đang lấy danh sách bạn bè' })
  const friends: Friend[] = (await a.getAllFriends()).map((u) => ({
    userId: u.userId,
    displayName: u.displayName,
    zaloName: u.zaloName,
    avatar: u.avatar,
    phoneNumber: u.phoneNumber,
    gender: u.gender ?? null
  }))
  replaceFriends(accountId, friends)

  progress({ step: 'Đang lấy danh sách nhóm' })
  const { gridVerMap } = await a.getAllGroups()
  const groupIds = Object.keys(gridVerMap)
  const groups: Group[] = []
  for (let i = 0; i < groupIds.length; i += GROUP_CHUNK) {
    const { gridInfoMap } = await a.getGroupInfo(groupIds.slice(i, i + GROUP_CHUNK))
    for (const g of Object.values(gridInfoMap)) {
      groups.push({
        groupId: g.groupId,
        name: g.name,
        avatar: g.avt,
        totalMember: g.totalMember,
        myRole: roleIn(g, accountId)
      })
    }
    progress({
      step: 'Đang lấy thông tin nhóm',
      done: Math.min(i + GROUP_CHUNK, groupIds.length),
      total: groupIds.length
    })
    await sleep(300)
  }
  replaceGroups(accountId, groups)

  progress({ step: 'Đang lấy nhãn' })
  const { labelData } = await a.getLabels()
  // Trong nhãn, ID nhóm được ghi kèm chữ "g" ở đầu, đổi về đúng groupId để khớp danh sách nhóm
  const groupIdSet = new Set(groups.map((g) => g.groupId))
  const normalize = (id: string): string => (id.startsWith('g') && groupIdSet.has(id.slice(1)) ? id.slice(1) : id)
  const labels: Label[] = labelData.map((l) => ({
    id: l.id,
    text: l.text,
    color: l.color,
    emoji: l.emoji,
    threadIds: [...new Set(l.conversations.map(normalize))]
  }))
  replaceLabels(accountId, labels)

  // Người có hội thoại gắn nhãn nhưng không phải bạn bè: hỏi Zalo để lấy tên hiển thị
  const friendIds = new Set(friends.map((f) => f.userId))
  const strangerIds = [
    ...new Set(
      labels
        .flatMap((l) => l.threadIds)
        .filter((id) => !friendIds.has(id) && !groupIdSet.has(id) && !id.startsWith('g'))
    )
  ]
  const contacts: Friend[] = []
  for (let i = 0; i < strangerIds.length; i += CONTACT_CHUNK) {
    progress({ step: 'Đang lấy thông tin hội thoại ngoài danh sách bạn bè', done: i, total: strangerIds.length })
    try {
      const { changed_profiles } = await a.getUserInfo(strangerIds.slice(i, i + CONTACT_CHUNK))
      for (const p of Object.values(changed_profiles)) {
        contacts.push({
          userId: p.userId,
          displayName: p.displayName || p.zaloName,
          zaloName: p.zaloName,
          avatar: p.avatar,
          phoneNumber: p.phoneNumber ?? '',
          gender: p.gender ?? null
        })
      }
    } catch {
      /* không lấy được thì để hiện là hội thoại không rõ */
    }
    await sleep(400)
  }
  replaceContacts(accountId, contacts)

  return { friends: friends.length, groups: groups.length, labels: labels.length }
}
