import { app } from 'electron'
import { appendFileSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'fs'
import { join } from 'path'

const KEEP_DAYS = 14

export const logDir = (): string => join(app.getPath('userData'), 'logs')

function write(level: string, message: string): void {
  try {
    const now = new Date()
    const day = now.toISOString().slice(0, 10)
    mkdirSync(logDir(), { recursive: true })
    appendFileSync(join(logDir(), 'azalohub-' + day + '.log'), '[' + now.toISOString() + '] ' + level + ' ' + message + '\n')
  } catch {
    /* ghi log hỏng thì bỏ qua, không được làm hỏng việc đang chạy */
  }
}

/** Nhật ký chỉ ghi mã chiến dịch, loại lỗi và nội dung lỗi, không ghi tên hay số điện thoại người nhận */
export const log = {
  info: (m: string): void => write('INFO ', m),
  warn: (m: string): void => write('WARN ', m),
  error: (m: string): void => write('ERROR', m)
}

/** Xóa file log cũ hơn KEEP_DAYS ngày */
export function pruneLogs(): void {
  try {
    const limit = Date.now() - KEEP_DAYS * 86_400_000
    for (const f of readdirSync(logDir())) {
      const p = join(logDir(), f)
      if (statSync(p).mtimeMs < limit) unlinkSync(p)
    }
  } catch {
    /* chưa có thư mục log */
  }
}
