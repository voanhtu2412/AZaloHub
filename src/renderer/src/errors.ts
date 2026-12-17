/**
 * Nội dung lỗi để hiển thị. Electron thêm tiền tố "Error invoking remote method '...': Error:" vào lỗi
 * ném từ main process, bỏ đi cho người dùng đọc gọn
 */
export function errMsg(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/^Error invoking remote method '[^']*':\s*/, '').replace(/^(Zca)?(Api)?Error:\s*/i, '')
}
