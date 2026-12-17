import { useState } from 'react'
import type { Account } from '../../shared/types'
import { Avatar, Badge, Button, Card, DataTable, IconButton, PageHeader, type Column } from './ui'

export default function AccountsPage({
  accounts,
  activeId,
  onSelect,
  onAdd,
  onReconnect,
  onRemove,
  onUnblock
}: {
  accounts: Account[]
  activeId: string
  onSelect: (id: string) => void
  onAdd: () => void
  onReconnect: (id: string) => Promise<void>
  onRemove: (a: Account) => void | Promise<void>
  onUnblock: (a: Account) => void | Promise<void>
}): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null)

  const reconnect = async (id: string): Promise<void> => {
    setBusy(id)
    await onReconnect(id)
    setBusy(null)
  }

  const columns: Column<Account>[] = [
    {
      key: 'name',
      title: 'Tài khoản',
      width: '34%',
      render: (a) => (
        <div className="flex items-center gap-2">
          <Avatar src={a.avatar} name={a.displayName} />
          <span className="font-medium">{a.displayName}</span>
          {a.userId === activeId && <Badge tone="orange">Đang dùng</Badge>}
        </div>
      )
    },
    { key: 'id', title: 'ID Zalo', render: (a) => a.userId },
    {
      key: 'status',
      title: 'Trạng thái',
      width: '150px',
      render: (a) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={a.online ? 'green' : 'gray'}>{a.online ? 'Đã kết nối' : 'Chưa kết nối'}</Badge>
          {a.blockedUntil && (
            <span title={a.blockReason ?? ''}>
              <Badge tone="amber">Tạm nghỉ đến {new Date(a.blockedUntil).toLocaleString('vi-VN')}</Badge>
            </span>
          )}
        </div>
      )
    },
    {
      key: 'actions',
      title: 'Thao tác',
      width: '150px',
      render: (a) => (
        <div className="flex gap-0.5">
          {a.blockedUntil && <IconButton icon="play" tone="success" title="Bỏ tạm nghỉ" onClick={() => onUnblock(a)} />}
          {a.userId !== activeId && <IconButton icon="check" title="Chuyển sang tài khoản này" onClick={() => onSelect(a.userId)} />}
          {!a.online && (
            <IconButton
              icon="refresh"
              title="Kết nối lại"
              disabled={busy === a.userId}
              onClick={() => void reconnect(a.userId)}
            />
          )}
          <IconButton icon="trash" tone="danger" title="Gỡ tài khoản" onClick={() => onRemove(a)} />
        </div>
      )
    }
  ]

  return (
    <>
      <PageHeader
        title="Tài khoản Zalo"
        actions={
          <Button variant="primary" icon="plus" onClick={onAdd}>
            Thêm
          </Button>
        }
      />
      <Card className="flex-1">
        <DataTable columns={columns} rows={accounts} rowKey={(a) => a.userId} />
      </Card>
      <p className="mt-2 text-sub text-slate-500">
        Tài khoản chưa kết nối: bấm "Kết nối lại". Nếu vẫn lỗi, thêm tài khoản và quét QR lại bằng chính tài khoản đó.
      </p>
    </>
  )
}
