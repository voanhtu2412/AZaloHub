import { useMemo, useState } from 'react'
import type { Account, Friend, Group, Label, MyRole, TargetInput } from '../../shared/types'
import GroupMembersModal, { type GroupOpMode } from './GroupMembersModal'
import ScanMembersModal from './ScanMembersModal'
import { labelsByThread, resolveThreads } from './targets'
import type { ZaloState } from './useZaloData'
import { Avatar, Badge, Button, Card, DataTable, IconButton, MenuButton, PageHeader, SearchInput, Select, Toolbar, type Column } from './ui'

type Props = {
  account: Account
  z: ZaloState
  onSendTo: (targets: TargetInput[]) => void
}

const ROLE_TEXT: Record<MyRole, string> = {
  owner: 'Trưởng nhóm',
  admin: 'Phó nhóm',
  member: 'Thành viên',
  unknown: 'Chưa rõ'
}
const ROLE_TONE: Record<MyRole, 'orange' | 'blue' | 'gray'> = {
  owner: 'orange',
  admin: 'blue',
  member: 'gray',
  unknown: 'gray'
}
const canManage = (g: Group): boolean => g.myRole === 'owner' || g.myRole === 'admin'

function LabelBadges({ labels }: { labels?: Label[] }): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-1">
      {labels?.map((l) => (
        <span
          key={l.id}
          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-sub text-slate-700"
        >
          <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
          {l.text}
        </span>
      ))}
    </div>
  )
}

function Actions({
  account,
  z,
  csv,
  extra
}: {
  account: Account
  z: ZaloState
  csv: 'friends' | 'groups' | 'labels'
  extra?: React.ReactNode
}): React.JSX.Element {
  return (
    <>
      {z.syncing && z.progress && (
        <span className="text-sub text-slate-500">
          {z.progress.step}
          {z.progress.total ? ' (' + z.progress.done + '/' + z.progress.total + ')' : ''}
        </span>
      )}
      {extra}
      <Button icon="download" onClick={() => void z.exportCsv({ type: csv, accountId: account.userId })}>
        Xuất CSV
      </Button>
      <Button variant="primary" icon="refresh" disabled={z.syncing || !account.online} onClick={() => void z.sync()}>
        {z.syncing ? 'Đang đồng bộ...' : 'Đồng bộ dữ liệu'}
      </Button>
    </>
  )
}

function Page({
  title,
  actions,
  children
}: {
  title: string
  actions: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <>
      <PageHeader title={title} actions={actions} />
      <Card className="flex-1">{children}</Card>
    </>
  )
}

export function FriendsPage({ account, z, onSendTo }: Props): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const labelMap = useMemo(() => labelsByThread(z.data.labels), [z.data.labels])

  const q = query.trim().toLowerCase()
  const rows = z.data.friends.filter(
    (f) => f.displayName.toLowerCase().includes(q) || f.phoneNumber.includes(q)
  )

  const columns: Column<Friend>[] = [
    {
      key: 'name',
      title: 'Tên',
      width: '32%',
      render: (f) => (
        <div className="flex items-center gap-2">
          <Avatar src={f.avatar} name={f.displayName} />
          {f.displayName}
        </div>
      )
    },
    { key: 'zalo', title: 'Tên Zalo', render: (f) => f.zaloName },
    { key: 'phone', title: 'Số điện thoại', render: (f) => f.phoneNumber },
    { key: 'labels', title: 'Nhãn', render: (f) => <LabelBadges labels={labelMap.get(f.userId)} /> }
  ]

  const sendSelected = (): void => {
    const { targets } = resolveThreads(z.data, selected)
    onSendTo(targets)
  }

  return (
    <Page title="Bạn bè" actions={<Actions account={account} z={z} csv="friends" />}>
      <Toolbar
        right={
          selected.size > 0 && (
            <Button variant="primary" icon="send" onClick={sendSelected}>
              Gửi tin cho {selected.size} người đã chọn
            </Button>
          )
        }
      >
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm theo tên hoặc số điện thoại" />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(f) => f.userId}
        selected={selected}
        onSelectedChange={setSelected}
        empty='Chưa có dữ liệu. Bấm "Đồng bộ dữ liệu" để bắt đầu.'
      />
    </Page>
  )
}

export function GroupsPage({ account, z, onSendTo }: Props): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [scanning, setScanning] = useState<Group | null>(null)
  const [groupOp, setGroupOp] = useState<{ mode: GroupOpMode; group: Group } | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const labelMap = useMemo(() => labelsByThread(z.data.labels), [z.data.labels])

  const q = query.trim().toLowerCase()
  const rows = z.data.groups.filter(
    (g) =>
      g.name.toLowerCase().includes(q) &&
      (!roleFilter || (roleFilter === 'manage' ? canManage(g) : g.myRole === roleFilter))
  )
  const unknownRole = z.data.groups.some((g) => g.myRole === 'unknown')

  const columns: Column<Group>[] = [
    {
      key: 'name',
      title: 'Tên nhóm',
      width: '38%',
      render: (g) => (
        <div className="flex items-center gap-2">
          <Avatar src={g.avatar} name={g.name} />
          {g.name}
        </div>
      )
    },
    { key: 'members', title: 'Thành viên', width: '110px', render: (g) => g.totalMember },
    {
      key: 'role',
      title: 'Vai trò của bạn',
      width: '150px',
      render: (g) => <Badge tone={ROLE_TONE[g.myRole]}>{ROLE_TEXT[g.myRole]}</Badge>
    },
    { key: 'labels', title: 'Nhãn', render: (g) => <LabelBadges labels={labelMap.get(g.groupId)} /> },
    {
      key: 'actions',
      title: '',
      width: '60px',
      render: (g) => (
        <MenuButton
          items={[
            {
              label: 'Quét thành viên',
              icon: 'users',
              disabled: !account.online,
              onClick: () => setScanning(g)
            },
            // Thêm và mời thành viên chỉ dành cho trưởng nhóm hoặc phó nhóm
            ...(canManage(g)
              ? [
                  {
                    label: 'Thêm thành viên vào nhóm',
                    icon: 'userPlus' as const,
                    disabled: !account.online,
                    onClick: () => setGroupOp({ mode: 'add', group: g })
                  },
                  {
                    label: 'Mời vào nhóm',
                    icon: 'link' as const,
                    disabled: !account.online,
                    onClick: () => setGroupOp({ mode: 'invite', group: g })
                  }
                ]
              : []),
            { label: 'Gửi tin vào nhóm này', icon: 'send', onClick: () => onSendTo(resolveThreads(z.data, [g.groupId]).targets) }
          ]}
        />
      )
    }
  ]

  return (
    <Page title="Nhóm" actions={<Actions account={account} z={z} csv="groups" />}>
      <Toolbar
        right={
          selected.size > 0 && (
            <Button
              variant="primary"
              icon="send"
              onClick={() => onSendTo(resolveThreads(z.data, selected).targets)}
            >
              Gửi tin vào {selected.size} nhóm đã chọn
            </Button>
          )
        }
      >
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm theo tên nhóm" />
        <Select
          value={roleFilter}
          onChange={setRoleFilter}
          options={[
            { value: '', label: 'Vai trò: Tất cả' },
            { value: 'manage', label: 'Nhóm tôi quản lý' },
            { value: 'owner', label: 'Trưởng nhóm' },
            { value: 'admin', label: 'Phó nhóm' },
            { value: 'member', label: 'Thành viên' }
          ]}
          className="w-52"
        />
        {unknownRole && (
          <span className="text-sub text-amber-600">
            Hãy đồng bộ lại dữ liệu để xác định vai trò của bạn trong từng nhóm
          </span>
        )}
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(g) => g.groupId}
        selected={selected}
        onSelectedChange={setSelected}
        empty='Chưa có dữ liệu. Bấm "Đồng bộ dữ liệu" để bắt đầu.'
      />
      {groupOp && (
        <GroupMembersModal
          mode={groupOp.mode}
          accountId={account.userId}
          group={groupOp.group}
          data={z.data}
          onClose={() => setGroupOp(null)}
        />
      )}
      {scanning && (
        <ScanMembersModal
          accountId={account.userId}
          groupId={scanning.groupId}
          groupName={scanning.name}
          onClose={() => setScanning(null)}
        />
      )}
    </Page>
  )
}

export function LabelsPage({ account, z, onSendTo }: Props): React.JSX.Element {
  const [query, setQuery] = useState('')

  const names = useMemo(() => {
    const m = new Map<string, string>()
    z.data.contacts.forEach((f) => m.set(f.userId, f.displayName))
    z.data.friends.forEach((f) => m.set(f.userId, f.displayName))
    z.data.groups.forEach((g) => m.set(g.groupId, '[Nhóm] ' + g.name))
    return m
  }, [z.data])

  const q = query.trim().toLowerCase()
  const rows = z.data.labels.filter((l) => l.text.toLowerCase().includes(q))

  const columns: Column<Label>[] = [
    {
      key: 'name',
      title: 'Nhãn',
      width: '22%',
      render: (l) => (
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: l.color }} />
          {l.emoji} {l.text}
        </div>
      )
    },
    { key: 'count', title: 'Hội thoại', width: '100px', render: (l) => l.threadIds.length },
    {
      key: 'preview',
      title: 'Danh sách',
      render: (l) => (
        <div className="line-clamp-2 text-slate-500">
          {l.threadIds.map((id) => names.get(id) ?? 'Không rõ #' + id.slice(-4)).join(', ') || <Badge>Trống</Badge>}
        </div>
      )
    },
    {
      key: 'actions',
      title: '',
      width: '60px',
      render: (l) => (
        <IconButton
          icon="send"
          title="Tạo chiến dịch gửi tin cho nhãn này"
          disabled={l.threadIds.length === 0}
          onClick={() => onSendTo(resolveThreads(z.data, l.threadIds).targets)}
        />
      )
    }
  ]

  return (
    <Page title="Nhãn" actions={<Actions account={account} z={z} csv="labels" />}>
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm theo tên nhãn" />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(l) => String(l.id)}
        empty='Chưa có dữ liệu. Bấm "Đồng bộ dữ liệu" để bắt đầu.'
      />
    </Page>
  )
}
