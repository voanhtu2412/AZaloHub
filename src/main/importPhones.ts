import { dialog } from 'electron'
import { readFile } from 'fs/promises'
import readExcelFile from 'read-excel-file/node'
import { extractPhones } from '../shared/phones'

/** Excel lưu số điện thoại dạng số nên mất số 0 đầu: 912345678 -> 0912345678 */
function cellText(cell: unknown): string {
  if (typeof cell === 'number') {
    const s = String(Math.trunc(cell))
    return /^[35789]\d{8}$/.test(s) ? '0' + s : s
  }
  return cell == null ? '' : String(cell)
}

export async function importPhones(): Promise<string[]> {
  const res = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'Danh sách số điện thoại', extensions: ['csv', 'txt', 'xlsx'] }]
  })
  if (res.canceled || res.filePaths.length === 0) return []
  const path = res.filePaths[0]

  if (path.toLowerCase().endsWith('.xlsx')) {
    const sheets = await readExcelFile(path)
    const text = sheets
      .flatMap((s) => s.data)
      .map((row) => row.map(cellText).join(' '))
      .join('\n')
    return extractPhones(text)
  }
  return extractPhones(await readFile(path, 'utf8'))
}
