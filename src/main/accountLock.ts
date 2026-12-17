/**
 * Mỗi tài khoản Zalo chỉ cho một việc gửi chạy tại một thời điểm (một chiến dịch hoặc một thao tác nhóm).
 * Hai việc chạy song song sẽ làm nhịp gửi thực tế gấp đôi cấu hình, là dấu hiệu Zalo dễ phát hiện.
 */
import { setPowerReason } from './power'

const holders = new Map<string, string>()

/** Trả về true nếu giành được quyền gửi cho tài khoản, false nếu đang có việc khác giữ */
export function tryAcquire(accountId: string, holder: string): boolean {
  if (holders.has(accountId)) return false
  holders.set(accountId, holder)
  setPowerReason('sending', holders.size > 0)
  return true
}

export function release(accountId: string, holder: string): void {
  if (holders.get(accountId) === holder) holders.delete(accountId)
  setPowerReason('sending', holders.size > 0)
}

export const holderOf = (accountId: string): string | undefined => holders.get(accountId)

/** Có việc gửi nào đang chạy (chiến dịch, thao tác nhóm, gửi thử) không */
export const isBusy = (): boolean => holders.size > 0
