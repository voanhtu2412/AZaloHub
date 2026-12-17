import { errMsg } from './errors'
import { useCallback, useEffect, useState } from 'react'
import type { Account, AccountInfo, TargetInput } from '../../shared/types'
import AccountsPage from './AccountsPage'
import CampaignsPage from './CampaignsPage'
import { FriendsPage, GroupsPage, LabelsPage } from './DataPages'
import LoginCard from './LoginCard'
import OverviewPage from './OverviewPage'
import SettingsPage from './SettingsPage'
import Shell, { type PageId } from './Shell'
import { Button, Modal } from './ui'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'
import { useZaloData } from './useZaloData'

function Workspace({
  account,
  accounts,
  page,
  setPage,
  onSelect,
  onAdd,
  onReconnect,
  onRemove,
  onUnblock
}: {
  account: Account
  accounts: Account[]
  page: PageId
  setPage: (p: PageId) => void
  onSelect: (id: string) => void
  onAdd: () => void
  onReconnect: (id: string) => Promise<void>
  onRemove: (a: Account) => void | Promise<void>
  onUnblock: (a: Account) => void | Promise<void>
}): React.JSX.Element {
  const z = useZaloData(account.userId)
  const [prefill, setPrefill] = useState<TargetInput[] | null>(null)
  const clearPrefill = useCallback(() => setPrefill(null), [])

  const sendTo = (targets: TargetInput[]): void => {
    setPrefill(targets)
    setPage('messages')
  }

  return (
    <Shell
      page={page}
      onNavigate={setPage}
      account={account}
      accounts={accounts}
      onSelectAccount={onSelect}
      onAddAccount={onAdd}
    >
      {account.blockedUntil && page !== 'accounts' && (
        <div className="mb-3 flex items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sub text-amber-800">
          <span className="flex-1">
            Tài khoản tạm nghỉ đến {new Date(account.blockedUntil).toLocaleString('vi-VN')} vì Zalo báo giới hạn
            {account.blockReason ? ': ' + account.blockReason : ''}. Các chiến dịch và thao tác nhóm sẽ không chạy trong thời gian này.
          </span>
          <Button onClick={() => onUnblock(account)}>Bỏ tạm nghỉ</Button>
        </div>
      )}
      {!account.online && page !== 'accounts' && (
        <div className="mb-3 flex items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sub text-amber-800">
          Tài khoản này chưa kết nối Zalo. Chiến dịch sẽ tự tạm dừng.
          <Button onClick={() => void onReconnect(account.userId)}>Kết nối lại</Button>
        </div>
      )}

      {page === 'overview' && <OverviewPage account={account} accounts={accounts} z={z} onNavigate={setPage} />}
      {page === 'friends' && <FriendsPage account={account} z={z} onSendTo={sendTo} />}
      {page === 'groups' && <GroupsPage account={account} z={z} onSendTo={sendTo} />}
      {page === 'labels' && <LabelsPage account={account} z={z} onSendTo={sendTo} />}
      {page === 'messages' && (
        <CampaignsPage account={account} kind="message" prefill={prefill} onPrefillUsed={clearPrefill} />
      )}
      {page === 'friendRequests' && (
        <CampaignsPage account={account} kind="friend" prefill={null} onPrefillUsed={clearPrefill} />
      )}
      {page === 'settings' && <SettingsPage />}
      {page === 'accounts' && (
        <AccountsPage
          accounts={accounts}
          activeId={account.userId}
          onSelect={onSelect}
          onAdd={onAdd}
          onReconnect={onReconnect}
          onRemove={onRemove}
          onUnblock={onUnblock}
        />
      )}
    </Shell>
  )
}

export default function App(): React.JSX.Element {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [page, setPage] = useState<PageId>('overview')
  const [adding, setAdding] = useState(false)
  const [booting, setBooting] = useState(true)
  const toast = useToast()
  const confirm = useConfirm()

  const apply = useCallback((list: Account[], preferId?: string) => {
    setAccounts(list)
    setActiveId((cur) => {
      const wanted = preferId ?? cur
      if (wanted && list.some((a) => a.userId === wanted)) return wanted
      return (list.find((a) => a.online) ?? list[0])?.userId ?? null
    })
  }, [])

  // Main process đổi trạng thái tài khoản (hết phiên, tạm nghỉ) thì tải lại danh sách
  useEffect(
    () => window.api.onAccountsChanged(() => void window.api.listAccounts().then((list) => apply(list))),
    [apply]
  )

  useEffect(() => {
    void window.api
      .resumeAllAccounts()
      .then((list) => apply(list))
      .finally(() => setBooting(false))
  }, [apply])

  const onLoggedIn = useCallback(
    (info: AccountInfo) => {
      void window.api.listAccounts().then((list) => apply(list, info.userId))
      setAdding(false)
      toast.success('Đã đăng nhập tài khoản ' + info.displayName)
    },
    [apply, toast]
  )

  const reconnect = useCallback(
    async (id: string): Promise<void> => {
      try {
        apply(await window.api.reconnectAccount(id))
        toast.success('Đã kết nối lại tài khoản')
      } catch (err) {
        toast.error(errMsg(err))
      }
    },
    [apply, toast]
  )

  const unblock = useCallback(
    async (a: Account): Promise<void> => {
      const ok = await confirm({
        title: 'Bỏ tạm nghỉ tài khoản',
        message: (
          <>
            Bỏ tạm nghỉ cho <b>{a.displayName}</b>? Gửi tiếp khi Zalo đang giới hạn có thể khiến tài khoản bị khóa.
          </>
        ),
        confirmText: 'Bỏ tạm nghỉ',
        danger: true
      })
      if (!ok) return
      apply(await window.api.unblockAccount(a.userId))
      toast.success('Đã bỏ tạm nghỉ cho tài khoản ' + a.displayName)
    },
    [apply, toast, confirm]
  )

  const remove = useCallback(
    async (a: Account): Promise<void> => {
      const ok = await confirm({
        title: 'Gỡ tài khoản',
        message: (
          <>
            Gỡ tài khoản <b>{a.displayName}</b>? Phiên đăng nhập, dữ liệu đồng bộ và mọi chiến dịch của tài khoản này sẽ bị xóa.
          </>
        ),
        confirmText: 'Gỡ tài khoản',
        danger: true
      })
      if (!ok) return
      apply(await window.api.removeAccount(a.userId))
      toast.success('Đã gỡ tài khoản ' + a.displayName)
    },
    [apply, toast, confirm]
  )

  const active = accounts.find((a) => a.userId === activeId) ?? null

  if (booting) return <div className="flex h-full items-center justify-center text-slate-500">Đang tải...</div>

  if (!active) {
    return (
      <div className="flex h-full items-center justify-center bg-orange-600">
        <div className="w-[26rem] rounded-xl bg-white p-8 shadow-xl">
          <h1 className="mb-1 text-center text-main font-semibold text-orange-600">AZaloHub</h1>
          <LoginCard onSuccess={onLoggedIn} />
        </div>
      </div>
    )
  }

  return (
    <>
      <Workspace
        key={active.userId}
        account={active}
        accounts={accounts}
        page={page}
        setPage={setPage}
        onSelect={setActiveId}
        onAdd={() => setAdding(true)}
        onReconnect={reconnect}
        onRemove={remove}
        onUnblock={unblock}
      />
      {adding && (
        <Modal
          title="Thêm tài khoản Zalo"
          onClose={() => {
            void window.api.cancelLogin()
            setAdding(false)
          }}
          width="max-w-md"
        >
          <LoginCard onSuccess={onLoggedIn} onCancel={() => setAdding(false)} />
        </Modal>
      )}
    </>
  )
}
