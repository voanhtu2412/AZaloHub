import { powerSaveBlocker } from 'electron'

/**
 * Giữ máy không vào chế độ ngủ khi còn lý do cần thức. Máy ngủ làm bộ đếm giờ của app dừng, nên chiến dịch đang gửi
 * hoặc chiến dịch sắp đến giờ hẹn sẽ bị lỡ. Màn hình vẫn được phép tắt
 */
export type PowerReason = 'sending' | 'schedule'

const reasons = new Set<PowerReason>()
let blockerId: number | null = null

export function setPowerReason(reason: PowerReason, active: boolean): void {
  if (active) reasons.add(reason)
  else reasons.delete(reason)

  if (reasons.size > 0 && blockerId === null) blockerId = powerSaveBlocker.start('prevent-app-suspension')
  else if (reasons.size === 0 && blockerId !== null) {
    powerSaveBlocker.stop(blockerId)
    blockerId = null
  }
}
