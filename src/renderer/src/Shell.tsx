import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Account } from '../../shared/types'
import { Avatar, Icon, type IconName } from './ui'

export type PageId = 'overview' | 'friends' | 'groups' | 'labels' | 'messages' | 'friendRequests' | 'accounts' | 'settings'

const NAV: { section?: string; items: { id: PageId; label: string; icon: IconName }[] }[] = [
  { items: [{ id: 'overview', label: 'Tổng quan', icon: 'home' }] },
  {
    section: 'Dữ liệu',
    items: [
      { id: 'friends', label: 'Bạn bè', icon: 'user' },
      { id: 'groups', label: 'Nhóm', icon: 'users' },
      { id: 'labels', label: 'Nhãn', icon: 'tag' }
    ]
  },
  {
    section: 'Chiến dịch',
    items: [
      { id: 'messages', label: 'Gửi tin nhắn', icon: 'send' },
      { id: 'friendRequests', label: 'Kết bạn hàng loạt', icon: 'userPlus' }
    ]
  },
  {
    section: 'Hệ thống',
    items: [
      { id: 'accounts', label: 'Tài khoản', icon: 'userCircle' },
      { id: 'settings', label: 'Cấu hình', icon: 'settings' }
    ]
  }
]

export const PAGE_TITLE: Record<PageId, string> = {
  overview: 'Tổng quan',
  friends: 'Bạn bè',
  groups: 'Nhóm',
  labels: 'Nhãn',
  messages: 'Chiến dịch gửi tin nhắn',
  friendRequests: 'Kết bạn hàng loạt',
  accounts: 'Tài khoản Zalo',
  settings: 'Cấu hình'
}

function AccountMenu({
  account,
  accounts,
  onSelect,
  onManage,
  onAdd
}: {
  account: Account
  accounts: Account[]
  onSelect: (id: string) => void
  onManage: () => void
  onAdd: () => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const item = 'flex w-full items-center gap-2 px-3 py-2 text-left text-main hover:bg-slate-50'

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex h-9 items-center gap-2 rounded-md bg-white/15 pl-1.5 pr-2.5 text-white hover:bg-white/25"
      >
        <Avatar src={account.avatar} name={account.displayName} size={26} />
        <span className="max-w-40 truncate text-main font-medium">{account.displayName}</span>
        <span
          className={
            'h-2 w-2 rounded-full ' +
            (account.blockedUntil ? 'bg-amber-300' : account.online ? 'bg-green-300' : 'bg-slate-300')
          }
        />
        <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-20 w-72 overflow-hidden rounded-lg bg-white py-1 text-slate-800 shadow-xl ring-1 ring-black/5">
          {accounts.map((a) => (
            <button
              key={a.userId}
              onClick={() => {
                onSelect(a.userId)
                setOpen(false)
              }}
              className={item + (a.userId === account.userId ? ' bg-orange-50' : '')}
            >
              <Avatar src={a.avatar} name={a.displayName} size={26} />
              <span className="flex-1 truncate">{a.displayName}</span>
              <span className={'text-sub ' + (a.online ? 'text-green-600' : 'text-slate-400')}>
                {a.online ? 'Đã kết nối' : 'Chưa kết nối'}
              </span>
            </button>
          ))}
          <div className="my-1 border-t border-slate-100" />
          <button
            className={item}
            onClick={() => {
              setOpen(false)
              onAdd()
            }}
          >
            <Icon name="plus" size={16} /> Thêm tài khoản
          </button>
          <button
            className={item}
            onClick={() => {
              setOpen(false)
              onManage()
            }}
          >
            <Icon name="userCircle" size={16} /> Quản lý tài khoản
          </button>
        </div>
      )}
    </div>
  )
}

export default function Shell({
  page,
  onNavigate,
  account,
  accounts,
  onSelectAccount,
  onAddAccount,
  children
}: {
  page: PageId
  onNavigate: (p: PageId) => void
  account: Account
  accounts: Account[]
  onSelectAccount: (id: string) => void
  onAddAccount: () => void
  children: ReactNode
}): React.JSX.Element {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 bg-orange-600 px-4 text-white">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
          <Icon name="send" size={16} />
        </div>
        <span className="text-main font-semibold">AZaloHub</span>
        <div className="ml-auto">
          <AccountMenu
            account={account}
            accounts={accounts}
            onSelect={onSelectAccount}
            onManage={() => onNavigate('accounts')}
            onAdd={onAddAccount}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className={
            'flex shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] ' +
            (collapsed ? 'w-14' : 'w-56')
          }
        >
          <nav className="flex-1 overflow-auto p-2">
            {NAV.map((group, i) => (
              <div key={i} className="mb-2">
                {group.section && !collapsed && (
                  <div className="px-3 pb-1 pt-2 text-sub font-semibold uppercase tracking-wide text-slate-400">
                    {group.section}
                  </div>
                )}
                {group.items.map((it) => {
                  const active = page === it.id
                  return (
                    <button
                      key={it.id}
                      title={collapsed ? it.label : undefined}
                      onClick={() => onNavigate(it.id)}
                      className={
                        'mb-0.5 flex h-10 w-full items-center gap-3 rounded-lg px-3 text-main ' +
                        (active ? 'bg-orange-50 font-medium text-orange-600' : 'text-slate-700 hover:bg-slate-50')
                      }
                    >
                      <Icon name={it.icon} size={18} />
                      {!collapsed && <span className="flex-1 text-left">{it.label}</span>}
                      {!collapsed && active && <Icon name="chevronRight" size={14} />}
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>
          <div className={'flex border-t border-slate-100 p-2 ' + (collapsed ? 'justify-center' : 'justify-end')}>
            <button
              onClick={() => setCollapsed(!collapsed)}
              title={collapsed ? 'Mở rộng' : 'Thu gọn'}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <Icon name={collapsed ? 'expand' : 'collapse'} size={18} />
            </button>
          </div>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden p-4">{children}</main>
      </div>
    </div>
  )
}
