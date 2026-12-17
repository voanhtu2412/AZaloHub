/** Rút các số điện thoại di động Việt Nam từ một đoạn văn bản, chuẩn hóa về dạng 0xxxxxxxxx và loại trùng */
export function extractPhones(text: string): string[] {
  const out = new Set<string>()
  for (const m of text.matchAll(/(?<!\d)(?:\+?84|0)(?:[\s.\-]?\d){8,9}(?!\d)/g)) {
    let digits = m[0].replace(/\D/g, '')
    if (digits.startsWith('84')) digits = '0' + digits.slice(2)
    if (/^0\d{9}$/.test(digits)) out.add(digits)
  }
  return [...out]
}
