import { getDb, transaction } from './db'
import type {
  Campaign,
  CampaignInput,
  CampaignKind,
  CampaignStatus,
  CampaignTarget,
  DailyStat,
  TargetStatus
} from '../shared/types'

export function initCampaignTables(): void {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id TEXT NOT NULL,
      name TEXT NOT NULL,
      template TEXT NOT NULL,
      attachments TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL,
      note TEXT,
      scheduled_at INTEGER,
      delay_min INTEGER NOT NULL,
      delay_max INTEGER NOT NULL,
      daily_limit INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS campaign_targets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      thread_id TEXT NOT NULL,
      thread_type INTEGER NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      error TEXT,
      sent_at INTEGER,
      sent_text TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_targets_campaign ON campaign_targets (campaign_id, status);
  `)
  const cols = getDb().prepare('PRAGMA table_info(campaigns)').all() as { name: string }[]
  if (!cols.some((c) => c.name === 'kind')) {
    getDb().exec("ALTER TABLE campaigns ADD COLUMN kind TEXT NOT NULL DEFAULT 'message'")
  }
  const targetCols = getDb().prepare('PRAGMA table_info(campaign_targets)').all() as { name: string }[]
  if (!targetCols.some((c) => c.name === 'sent_text')) {
    getDb().exec('ALTER TABLE campaign_targets ADD COLUMN sent_text TEXT')
  }
  // Chiến dịch đang chạy dở khi thoát app sẽ không tự chạy lại, người dùng phải bấm tiếp tục
  getDb()
    .prepare("UPDATE campaigns SET status = 'paused', note = ? WHERE status IN ('running', 'queued')")
    .run('Tạm dừng do thoát ứng dụng')
  // Mục đang gửi dở khi app tắt: không biết tin đã đến người nhận chưa nên không tự gửi lại
  getDb()
    .prepare("UPDATE campaign_targets SET status = 'failed', error = ? WHERE status = 'sending'")
    .run('Không rõ kết quả vì ứng dụng tắt giữa lúc gửi. Hãy kiểm tra trong Zalo trước khi bấm thử lại')
}

const SELECT_CAMPAIGN = `
  SELECT c.*,
    (SELECT COUNT(*) FROM campaign_targets t WHERE t.campaign_id = c.id) AS total,
    (SELECT COUNT(*) FROM campaign_targets t WHERE t.campaign_id = c.id AND t.status = 'sent') AS sent,
    (SELECT COUNT(*) FROM campaign_targets t WHERE t.campaign_id = c.id AND t.status = 'failed') AS failed
  FROM campaigns c`

function toCampaign(r: any): Campaign {
  return {
    id: r.id,
    accountId: r.account_id,
    kind: r.kind,
    name: r.name,
    template: r.template,
    attachments: JSON.parse(r.attachments),
    status: r.status,
    note: r.note,
    scheduledAt: r.scheduled_at,
    dailyLimit: r.daily_limit,
    createdAt: r.created_at,
    total: r.total,
    sent: r.sent,
    failed: r.failed
  }
}

export function listCampaigns(accountId: string): Campaign[] {
  return getDb()
    .prepare(SELECT_CAMPAIGN + ' WHERE c.account_id = ? ORDER BY c.id DESC')
    .all(accountId)
    .map(toCampaign)
}

export function campaignIdsOfAccount(accountId: string): number[] {
  return getDb()
    .prepare('SELECT id FROM campaigns WHERE account_id = ?')
    .all(accountId)
    .map((r: any) => r.id as number)
}

export function getCampaign(id: number): Campaign | null {
  const row = getDb().prepare(SELECT_CAMPAIGN + ' WHERE c.id = ?').get(id)
  return row ? toCampaign(row) : null
}

export function createCampaign(accountId: string, input: CampaignInput): number {
  const db = getDb()
  let id = 0
  transaction(() => {
    const res = db
      .prepare(
        `INSERT INTO campaigns
          (account_id, kind, name, template, attachments, status, scheduled_at, delay_min, delay_max, daily_limit, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        accountId,
        input.kind,
        input.name,
        input.template,
        JSON.stringify(input.attachments),
        input.scheduledAt ? 'scheduled' : 'draft',
        input.scheduledAt,
        // Nhịp gửi nay lấy từ Cấu hình lúc chạy, hai cột này giữ lại cho DB cũ
        0,
        0,
        input.dailyLimit,
        Date.now()
      )
    id = Number(res.lastInsertRowid)
    const insert = db.prepare(
      'INSERT INTO campaign_targets (campaign_id, thread_id, thread_type, name) VALUES (?, ?, ?, ?)'
    )
    const seen = new Set<string>()
    for (const t of input.targets) {
      const key = t.threadType + ':' + t.threadId
      if (seen.has(key)) continue
      seen.add(key)
      insert.run(id, t.threadId, t.threadType, t.name)
    }
  })
  return id
}

export function deleteCampaign(id: number): void {
  const db = getDb()
  transaction(() => {
    db.prepare('DELETE FROM campaign_targets WHERE campaign_id = ?').run(id)
    db.prepare('DELETE FROM campaigns WHERE id = ?').run(id)
  })
}

export function setCampaignStatus(id: number, status: CampaignStatus, note: string | null = null): void {
  getDb().prepare('UPDATE campaigns SET status = ?, note = ? WHERE id = ?').run(status, note, id)
}

export function setCampaignNote(id: number, note: string | null): void {
  getDb().prepare('UPDATE campaigns SET note = ? WHERE id = ?').run(note, id)
}

export function dueScheduledCampaigns(now: number): { id: number; scheduledAt: number }[] {
  return getDb()
    .prepare("SELECT id, scheduled_at FROM campaigns WHERE status = 'scheduled' AND scheduled_at <= ?")
    .all(now)
    .map((r: any) => ({ id: r.id as number, scheduledAt: r.scheduled_at as number }))
}

export function setAttachments(id: number, paths: string[]): void {
  getDb().prepare('UPDATE campaigns SET attachments = ? WHERE id = ?').run(JSON.stringify(paths), id)
}

/** Đánh dấu mục sắp gửi, ghi trước khi gọi Zalo để biết nếu app tắt giữa chừng */
export function markTargetSending(id: number): void {
  getDb().prepare("UPDATE campaign_targets SET status = 'sending' WHERE id = ?").run(id)
}

/** Trả mục về trạng thái chờ gửi (lỗi không phải của người nhận nên chưa tính là đã gửi) */
export function markTargetPending(id: number): void {
  getDb().prepare("UPDATE campaign_targets SET status = 'pending' WHERE id = ?").run(id)
}

export function listTargets(campaignId: number): CampaignTarget[] {
  return getDb()
    .prepare(
      'SELECT id, thread_id, thread_type, name, status, error, sent_at, sent_text FROM campaign_targets WHERE campaign_id = ? ORDER BY id'
    )
    .all(campaignId)
    .map((r: any) => ({
      id: r.id,
      threadId: r.thread_id,
      threadType: r.thread_type,
      name: r.name,
      status: r.status,
      error: r.error,
      sentAt: r.sent_at,
      sentText: r.sent_text
    }))
}

export function nextPendingTarget(campaignId: number): CampaignTarget | null {
  const r: any = getDb()
    .prepare(
      "SELECT id, thread_id, thread_type, name, status, error, sent_at, sent_text FROM campaign_targets WHERE campaign_id = ? AND status = 'pending' ORDER BY id LIMIT 1"
    )
    .get(campaignId)
  if (!r) return null
  return {
    id: r.id,
    threadId: r.thread_id,
    threadType: r.thread_type,
    name: r.name,
    status: r.status,
    error: r.error,
    sentAt: r.sent_at,
    sentText: r.sent_text
  }
}

export function markTarget(
  id: number,
  status: TargetStatus,
  error: string | null = null,
  sentText: string | null = null
): void {
  getDb()
    .prepare('UPDATE campaign_targets SET status = ?, error = ?, sent_at = ?, sent_text = ? WHERE id = ?')
    .run(status, error, Date.now(), sentText, id)
}

/** Đặt lại các tin lỗi về chờ gửi để thử lại */
export function retryFailedTargets(campaignId: number): void {
  getDb()
    .prepare("UPDATE campaign_targets SET status = 'pending', error = NULL, sent_at = NULL, sent_text = NULL WHERE campaign_id = ? AND status = 'failed'")
    .run(campaignId)
}

/** Số tin đã gửi thành công của một tài khoản kể từ mốc thời gian (dùng cho giới hạn mỗi ngày) */
export function countSentSince(accountId: string, kind: CampaignKind, since: number): number {
  const r: any = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM campaign_targets t
       JOIN campaigns c ON c.id = t.campaign_id
       WHERE c.account_id = ? AND c.kind = ? AND t.status = 'sent' AND t.sent_at >= ?`
    )
    .get(accountId, kind, since)
  return r.n
}

export function renameTarget(id: number, name: string): void {
  getDb().prepare('UPDATE campaign_targets SET name = ? WHERE id = ?').run(name, id)
}

/** Thống kê gửi thành công theo ngày trong `days` ngày gần nhất (kể cả hôm nay), ngày không có dữ liệu được điền 0 */
export function sentPerDay(accountId: string, days: number): DailyStat[] {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (days - 1))

  const rows = getDb()
    .prepare(
      `SELECT strftime('%Y-%m-%d', t.sent_at / 1000, 'unixepoch', 'localtime') AS day, c.kind AS kind, COUNT(*) AS n
       FROM campaign_targets t JOIN campaigns c ON c.id = t.campaign_id
       WHERE c.account_id = ? AND t.status = 'sent' AND t.sent_at >= ?
       GROUP BY day, c.kind`
    )
    .all(accountId, start.getTime()) as { day: string; kind: CampaignKind; n: number }[]

  const result: DailyStat[] = []
  for (let i = 0; i < days; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const date = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
    const count = (kind: CampaignKind): number => rows.find((r) => r.day === date && r.kind === kind)?.n ?? 0
    result.push({ date, message: count('message'), friend: count('friend') })
  }
  return result
}

/** Các chiến dịch đang chờ đến lượt của một tài khoản, cũ nhất trước */
export function queuedCampaignIds(accountId: string): number[] {
  return getDb()
    .prepare("SELECT id FROM campaigns WHERE account_id = ? AND status = 'queued' ORDER BY id")
    .all(accountId)
    .map((r: any) => r.id as number)
}

/** Có chiến dịch hẹn giờ nào đến giờ trong khoảng thời gian tới (tính cả những cái đã tới giờ nhưng chưa chạy) không */
export function hasScheduledWithin(ms: number): boolean {
  const r = getDb()
    .prepare("SELECT COUNT(*) AS n FROM campaigns WHERE status = 'scheduled' AND scheduled_at <= ?")
    .get(Date.now() + ms) as { n: number }
  return r.n > 0
}
