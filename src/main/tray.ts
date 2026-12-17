import { app, BrowserWindow, dialog, Menu, nativeImage, Tray } from 'electron'
import { join } from 'path'
import { isBusy } from './accountLock'
import { log } from './logger'
import { getSettings } from './settings'

let tray: Tray | null = null
let quitting = false
let hintShown = false

export const iconPath = (): string => join(app.getAppPath(), 'resources', 'icon.png')

/** Đưa cửa sổ lên trước, kể cả khi đang ẩn dưới khay hệ thống hoặc thu nhỏ */
export function showWindow(win: BrowserWindow | undefined): void {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

/** Thoát hẳn ứng dụng. Nếu đang có việc gửi chạy thì hỏi lại vì thoát sẽ làm các việc đó dừng */
export async function requestQuit(): Promise<void> {
  if (isBusy()) {
    const res = await dialog.showMessageBox({
      type: 'warning',
      buttons: ['Thoát', 'Ở lại'],
      defaultId: 1,
      cancelId: 1,
      title: 'AZaloHub',
      message: 'Đang có chiến dịch hoặc thao tác gửi đang chạy',
      detail: 'Thoát bây giờ sẽ tạm dừng chúng. Bạn sẽ phải bấm Tiếp tục khi mở lại ứng dụng.'
    })
    if (res.response !== 0) return
  }
  quitting = true
  log.info('Người dùng thoát ứng dụng')
  app.quit()
}

/** Tạo biểu tượng ở khay hệ thống: bấm để mở lại cửa sổ, chuột phải có menu Thoát */
export function setupTray(getWindow: () => BrowserWindow | undefined): void {
  tray = new Tray(nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 }))
  tray.setToolTip('AZaloHub')
  const open = (): void => showWindow(getWindow())
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Mở AZaloHub', click: open },
      { type: 'separator' },
      { label: 'Thoát', click: () => void requestQuit() }
    ])
  )
  tray.on('click', open)
  // Hệ điều hành tắt máy hoặc app.quit() từ nơi khác cũng phải được phép đóng cửa sổ
  app.on('before-quit', () => {
    quitting = true
  })
}

/**
 * Bấm nút đóng cửa sổ: theo Cấu hình sẽ ẩn xuống khay (chiến dịch vẫn chạy ngầm) hoặc thoát.
 * Khi chọn thoát mà còn việc đang chạy thì hỏi lại
 */
export function attachCloseHandler(win: BrowserWindow): void {
  win.on('close', (e) => {
    if (quitting) return
    if (getSettings().app.closeToTray) {
      e.preventDefault()
      win.hide()
      if (!hintShown && process.platform === 'win32') {
        hintShown = true
        tray?.displayBalloon({
          title: 'AZaloHub vẫn đang chạy',
          content: 'Ứng dụng đã thu nhỏ xuống khay hệ thống. Bấm chuột phải vào biểu tượng và chọn Thoát để tắt hẳn.',
          iconType: 'info'
        })
      }
    } else if (isBusy()) {
      e.preventDefault()
      void requestQuit()
    }
  })
}
