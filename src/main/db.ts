import { DatabaseSync } from 'node:sqlite'
import { app } from 'electron'
import { join } from 'path'
import type { AccountInfo, Friend, Group, Label, ZaloData } from '../shared/types'

let db: DatabaseSync

export const getDb = (): DatabaseSync => db

export function initDb(): void {
  db = new DatabaseSync(join(app.getPath('userData'), 'azalohub.db'))
  db.exec('PRAGMA journal_mode = WAL')

  // Bản cũ chưa tách dữ liệu theo tài khoản. Dữ liệu đồng bộ có thể lấy lại nên bỏ bảng cũ
  const cols = db.prepare('PRAGMA table_info(friends)').all() as { name: string }[]
  if (cols.length > 0 && !cols.some((c) => c.name === 'account_id')) {
    db.exec('DROP TABLE friends; DROP TABLE groups; DROP TABLE labels; DROP TABLE label_threads;')
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      user_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, avatar TEXT
    );
    CREATE TABLE IF NOT EXISTS friends (
      account_id TEXT NOT NULL, user_id TEXT NOT NULL,
      display_name TEXT, zalo_name TEXT, avatar TEXT, phone_number TEXT, gender INTEGER,
      PRIMARY KEY (account_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS account_limits (
      account_id TEXT PRIMARY KEY, blocked_until INTEGER NOT NULL, reason TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS contacts (
      account_id TEXT NOT NULL, user_id TEXT NOT NULL,
      display_name TEXT, zalo_name TEXT, avatar TEXT, phone_number TEXT, gender INTEGER,
      PRIMARY KEY (account_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS groups (
      account_id TEXT NOT NULL, group_id TEXT NOT NULL,
      name TEXT, avatar TEXT, total_member INTEGER, my_role TEXT NOT NULL DEFAULT 'unknown',
      PRIMARY KEY (account_id, group_id)
    );
    CREATE TABLE IF NOT EXISTS labels (
      account_id TEXT NOT NULL, id INTEGER NOT NULL,
      text TEXT, color TEXT, emoji TEXT,
      PRIMARY KEY (account_id, id)
    );
    CREATE TABLE IF NOT EXISTS label_threads (
      account_id TEXT NOT NULL, label_id INTEGER NOT NULL, thread_id TEXT NOT NULL,
      PRIMARY KEY (account_id, label_id, thread_id)
    );
  `)
  migrate()
}

/** Thêm cột mới cho DB tạo bởi bản cũ */
function migrate(): void {
  for (const table of ['friends', 'contacts']) {
    const c = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
    if (!c.some((x) => x.name === 'gender')) db.exec(`ALTER TABLE ${table} ADD COLUMN gender INTEGER`)
  }
  const cols = db.prepare('PRAGMA table_info(groups)').all() as { name: string }[]
  if (!cols.some((c) => c.name === 'my_role')) {
    db.exec("ALTER TABLE groups ADD COLUMN my_role TEXT NOT NULL DEFAULT 'unknown'")
  }
}

export function transaction(fn: () => void): void {
  db.exec('BEGIN')
  try {
    fn()
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function upsertAccount(a: AccountInfo): void {
  db.prepare(
    `INSERT INTO accounts (user_id, display_name, avatar) VALUES (?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET display_name = excluded.display_name, avatar = excluded.avatar`
  ).run(a.userId, a.displayName, a.avatar)
}

export function listAccounts(): AccountInfo[] {
  return db
    .prepare('SELECT user_id, display_name, avatar FROM accounts ORDER BY rowid')
    .all()
    .map((r: any) => ({ userId: r.user_id, displayName: r.display_name, avatar: r.avatar }))
}

/** Xóa tài khoản cùng toàn bộ dữ liệu đồng bộ của nó (không gồm chiến dịch) */
export function deleteAccountData(accountId: string): void {
  transaction(() => {
    db.prepare('DELETE FROM account_limits WHERE account_id = ?').run(accountId)
    for (const table of ['accounts', 'friends', 'contacts', 'groups', 'labels', 'label_threads']) {
      db.prepare(`DELETE FROM ${table} WHERE ${table === 'accounts' ? 'user_id' : 'account_id'} = ?`).run(accountId)
    }
  })
}

export function replaceFriends(accountId: string, friends: Friend[]): void {
  const insert = db.prepare(
    'INSERT INTO friends (account_id, user_id, display_name, zalo_name, avatar, phone_number, gender) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
  transaction(() => {
    db.prepare('DELETE FROM friends WHERE account_id = ?').run(accountId)
    for (const f of friends) insert.run(accountId, f.userId, f.displayName, f.zaloName, f.avatar, f.phoneNumber, f.gender)
  })
}

export function replaceContacts(accountId: string, contacts: Friend[]): void {
  const insert = db.prepare(
    'INSERT INTO contacts (account_id, user_id, display_name, zalo_name, avatar, phone_number, gender) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
  transaction(() => {
    db.prepare('DELETE FROM contacts WHERE account_id = ?').run(accountId)
    for (const c of contacts) insert.run(accountId, c.userId, c.displayName, c.zaloName, c.avatar, c.phoneNumber, c.gender)
  })
}

export function replaceGroups(accountId: string, groups: Group[]): void {
  const insert = db.prepare(
    'INSERT INTO groups (account_id, group_id, name, avatar, total_member, my_role) VALUES (?, ?, ?, ?, ?, ?)'
  )
  transaction(() => {
    db.prepare('DELETE FROM groups WHERE account_id = ?').run(accountId)
    for (const g of groups) insert.run(accountId, g.groupId, g.name, g.avatar, g.totalMember, g.myRole)
  })
}

export function replaceLabels(accountId: string, labels: Label[]): void {
  const insertLabel = db.prepare('INSERT INTO labels (account_id, id, text, color, emoji) VALUES (?, ?, ?, ?, ?)')
  const insertThread = db.prepare(
    'INSERT OR IGNORE INTO label_threads (account_id, label_id, thread_id) VALUES (?, ?, ?)'
  )
  transaction(() => {
    db.prepare('DELETE FROM labels WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM label_threads WHERE account_id = ?').run(accountId)
    for (const l of labels) {
      insertLabel.run(accountId, l.id, l.text, l.color, l.emoji)
      for (const t of l.threadIds) insertThread.run(accountId, l.id, t)
    }
  })
}

export function loadAll(accountId: string): ZaloData {
  const friends = db
    .prepare(
      'SELECT user_id, display_name, zalo_name, avatar, phone_number, gender FROM friends WHERE account_id = ? ORDER BY display_name'
    )
    .all(accountId)
    .map((r: any) => ({
      userId: r.user_id,
      displayName: r.display_name,
      zaloName: r.zalo_name,
      avatar: r.avatar,
      phoneNumber: r.phone_number,
      gender: r.gender ?? null
    }))
  const contacts = db
    .prepare('SELECT user_id, display_name, zalo_name, avatar, phone_number, gender FROM contacts WHERE account_id = ?')
    .all(accountId)
    .map((r: any) => ({
      userId: r.user_id,
      displayName: r.display_name,
      zaloName: r.zalo_name,
      avatar: r.avatar,
      phoneNumber: r.phone_number,
      gender: r.gender ?? null
    }))
  const groups = db
    .prepare('SELECT group_id, name, avatar, total_member, my_role FROM groups WHERE account_id = ? ORDER BY name')
    .all(accountId)
    .map((r: any) => ({
      groupId: r.group_id,
      name: r.name,
      avatar: r.avatar,
      totalMember: r.total_member,
      myRole: r.my_role
    }))
  const threads = db
    .prepare('SELECT label_id, thread_id FROM label_threads WHERE account_id = ?')
    .all(accountId) as { label_id: number; thread_id: string }[]
  const labels = db
    .prepare('SELECT id, text, color, emoji FROM labels WHERE account_id = ? ORDER BY id')
    .all(accountId)
    .map((r: any) => ({
      id: r.id,
      text: r.text,
      color: r.color,
      emoji: r.emoji,
      threadIds: threads.filter((t) => t.label_id === r.id).map((t) => t.thread_id)
    }))
  return { friends, groups, labels, contacts }
}

/** Giới tính của một người (bạn bè hoặc người ngoài danh sách bạn). 0 = nam, 1 = nữ, null = chưa rõ */
export function getGender(accountId: string, userId: string): number | null {
  for (const table of ['friends', 'contacts']) {
    const r = db.prepare(`SELECT gender FROM ${table} WHERE account_id = ? AND user_id = ?`).get(accountId, userId) as
      | { gender: number | null }
      | undefined
    if (r) return r.gender ?? null
  }
  return null
}

/** Cho tài khoản tạm nghỉ đến một thời điểm, các chiến dịch và thao tác nhóm của tài khoản sẽ không chạy */
export function setAccountBlock(accountId: string, until: number, reason: string): void {
  db.prepare(
    `INSERT INTO account_limits (account_id, blocked_until, reason) VALUES (?, ?, ?)
     ON CONFLICT (account_id) DO UPDATE SET blocked_until = excluded.blocked_until, reason = excluded.reason`
  ).run(accountId, until, reason)
}

/** Trả về null nếu tài khoản không bị tạm nghỉ hoặc đã hết hạn nghỉ */
export function getAccountBlock(accountId: string): { until: number; reason: string } | null {
  const r = db.prepare('SELECT blocked_until, reason FROM account_limits WHERE account_id = ?').get(accountId) as
    | { blocked_until: number; reason: string }
    | undefined
  if (!r) return null
  if (r.blocked_until <= Date.now()) {
    clearAccountBlock(accountId)
    return null
  }
  return { until: r.blocked_until, reason: r.reason }
}

export function clearAccountBlock(accountId: string): void {
  db.prepare('DELETE FROM account_limits WHERE account_id = ?').run(accountId)
}
