import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Account, Campaign, DailyStat, TodayStats } from '../../shared/types'
import type { PageId } from './Shell'
import { STATUS_TEXT, STATUS_TONE } from './CampaignsPage'
import type { ZaloState } from './useZaloData'
import { Avatar, Badge, Button, Card, Icon, PageHeader, ProgressBar, type IconName } from './ui'

const DAYS = 7

function Panel({
  title,
  action,
  children,
  className = ''
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <Card className={className}>
      <div className="flex items-center border-b border-slate-100 px-4 py-3">
        <h2 className="flex-1 text-main font-semibold">{title}</h2>
        {action}
      </div>
      <div className="min-h-0 flex-1 p-4">{children}</div>
    </Card>
  )
}

function Kpi({
  icon,
  label,
  value,
  sub,
  onClick
}: {
  icon: IconName
  label: string
  value: number | string
  sub: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      className="flex items-start gap-3 rounded-lg bg-white p-4 text-left transition hover:ring-1 hover:ring-orange-300"
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
        <Icon name={icon} size={22} />
      </div>
      <div className="min-w-0">
        <div className="text-sub text-slate-500">{label}</div>
        <div className="text-2xl font-semibold leading-8">{value}</div>
        <div className="truncate text-sub text-slate-400">{sub}</div>
      </div>
    </button>
  )
}

/** Biểu đồ cột nhóm: tin nhắn và lời mời kết bạn gửi thành công mỗi ngày */
function ActivityChart({ data }: { data: DailyStat[] }): React.JSX.Element {
  const peak = Math.max(...data.flatMap((d) => [d.message, d.friend]))
  const max = Math.max(5, Math.ceil(peak / 5) * 5)
  const todayKey = data[data.length - 1]?.date
  const label = (date: string): string => (date === todayKey ? 'Hôm nay' : date.slice(8) + '/' + date.slice(5, 7))

  return (
    <div>
      <div className="mb-3 flex gap-4 text-sub text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-orange-500" /> Tin nhắn
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Lời mời kết bạn
        </span>
      </div>
      <div className="relative h-44">
        {[0, 0.5, 1].map((r) => (
          <div
            key={r}
            className="absolute inset-x-0 border-t border-dashed border-slate-200"
            style={{ bottom: r * 100 + '%' }}
          >
            <span className="absolute -top-2 left-0 bg-white pr-1 text-sub text-slate-400">{Math.round(max * r)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end justify-around pl-7">
          {data.map((d) => (
            <div key={d.date} className="flex h-full w-full items-end justify-center gap-1">
              {(
                [
                  ['message', 'bg-orange-500', 'Tin nhắn', d.message],
                  ['friend', 'bg-sky-500', 'Lời mời', d.friend]
                ] as const
              ).map(([key, color, name, n]) => (
                <div
                  key={key}
                  title={label(d.date) + ' · ' + name + ': ' + n}
                  className="flex h-full w-5 flex-col items-center justify-end"
                >
                  {n > 0 && <span className="mb-0.5 text-sub text-slate-600">{n}</span>}
                  <div className={'w-full rounded-t ' + color} style={{ height: (n / max) * 100 + '%' }} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-around pl-7 pt-1">
        {data.map((d) => (
          <div key={d.date} className={'w-full text-center text-sub ' + (d.date === todayKey ? 'font-medium text-orange-600' : 'text-slate-500')}>
            {label(d.date)}
          </div>
        ))}
      </div>
    </div>
  )
}

function QuickAction({
  icon,
  title,
  desc,
  onClick,
  disabled
}: {
  icon: IconName
  title: string
  desc: string
  onClick: () => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-left transition enabled:hover:border-orange-300 enabled:hover:bg-orange-50 disabled:opacity-50"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-orange-100 text-orange-600">
        <Icon name={icon} size={18} />
      </div>
      <div className="min-w-0">
        <div className="font-medium">{title}</div>
        <div className="truncate text-sub text-slate-500">{desc}</div>
      </div>
    </button>
  )
}

export default function OverviewPage({
  account,
  accounts,
  z,
  onNavigate
}: {
  account: Account
  accounts: Account[]
  z: ZaloState
  onNavigate: (p: PageId) => void
}): React.JSX.Element {
  const [today, setToday] = useState<TodayStats>({ message: 0, friend: 0 })
  const [daily, setDaily] = useState<DailyStat[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])

  const refresh = useCallback(() => {
    void window.api.todayStats(account.userId).then(setToday)
    void window.api.dailyStats(account.userId, DAYS).then(setDaily)
    void window.api.listCampaigns(account.userId).then(setCampaigns)
  }, [account.userId])

  useEffect(() => {
    refresh()
    return window.api.onCampaignChanged(refresh)
  }, [refresh])

  const { friends, groups, labels } = z.data
  const synced = friends.length + groups.length + labels.length > 0

  const stats = useMemo(() => {
    const labeled = new Set(labels.flatMap((l) => l.threadIds))
    return {
      withPhone: friends.filter((f) => f.phoneNumber).length,
      members: groups.reduce((sum, g) => sum + g.totalMember, 0),
      labeled: labeled.size,
      topGroups: [...groups].sort((a, b) => b.totalMember - a.totalMember).slice(0, 5),
      labelBars: [...labels].sort((a, b) => b.threadIds.length - a.threadIds.length)
    }
  }, [friends, groups, labels])

  const active = campaigns.filter((c) => ['running', 'queued', 'scheduled', 'paused'].includes(c.status))
  const running = campaigns.filter((c) => c.status === 'running').length
  const online = accounts.filter((a) => a.online).length
  const topMembers = stats.topGroups[0]?.totalMember || 1
  const topLabel = stats.labelBars[0]?.threadIds.length || 1

  return (
    <div className="min-h-0 flex-1 overflow-auto pr-1">
      <PageHeader
        title="Tổng quan"
        actions={
          <Button variant="primary" icon="refresh" disabled={z.syncing || !account.online} onClick={() => void z.sync()}>
            {z.syncing ? 'Đang đồng bộ...' : 'Đồng bộ dữ liệu'}
          </Button>
        }
      />

      {!synced && (
        <div className="mb-3 flex items-center gap-3 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-orange-800">
          <Icon name="alert" size={18} />
          Tài khoản này chưa có dữ liệu. Bấm "Đồng bộ dữ liệu" để lấy bạn bè, nhóm và nhãn.
        </div>
      )}

      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon="user"
          label="Bạn bè"
          value={friends.length}
          sub={stats.withPhone + ' người có số điện thoại'}
          onClick={() => onNavigate('friends')}
        />
        <Kpi
          icon="users"
          label="Nhóm"
          value={groups.length}
          sub={stats.members.toLocaleString('vi-VN') + ' thành viên trong các nhóm'}
          onClick={() => onNavigate('groups')}
        />
        <Kpi
          icon="tag"
          label="Nhãn"
          value={labels.length}
          sub={stats.labeled + ' hội thoại được gắn nhãn'}
          onClick={() => onNavigate('labels')}
        />
        <Kpi
          icon="userCircle"
          label="Tài khoản kết nối"
          value={online + '/' + accounts.length}
          sub={'Đang dùng: ' + account.displayName}
          onClick={() => onNavigate('accounts')}
        />
      </div>

      <div className="mb-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Panel title={'Hoạt động ' + DAYS + ' ngày gần nhất'} className="xl:col-span-2">
          {daily.length > 0 && <ActivityChart data={daily} />}
        </Panel>

        <Panel title="Hôm nay">
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-orange-50 p-3">
              <div className="flex items-center gap-1.5 text-sub text-orange-700">
                <Icon name="send" size={14} /> Tin nhắn
              </div>
              <div className="text-2xl font-semibold">{today.message}</div>
            </div>
            <div className="rounded-lg bg-sky-50 p-3">
              <div className="flex items-center gap-1.5 text-sub text-sky-700">
                <Icon name="userPlus" size={14} /> Lời mời
              </div>
              <div className="text-2xl font-semibold">{today.friend}</div>
            </div>
          </div>
          <div className="mb-2 text-sub text-slate-500">
            {running > 0 ? running + ' chiến dịch đang chạy' : 'Không có chiến dịch nào đang chạy'}
          </div>
          <div className="grid gap-2">
            <QuickAction
              icon="send"
              title="Chiến dịch gửi tin"
              desc="Gửi tin theo nhãn, nhóm, bạn bè"
              onClick={() => onNavigate('messages')}
            />
            <QuickAction
              icon="userPlus"
              title="Kết bạn hàng loạt"
              desc="Gửi lời mời từ danh sách số điện thoại"
              onClick={() => onNavigate('friendRequests')}
            />
            <QuickAction icon="users" title="Quét thành viên nhóm" desc="Xuất UID và số điện thoại ra Excel" onClick={() => onNavigate('groups')} />
          </div>
        </Panel>
      </div>

      <div className="mb-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Panel
          title="Chiến dịch đang hoạt động"
          className="xl:col-span-2"
          action={
            <button className="text-sub text-orange-600 hover:underline" onClick={() => onNavigate('messages')}>
              Xem tất cả
            </button>
          }
        >
          {active.length === 0 && (
            <p className="py-6 text-center text-slate-500">Không có chiến dịch nào đang chạy hoặc chờ.</p>
          )}
          <div className="grid gap-4">
            {active.map((c) => {
              const done = c.sent + c.failed
              return (
                <div key={c.id}>
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-medium">{c.name}</span>
                    <Badge tone={STATUS_TONE[c.status]}>{STATUS_TEXT[c.status]}</Badge>
                    <span className="ml-auto text-sub text-slate-500">
                      {c.kind === 'friend' ? 'Kết bạn hàng loạt' : 'Gửi tin nhắn'}
                    </span>
                  </div>
                  <ProgressBar percent={c.total ? Math.round((done / c.total) * 100) : 0} />
                  <div className="mt-1 text-sub text-slate-500">
                    {c.sent} thành công · {c.failed} lỗi · {c.total - done} chờ
                    {c.note ? ' — ' + c.note : ''}
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>

        <Panel title="Nhãn theo số hội thoại">
          {stats.labelBars.length === 0 && <p className="py-6 text-center text-slate-500">Chưa có nhãn.</p>}
          <div className="grid gap-3">
            {stats.labelBars.map((l) => (
              <div key={l.id}>
                <div className="mb-1 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
                  <span className="flex-1 truncate">{l.text}</span>
                  <span className="text-sub text-slate-500">{l.threadIds.length}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded bg-slate-100">
                  <div
                    className="h-full rounded"
                    style={{ width: (l.threadIds.length / topLabel) * 100 + '%', background: l.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="mb-1 grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Panel
          title="Nhóm đông thành viên nhất"
          className="xl:col-span-2"
          action={
            <button className="text-sub text-orange-600 hover:underline" onClick={() => onNavigate('groups')}>
              Xem tất cả
            </button>
          }
        >
          {stats.topGroups.length === 0 && <p className="py-6 text-center text-slate-500">Chưa có nhóm.</p>}
          <div className="grid gap-3">
            {stats.topGroups.map((g) => (
              <div key={g.groupId} className="flex items-center gap-3">
                <Avatar src={g.avatar} name={g.name} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center">
                    <span className="flex-1 truncate">{g.name}</span>
                    <span className="text-sub text-slate-500">{g.totalMember} thành viên</span>
                  </div>
                  <ProgressBar percent={(g.totalMember / topMembers) * 100} />
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Tài khoản">
          <div className="grid gap-3">
            {accounts.map((a) => (
              <div key={a.userId} className="flex items-center gap-3">
                <Avatar src={a.avatar} name={a.displayName} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="truncate">{a.displayName}</div>
                  {a.userId === account.userId && <div className="text-sub text-orange-600">Đang dùng</div>}
                </div>
                <Badge tone={a.online ? 'green' : 'gray'}>{a.online ? 'Đã kết nối' : 'Chưa kết nối'}</Badge>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  )
}
