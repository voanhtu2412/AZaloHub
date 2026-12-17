import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Settings } from '../shared/settings'
import type {
  Account,
  Campaign,
  CampaignInput,
  CampaignStatus,
  CampaignTarget,
  DailyStat,
  FilePreview,
  GroupMember,
  GroupOpInput,
  GroupOpResult,
  MemberScanResult,
  ExportRequest,
  LoginEvent,
  SyncProgress,
  SyncResult,
  TodayStats,
  ZaloData
} from '../shared/types'

const subscribe = <T>(channel: string, cb: (payload: T) => void): (() => void) => {
  const listener = (_: unknown, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api = {
  resumeAllAccounts: (): Promise<Account[]> => ipcRenderer.invoke('accounts:resumeAll'),
  listAccounts: (): Promise<Account[]> => ipcRenderer.invoke('accounts:list'),
  reconnectAccount: (id: string): Promise<Account[]> => ipcRenderer.invoke('accounts:reconnect', id),
  unblockAccount: (id: string): Promise<Account[]> => ipcRenderer.invoke('accounts:unblock', id),
  removeAccount: (id: string): Promise<Account[]> => ipcRenderer.invoke('accounts:remove', id),
  loginQR: (): Promise<void> => ipcRenderer.invoke('login:qr'),
  cancelLogin: (): Promise<void> => ipcRenderer.invoke('login:cancel'),

  loadData: (accountId: string): Promise<ZaloData> => ipcRenderer.invoke('data:load', accountId),
  sync: (accountId: string): Promise<SyncResult> => ipcRenderer.invoke('sync:run', accountId),

  dailyStats: (accountId: string, days: number): Promise<DailyStat[]> =>
    ipcRenderer.invoke('stats:daily', accountId, days),
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (s: Settings): Promise<Settings> => ipcRenderer.invoke('settings:save', s),
  todayStats: (accountId: string): Promise<TodayStats> => ipcRenderer.invoke('stats:today', accountId),
  listCampaigns: (accountId: string): Promise<Campaign[]> => ipcRenderer.invoke('campaign:list', accountId),
  campaignTargets: (id: number): Promise<CampaignTarget[]> => ipcRenderer.invoke('campaign:targets', id),
  createCampaign: (accountId: string, input: CampaignInput): Promise<number> =>
    ipcRenderer.invoke('campaign:create', accountId, input),
  sendTest: (
    accountId: string,
    template: string,
    attachments: string[],
    recipient: { userId: string; name: string } | null
  ): Promise<void> => ipcRenderer.invoke('campaign:testSend', accountId, template, attachments, recipient),
  openLogs: (): Promise<string> => ipcRenderer.invoke('logs:open'),
  startCampaign: (id: number): Promise<CampaignStatus | null> => ipcRenderer.invoke('campaign:start', id),
  pauseCampaign: (id: number): Promise<void> => ipcRenderer.invoke('campaign:pause', id),
  cancelCampaign: (id: number): Promise<void> => ipcRenderer.invoke('campaign:cancel', id),
  retryCampaign: (id: number): Promise<void> => ipcRenderer.invoke('campaign:retry', id),
  deleteCampaign: (id: number): Promise<void> => ipcRenderer.invoke('campaign:delete', id),
  exportCsv: (req: ExportRequest): Promise<string | null> => ipcRenderer.invoke('export:csv', req),
  importPhones: (): Promise<string[]> => ipcRenderer.invoke('dialog:importPhones'),
  scanGroupMembers: (accountId: string, groupId: string): Promise<MemberScanResult> =>
    ipcRenderer.invoke('members:scan', accountId, groupId),
  groupMemberIds: (accountId: string, groupId: string): Promise<string[]> =>
    ipcRenderer.invoke('groupop:memberIds', accountId, groupId),
  addToGroup: (accountId: string, groupId: string, input: GroupOpInput): Promise<GroupOpResult[]> =>
    ipcRenderer.invoke('groupop:add', accountId, groupId, input),
  inviteToGroup: (accountId: string, groupId: string, input: GroupOpInput): Promise<GroupOpResult[]> =>
    ipcRenderer.invoke('groupop:invite', accountId, groupId, input),
  cancelGroupOp: (): Promise<void> => ipcRenderer.invoke('groupop:cancel'),
  onGroupOpProgress: (cb: (p: SyncProgress) => void) => subscribe('groupop:progress', cb),
  cancelScan: (): Promise<void> => ipcRenderer.invoke('members:cancel'),
  exportMembersXlsx: (groupName: string, members: GroupMember[]): Promise<string | null> =>
    ipcRenderer.invoke('members:exportXlsx', groupName, members),
  filePreview: (path: string): Promise<FilePreview> => ipcRenderer.invoke('file:preview', path),
  /** Đường dẫn thật của file được kéo thả vào cửa sổ */
  pathForFile: (file: File): string => webUtils.getPathForFile(file),
  pickFiles: (): Promise<string[]> => ipcRenderer.invoke('dialog:pickFiles'),

  onAccountsChanged: (cb: () => void) => subscribe<void>('accounts:changed', cb),
  onCampaignChanged: (cb: () => void) => subscribe<void>('campaign:changed', cb),
  onLoginEvent: (cb: (e: LoginEvent) => void) => subscribe('login:event', cb),
  onScanProgress: (cb: (p: SyncProgress) => void) => subscribe('scan:progress', cb),
  onSyncProgress: (cb: (p: SyncProgress) => void) => subscribe('sync:progress', cb)
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
