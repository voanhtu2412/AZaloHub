/** Biến được hỗ trợ trong nội dung tin nhắn và lời nhắn kết bạn */
export const SUPPORTED_VARIABLES = '{tên}, {anh/chị}'

const KNOWN = /^\{(tên|ten|name|anh\/chị|anh\/chi)\}$/i

/**
 * Tìm biến sai chính tả hoặc dấu ngoặc nhọn lẻ. Nếu để nguyên, người nhận sẽ thấy đúng chuỗi "{họ tên}" trong tin.
 * Trả về danh sách chuỗi cần báo cho người dùng, rỗng nghĩa là hợp lệ
 */
export function findUnknownVariables(template: string): string[] {
  const bad = new Set<string>()
  for (const m of template.matchAll(/\{[^{}]*\}/g)) {
    if (!KNOWN.test(m[0])) bad.add(m[0])
  }
  if (/[{}]/.test(template.replace(/\{[^{}]*\}/g, ''))) bad.add('dấu { hoặc } không có cặp')
  return [...bad]
}

/** Cách xưng hô thay cho {anh/chị}: theo giới tính nếu bật cá nhân hóa, ngược lại gọi chung là "bạn" */
export function honorificFor(gender: number | null | undefined, isGroup: boolean, personalize: boolean): string {
  if (isGroup) return 'mọi người'
  if (!personalize) return 'bạn'
  return gender === 0 ? 'anh' : gender === 1 ? 'chị' : 'bạn'
}

/** Thay {tên} và {anh/chị} (viết hoa chữ đầu nếu gõ {Anh/Chị}). Tên rỗng thì gọi là "bạn" */
export function renderTemplate(template: string, name: string, honorific = 'bạn'): string {
  const who = name.trim() || 'bạn'
  return template
    .replace(/\{(tên|ten|name)\}/gi, who)
    .replace(/\{(anh\/chị|anh\/chi)\}/gi, (m) =>
      m[1] === m[1].toUpperCase() ? honorific.charAt(0).toUpperCase() + honorific.slice(1) : honorific
    )
}
