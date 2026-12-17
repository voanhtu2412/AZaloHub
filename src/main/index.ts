import { app, BrowserWindow, dialog, ipcMain, nativeImage, shell } from 'electron'
import { findUnknownVariables, SUPPORTED_VARIABLES } from '../shared/template'
import { statSync } from 'fs'
import { basename, join } from 'path'
import { clearAccountBlock, initDb, loadAll } from './db'
import { exportCsv } from './exporter'
import { addMembers, cancelGroupOp, inviteMembers } from './groupOps'
import { cancelScan, exportMembersXlsx, getGroupMemberIds, scanGroupMembers } from './groupScan'
import { importPhones } from './importPhones'
import { getSettings, saveSettings } from './settings'
import {
  cancelCampaign,
  isRunning,
  pauseCampaign,
  purgeAccountCampaigns,
  retryFailed,
  sendTest,
  startCampaign,
  startScheduler,
  todayStats
} from './campaign'
import { removeAttachments, snapshotAttachments } from './attachments'
import { log, logDir, pruneLogs } from './logger'
import { attachCloseHandler, iconPath, setupTray, showWindow } from './tray'
import {
  createCampaign,
  deleteCampaign,
  initCampaignTables,
  getCampaign,
  listCampaigns,
  listTargets,
  sentPerDay,
  setAttachments
} from './campaignDb'
import type { CampaignInput, ExportRequest, FilePreview, GroupMember, GroupOpInput } from '../shared/types'
import {
  cancelLogin,
  getAccounts,
  loginWithQR,
  reconnect,
  removeAccount,
  guardSession,
  resumeAll,
  syncAll
} from './zalo'

// Chỉ cho một cửa sổ app chạy: hai tiến trình dùng chung DB và tài khoản sẽ gửi trùng tin
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  // Mở lần hai thì đưa cửa sổ hiện có lên, kể cả khi đang ẩn dưới khay hệ thống
  app.on('second-instance', () => showWindow(BrowserWindow.getAllWindows()[0]))
}

process.on('uncaughtException', (err) => log.error('uncaughtException: ' + (err.stack ?? err.message)))
process.on('unhandledRejection', (reason) => log.error('unhandledRejection: ' + String(reason)))

/** Kiểm tra dữ liệu tạo chiến dịch ở main process, không tin hoàn toàn vào giao diện */
function validateCampaign(input: CampaignInput): void {
  if (!input.name?.trim()) throw new Error('Hãy nhập tên chiến dịch')
  if (!input.targets?.length) throw new Error('Chiến dịch chưa có người nhận')
  if (!(input.dailyLimit >= 1)) throw new Error('Giới hạn mỗi ngày phải lớn hơn 0')
  if (!input.template?.trim() && !input.attachments?.length) throw new Error('Hãy nhập nội dung hoặc đính kèm file')
  const bad = findUnknownVariables(input.template ?? '')
  if (bad.length > 0) {
    throw new Error('Nội dung có biến không hợp lệ: ' + bad.join(', ') + '. Biến hỗ trợ: ' + SUPPORTED_VARIABLES)
  }
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 780,
    show: false,
    title: 'AZaloHub',
    icon: iconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.on('ready-to-show', () => win.show())
  attachCloseHandler(win)
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
  return win
}

app.whenReady().then(() => {
  if (!gotLock) return
  pruneLogs()
  log.info('Ứng dụng khởi động, phiên bản ' + app.getVersion())
  initDb()
  initCampaignTables()
  startScheduler()

  ipcMain.handle('accounts:resumeAll', () => resumeAll())
  ipcMain.handle('accounts:list', () => getAccounts())
  ipcMain.handle('accounts:unblock', (_e, id: string) => {
    clearAccountBlock(id)
    return getAccounts()
  })
  ipcMain.handle('accounts:reconnect', (_e, id: string) => reconnect(id))
  ipcMain.handle('accounts:remove', (_e, id: string) => {
    purgeAccountCampaigns(id)
    removeAccount(id)
    return getAccounts()
  })
  ipcMain.handle('login:qr', (e) => loginWithQR((ev) => e.sender.send('login:event', ev)))
  ipcMain.handle('login:cancel', () => cancelLogin())

  ipcMain.handle('data:load', (_e, accountId: string) => loadAll(accountId))
  ipcMain.handle('sync:run', (e, accountId: string) =>
    guardSession(accountId, () => syncAll(accountId, (p) => e.sender.send('sync:progress', { ...p, accountId })))
  )

  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:save', (_e, raw: unknown) => saveSettings(raw))
  ipcMain.handle('stats:today', (_e, accountId: string) => todayStats(accountId))
  ipcMain.handle('stats:daily', (_e, accountId: string, days: number) => sentPerDay(accountId, days))
  ipcMain.handle('campaign:list', (_e, accountId: string) => listCampaigns(accountId))
  ipcMain.handle('campaign:targets', (_e, id: number) => listTargets(id))
  ipcMain.handle('campaign:create', (_e, accountId: string, input: CampaignInput) => {
    validateCampaign(input)
    const id = createCampaign(accountId, input)
    if (input.attachments.length > 0) {
      try {
        setAttachments(id, snapshotAttachments(id, input.attachments))
      } catch (err) {
        deleteCampaign(id)
        removeAttachments(id)
        throw err
      }
    }
    log.info('Tạo chiến dịch #' + id + ' (' + input.kind + ') với ' + input.targets.length + ' người nhận')
    return id
  })
  ipcMain.handle(
    'campaign:testSend',
    (_e, accountId: string, template: string, attachments: string[], recipient: { userId: string; name: string } | null) => {
    const bad = findUnknownVariables(template)
    if (bad.length > 0) throw new Error('Nội dung có biến không hợp lệ: ' + bad.join(', ') + '. Biến hỗ trợ: ' + SUPPORTED_VARIABLES)
    return sendTest(accountId, template, attachments, recipient)
  }
  )
  ipcMain.handle('logs:open', () => shell.openPath(logDir()))
  ipcMain.handle('campaign:start', (_e, id: number) => {
    const error = startCampaign(id)
    if (error) throw new Error(error)
    return getCampaign(id)?.status ?? null
  })
  ipcMain.handle('campaign:pause', (_e, id: number) => pauseCampaign(id))
  ipcMain.handle('campaign:cancel', (_e, id: number) => cancelCampaign(id))
  ipcMain.handle('campaign:retry', (_e, id: number) => retryFailed(id))
  ipcMain.handle('campaign:delete', (e, id: number) => {
    if (isRunning(id)) throw new Error('Hãy tạm dừng chiến dịch trước khi xóa')
    deleteCampaign(id)
    removeAttachments(id)
    e.sender.send('campaign:changed')
  })
  ipcMain.handle('dialog:pickFiles', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] })
    return res.canceled ? [] : res.filePaths
  })

  ipcMain.handle('members:scan', (e, accountId: string, groupId: string) =>
    guardSession(accountId, () =>
      scanGroupMembers(accountId, groupId, (p) => e.sender.send('scan:progress', { ...p, accountId }))
    )
  )
  ipcMain.handle('groupop:memberIds', (_e, accountId: string, groupId: string) => getGroupMemberIds(accountId, groupId))
  ipcMain.handle('groupop:add', (e, accountId: string, groupId: string, input: GroupOpInput) =>
    addMembers(accountId, groupId, input, (p) => e.sender.send('groupop:progress', { ...p, accountId }))
  )
  ipcMain.handle('groupop:invite', (e, accountId: string, groupId: string, input: GroupOpInput) =>
    inviteMembers(accountId, groupId, input, (p) => e.sender.send('groupop:progress', { ...p, accountId }))
  )
  ipcMain.handle('groupop:cancel', () => cancelGroupOp())
  ipcMain.handle('members:cancel', () => cancelScan())
  ipcMain.handle('members:exportXlsx', (_e, groupName: string, members: GroupMember[]) =>
    exportMembersXlsx(groupName, members)
  )
  ipcMain.handle('file:preview', (_e, path: string): FilePreview => {
    const img = nativeImage.createFromPath(path)
    const thumb = img.isEmpty() ? null : img.resize({ width: Math.min(img.getSize().width, 240) }).toDataURL()
    return { name: basename(path), size: statSync(path).size, thumb }
  })
  ipcMain.handle('dialog:importPhones', () => importPhones())
  ipcMain.handle('export:csv', (_e, req: ExportRequest) => exportCsv(req))

  createWindow()
  setupTray(() => BrowserWindow.getAllWindows()[0])
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
