import type { Pacing } from './settings'

export type Estimate = {
  /** Tổng thời gian gửi thực tế (giây), chưa tính thời gian chờ sang ngày mới */
  seconds: number
  /** Số ngày chiến dịch trải qua, tính theo hạn mức mỗi ngày */
  days: number
  /** Số người gửi được trong hôm nay */
  today: number
}

/**
 * Ước tính thời gian chạy từ nhịp gửi và hạn mức mỗi ngày.
 * Nhịp trung bình mỗi người = giữa delay tối thiểu và tối đa, cộng phần nghỉ chia đều cho mỗi lượt
 */
export function estimateRun(pending: number, pacing: Pacing, dailyLimit: number, sentToday: number): Estimate {
  const perUnit = (pacing.delayMin + pacing.delayMax) / 2 + (pacing.pauseSeconds > 0 ? pacing.pauseSeconds / pacing.pauseEvery : 0)
  const today = Math.min(pending, Math.max(0, dailyLimit - sentToday))
  const rest = pending - today
  const days = (today > 0 ? 1 : 0) + (rest > 0 ? Math.ceil(rest / dailyLimit) : 0)
  return { seconds: Math.round(pending * perUnit), days: Math.max(days, pending > 0 ? 1 : 0), today }
}

export function formatDuration(seconds: number): string {
  if (seconds < 90) return 'dưới 2 phút'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return minutes + ' phút'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h + ' giờ' + (m ? ' ' + m + ' phút' : '')
}
