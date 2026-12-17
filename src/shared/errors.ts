/** Lỗi của riêng một người nhận (không tìm thấy, đã là bạn, chặn người lạ...), không liên quan đến tài khoản gửi */
export class TargetError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TargetError'
  }
}

/**
 * target  : lỗi của người nhận, ghi lỗi mục đó rồi gửi tiếp
 * account : Zalo giới hạn hoặc hạn chế tài khoản, phải dừng và cho tài khoản nghỉ
 * session : phiên đăng nhập hết hạn, cần đăng nhập lại
 * network : mất mạng hoặc Zalo không phản hồi, thử lại sau
 * unknown : chưa phân loại được, tính là lỗi và dừng nếu lặp lại liên tục
 */
export type ErrorKind = 'target' | 'account' | 'session' | 'network' | 'unknown'

const NETWORK = /ECONNRESET|ETIMEDOUT|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ENETUNREACH|UND_ERR|fetch failed|network|socket hang up|timed? ?out|Failed to parse response/i
const SESSION = /phiên đăng nhập|đăng nhập lại|hết hạn|session|expired|unauthori[sz]ed|invalid cookie|cookie is not/i
const ACCOUNT = /giới hạn|quá nhiều|vượt quá|tần suất|too many|rate ?limit|limit|spam|tạm khóa|bị khóa|locked|restricted|hạn chế/i
const TARGET =
  /không tìm thấy|not found|không tồn tại|does not exist|đã là bạn|already|đã gửi lời mời|từ chối|chặn|block|không cho phép|not allowed|không thể gửi|cannot|can't/i

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err))

/** Mã lỗi Zalo (số) hoặc mã lỗi hệ thống như ECONNRESET (chuỗi) nếu có */
function codeOf(err: unknown): string | number | null {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null
  const code = e?.code ?? e?.cause?.code
  return typeof code === 'string' || typeof code === 'number' ? code : null
}

/**
 * Phân loại lỗi để quyết định gửi tiếp, dừng hay nghỉ tài khoản. Zalo không công bố bảng mã lỗi nên việc nhận biết
 * dựa vào mã HTTP, mã lỗi hệ thống và nội dung thông báo. Lỗi không nhận ra được xếp vào unknown (an toàn: có đếm và tự dừng)
 */
export function classifyError(err: unknown): ErrorKind {
  if (err instanceof TargetError) return 'target'
  const message = messageOf(err)
  const code = codeOf(err)

  const http = /status code (\d{3})/.exec(message)?.[1]
  if (http) {
    const status = Number(http)
    if (status === 401) return 'session'
    if (status === 403 || status === 429) return 'account'
    if (status >= 500) return 'network'
  }
  if (typeof code === 'string' && NETWORK.test(code)) return 'network'
  if (NETWORK.test(message)) return 'network'
  if (SESSION.test(message)) return 'session'
  if (ACCOUNT.test(message)) return 'account'
  if (TARGET.test(message)) return 'target'
  return 'unknown'
}

/** Nội dung lỗi để hiển thị, kèm mã lỗi của Zalo nếu có */
export function errorText(err: unknown): string {
  const code = codeOf(err)
  return messageOf(err) + (typeof code === 'number' ? ' (mã ' + code + ')' : '')
}
