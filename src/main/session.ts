import { app, safeStorage } from 'electron'
import { join } from 'path'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'fs'
import type { Credentials } from 'zca-js'

type Store = Record<string, Credentials>

const storeFile = (): string => join(app.getPath('userData'), 'sessions.bin')
// Bản cũ chỉ lưu một tài khoản
const legacyFile = (): string => join(app.getPath('userData'), 'session.bin')

function decrypt<T>(path: string): T | null {
  if (!existsSync(path)) return null
  try {
    return JSON.parse(safeStorage.decryptString(readFileSync(path))) as T
  } catch {
    return null
  }
}

function writeStore(store: Store): void {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Hệ điều hành không hỗ trợ mã hóa session')
  writeFileSync(storeFile(), safeStorage.encryptString(JSON.stringify(store)))
}

export const loadSessions = (): Store => decrypt<Store>(storeFile()) ?? {}

export function saveSession(userId: string, credentials: Credentials): void {
  writeStore({ ...loadSessions(), [userId]: credentials })
}

export function removeSession(userId: string): void {
  const { [userId]: _removed, ...rest } = loadSessions()
  writeStore(rest)
}

export const loadLegacySession = (): Credentials | null => decrypt<Credentials>(legacyFile())

export function clearLegacySession(): void {
  if (existsSync(legacyFile())) unlinkSync(legacyFile())
}
