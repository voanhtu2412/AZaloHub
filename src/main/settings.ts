import { app } from 'electron'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { sanitizeSettings, type Settings } from '../shared/settings'

const file = (): string => join(app.getPath('userData'), 'settings.json')

let cache: Settings | null = null

/** Cấu hình hiện tại. Luôn đọc từ bộ nhớ nên chiến dịch đang chạy áp dụng thay đổi ngay */
export function getSettings(): Settings {
  if (cache) return cache
  try {
    cache = sanitizeSettings(JSON.parse(readFileSync(file(), 'utf8')))
  } catch {
    cache = sanitizeSettings(null)
  }
  return cache
}

export function saveSettings(raw: unknown): Settings {
  cache = sanitizeSettings(raw)
  writeFileSync(file(), JSON.stringify(cache, null, 2), 'utf8')
  return cache
}
