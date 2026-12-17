import { dialog } from 'electron'
import type { API } from 'zca-js'
import writeExcelFile from 'write-excel-file/node'
import type { GroupMember, MemberScanResult, SyncProgress } from '../shared/types'
import { loadAll } from './db'
import { getSettings } from './settings'
import { getApi } from './zalo'

const PROFILE_CHUNK = 100
const PHONE_CHUNK = 30
const MAX_PHONE_FAILURES = 3
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

let cancelled = false

export const cancelScan = (): void => {
  cancelled = true
}

type GroupInfo = Awaited<ReturnType<API['getGroupInfo']>>['gridInfoMap'][string]

const stripVersion = (id: string): string => id.replace(/_\d+$/, '')

/** Tùy nhóm mà Zalo điền danh sách thành viên ở memberIds, memVerList ("uid_phienban") hoặc chỉ currentMems */
function collectMemberIds(info: GroupInfo): { ids: string[]; currentMems: Map<string, GroupInfo['currentMems'][number]> } {
  const currentMems = new Map((info.currentMems ?? []).map((m) => [stripVersion(m.id), m]))
  const ids = [
    ...new Set([...(info.memberIds ?? []), ...(info.memVerList ?? []), ...currentMems.keys()].map(stripVersion))
  ]
  return { ids, currentMems }
}

/** UID các thành viên hiện có của nhóm (dùng để lọc người đã ở trong nhóm) */
export async function getGroupMemberIds(accountId: string, groupId: string): Promise<string[]> {
  const api = getApi(accountId)
  if (!api) throw new Error('Tài khoản chưa kết nối Zalo')
  const info = (await api.getGroupInfo(groupId)).gridInfoMap[groupId]
  if (!info) throw new Error('Không lấy được thông tin nhóm')
  return collectMemberIds(info).ids
}

/** Zalo có thể trả 84912345678, đổi về 0912345678 cho giống số trong danh bạ */
function normalizePhone(phone: string | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (!digits) return ''
  return digits.startsWith('84') && digits.length === 11 ? '0' + digits.slice(2) : digits
}

/**
 * Quét thành viên của một nhóm: UID, tên, vai trò và số điện thoại nếu có.
 * Số điện thoại lấy từ danh sách bạn bè đã đồng bộ, với người khác thì thử hỏi Zalo (thường bị ẩn)
 */
export async function scanGroupMembers(
  accountId: string,
  groupId: string,
  progress: (p: Omit<SyncProgress, 'accountId'>) => void
): Promise<MemberScanResult> {
  const api = getApi(accountId)
  if (!api) throw new Error('Tài khoản chưa kết nối Zalo')
  cancelled = false

  progress({ step: 'Đang lấy thông tin nhóm' })
  const info = (await api.getGroupInfo(groupId)).gridInfoMap[groupId]
  if (!info) throw new Error('Không lấy được thông tin nhóm')

  const { ids, currentMems } = collectMemberIds(info)
  if (ids.length === 0) {
    throw new Error('Zalo không trả về danh sách thành viên (nhóm báo ' + info.totalMember + ' thành viên)')
  }

  const friendPhones = new Map(loadAll(accountId).friends.map((f) => [f.userId, normalizePhone(f.phoneNumber)]))
  const profiles = new Map<string, { displayName: string; zaloName: string }>()

  for (let i = 0; i < ids.length && !cancelled; i += PROFILE_CHUNK) {
    try {
      const res = await api.getGroupMembersInfo(ids.slice(i, i + PROFILE_CHUNK))
      for (const p of Object.values(res.profiles ?? {})) {
        profiles.set(stripVersion(p.id), { displayName: p.displayName, zaloName: p.zaloName })
      }
    } catch {
      /* thiếu tên thì vẫn xuất UID */
    }
    progress({ step: 'Đang lấy danh sách thành viên', done: Math.min(i + PROFILE_CHUNK, ids.length), total: ids.length })
    await sleep(300)
  }

  const members: GroupMember[] = ids.map((id) => {
    const profile = profiles.get(id)
    const mem = currentMems.get(id)
    return {
      userId: id,
      displayName: profile?.displayName ?? mem?.dName ?? '',
      zaloName: profile?.zaloName ?? mem?.zaloName ?? '',
      role: id === info.creatorId ? 'Trưởng nhóm' : (info.adminIds ?? []).includes(id) ? 'Phó nhóm' : 'Thành viên',
      isFriend: friendPhones.has(id),
      phoneNumber: friendPhones.get(id) ?? ''
    }
  })

  const needPhone = members.filter((m) => !m.phoneNumber)
  let failures = 0
  for (let i = 0; i < needPhone.length && !cancelled && failures < MAX_PHONE_FAILURES; i += PHONE_CHUNK) {
    const chunk = needPhone.slice(i, i + PHONE_CHUNK)
    try {
      const { changed_profiles } = await api.getUserInfo(chunk.map((m) => m.userId))
      for (const m of chunk) m.phoneNumber = normalizePhone(changed_profiles[m.userId]?.phoneNumber)
      failures = 0
    } catch {
      failures++
    }
    progress({ step: 'Đang tìm số điện thoại', done: Math.min(i + PHONE_CHUNK, needPhone.length), total: needPhone.length })
    await sleep(500)
  }

  if (cancelled) throw new Error('Đã hủy quét')
  if (getSettings().group.excludeAdmins) {
    const kept = members.filter((m) => m.role === 'Thành viên')
    return { groupName: info.name, members: kept, excludedAdmins: members.length - kept.length }
  }
  return { groupName: info.name, members, excludedAdmins: 0 }
}

const header = (value: string): { value: string; fontWeight: 'bold'; backgroundColor: string } => ({
  value,
  fontWeight: 'bold',
  backgroundColor: '#FED7AA'
})

const text = (value: string): { value: string; type: StringConstructor } | null =>
  value ? { value, type: String } : null

/** Hỏi nơi lưu rồi ghi file Excel. UID và số điện thoại là ô văn bản nên không mất số 0 đầu. Trả về đường dẫn hoặc null nếu hủy */
export async function exportMembersXlsx(groupName: string, members: GroupMember[]): Promise<string | null> {
  const safe = groupName.replace(/[\\/:*?"<>|]/g, '_')
  const res = await dialog.showSaveDialog({
    defaultPath: 'thanh-vien-' + safe + '-' + new Date().toISOString().slice(0, 10) + '.xlsx',
    filters: [{ name: 'Excel', extensions: ['xlsx'] }]
  })
  if (res.canceled || !res.filePath) return null

  const rows = [
    ['STT', 'UID', 'Tên hiển thị', 'Tên Zalo', 'Số điện thoại', 'Vai trò', 'Bạn bè'].map(header),
    ...members.map((m, i) => [
      { value: i + 1 },
      text(m.userId),
      text(m.displayName),
      text(m.zaloName),
      text(m.phoneNumber),
      text(m.role),
      text(m.isFriend ? 'Có' : 'Không')
    ])
  ]
  await writeExcelFile(rows as never, {
    sheet: 'Thành viên',
    columns: [{ width: 6 }, { width: 24 }, { width: 28 }, { width: 28 }, { width: 16 }, { width: 14 }, { width: 10 }],
    stickyRowsCount: 1
  }).toFile(res.filePath)
  return res.filePath
}
