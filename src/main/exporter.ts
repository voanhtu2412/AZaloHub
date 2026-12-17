import { dialog } from 'electron'
import { writeFile } from 'fs/promises'
import type { ExportRequest } from '../shared/types'
import { loadAll } from './db'
import { getCampaign, listTargets } from './campaignDb'

const cell = (v: unknown): string => {
  const s = v == null ? '' : String(v)
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

/** Ép Excel hiểu là chữ để không mất số 0 đầu của số điện thoại hay đổi ID dài sang dạng khoa học */
const text = (v: string): string => (v ? '="' + v + '"' : '')

const time = (t: number | null): string => (t ? new Date(t).toLocaleString('vi-VN') : '')

/** Hỏi nơi lưu rồi ghi CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt). Trả về đường dẫn hoặc null nếu hủy */
async function saveCsv(defaultName: string, rows: string[][]): Promise<string | null> {
  const res = await dialog.showSaveDialog({
    defaultPath: defaultName + '.csv',
    filters: [{ name: 'CSV', extensions: ['csv'] }]
  })
  if (res.canceled || !res.filePath) return null
  const body = rows.map((r) => r.map(cell).join(',')).join('\r\n')
  await writeFile(res.filePath, '﻿' + body, 'utf8')
  return res.filePath
}

export async function exportCsv(req: ExportRequest): Promise<string | null> {
  const day = new Date().toISOString().slice(0, 10)

  switch (req.type) {
    case 'friends': {
      const { friends } = loadAll(req.accountId)
      return saveCsv('ban-be-' + day, [
        ['ID', 'Tên hiển thị', 'Tên Zalo', 'Số điện thoại'],
        ...friends.map((f) => [text(f.userId), f.displayName, f.zaloName, text(f.phoneNumber)])
      ])
    }
    case 'groups': {
      const { groups } = loadAll(req.accountId)
      return saveCsv('nhom-' + day, [
        ['ID', 'Tên nhóm', 'Số thành viên'],
        ...groups.map((g) => [text(g.groupId), g.name, String(g.totalMember)])
      ])
    }
    case 'labels': {
      const { labels, friends, groups, contacts } = loadAll(req.accountId)
      const friendName = new Map([...contacts, ...friends].map((f) => [f.userId, f.displayName]))
      const groupName = new Map(groups.map((g) => [g.groupId, g.name]))
      const rows: string[][] = [['Nhãn', 'Loại', 'Tên', 'ID']]
      for (const l of labels) {
        for (const id of l.threadIds) {
          const kind = friendName.has(id) ? 'Bạn bè' : groupName.has(id) ? 'Nhóm' : 'Không rõ'
          rows.push([l.text, kind, friendName.get(id) ?? groupName.get(id) ?? '', text(id)])
        }
      }
      return saveCsv('nhan-' + day, rows)
    }
    case 'campaign': {
      const campaign = getCampaign(req.campaignId)
      if (!campaign) throw new Error('Không tìm thấy chiến dịch')
      const status = { pending: 'Chờ gửi', sending: 'Không rõ kết quả', sent: campaign.kind === 'friend' ? 'Đã mời' : 'Đã gửi', failed: 'Lỗi' }
      const targets = listTargets(req.campaignId)
      return saveCsv('chien-dich-' + req.campaignId + '-' + day, [
        [campaign.kind === 'friend' ? 'Số điện thoại' : 'ID', 'Tên', 'Loại', 'Trạng thái', 'Lỗi', 'Thời gian'],
        ...targets.map((t) => [
          text(t.threadId),
          t.name,
          campaign.kind === 'friend' ? 'Số điện thoại' : t.threadType === 1 ? 'Nhóm' : 'Bạn bè',
          status[t.status],
          t.error ?? '',
          time(t.sentAt)
        ])
      ])
    }
  }
}
