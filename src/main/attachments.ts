import { app } from 'electron'
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'fs'
import { basename, join } from 'path'

const root = (): string => join(app.getPath('userData'), 'attachments')

/** Kiểm tra file tồn tại, ném lỗi nếu không */
export function assertFiles(paths: string[]): void {
  for (const p of paths) {
    if (!existsSync(p) || !statSync(p).isFile()) throw new Error('File đính kèm không còn tồn tại: ' + basename(p))
  }
}

/**
 * Sao chép file đính kèm vào thư mục dữ liệu của app khi tạo chiến dịch, để việc xóa hoặc đổi file gốc
 * không làm người nhận sau nhận file khác. Mỗi file nằm trong thư mục con riêng để giữ nguyên tên file gốc
 */
export function snapshotAttachments(campaignId: number, paths: string[]): string[] {
  assertFiles(paths)
  return paths.map((p, i) => {
    const dir = join(root(), String(campaignId), String(i))
    mkdirSync(dir, { recursive: true })
    const dest = join(dir, basename(p))
    copyFileSync(p, dest)
    return dest
  })
}

export function removeAttachments(campaignId: number): void {
  rmSync(join(root(), String(campaignId)), { recursive: true, force: true })
}
