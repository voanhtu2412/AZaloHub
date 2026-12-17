import { errMsg } from './errors'
import { useEffect, useState } from 'react'
import type { GroupMember, MemberScanResult, SyncProgress } from '../../shared/types'
import { useToast } from './Toast'
import { Badge, Button, DataTable, Modal, ProgressBar, type Column } from './ui'

const columns: Column<GroupMember>[] = [
  { key: 'uid', title: 'UID', width: '22%', render: (m) => m.userId },
  { key: 'name', title: 'Tên hiển thị', render: (m) => m.displayName },
  { key: 'phone', title: 'Số điện thoại', width: '150px', render: (m) => m.phoneNumber },
  { key: 'role', title: 'Vai trò', width: '120px', render: (m) => m.role },
  { key: 'friend', title: 'Bạn bè', width: '90px', render: (m) => (m.isFriend ? <Badge tone="green">Có</Badge> : '') }
]

/** Quét thành viên của một nhóm, xem trước kết quả rồi xuất Excel */
export default function ScanMembersModal({
  accountId,
  groupId,
  groupName,
  onClose
}: {
  accountId: string
  groupId: string
  groupName: string
  onClose: () => void
}): React.JSX.Element {
  const [progress, setProgress] = useState<SyncProgress | null>(null)
  const [result, setResult] = useState<MemberScanResult | null>(null)
  const [error, setError] = useState('')
  const toast = useToast()

  useEffect(() => {
    let alive = true
    const off = window.api.onScanProgress((p) => {
      if (alive && p.accountId === accountId) setProgress(p)
    })
    window.api
      .scanGroupMembers(accountId, groupId)
      .then((r) => alive && setResult(r))
      .catch((err) => alive && setError(errMsg(err)))
    return () => {
      alive = false
      off()
    }
  }, [accountId, groupId])

  const close = (): void => {
    if (!result) void window.api.cancelScan()
    onClose()
  }

  const exportXlsx = async (): Promise<void> => {
    if (!result) return
    try {
      const path = await window.api.exportMembersXlsx(result.groupName, result.members)
      if (path) toast.success('Đã xuất Excel: ' + path)
    } catch (err) {
      setError(errMsg(err))
    }
  }

  const withPhone = result?.members.filter((m) => m.phoneNumber).length ?? 0
  const percent = progress?.total ? Math.round(((progress.done ?? 0) / progress.total) * 100) : 0

  return (
    <Modal title={'Quét thành viên: ' + groupName} onClose={close} width="max-w-4xl">
      {error && <p className="mb-3 text-main text-red-600">{error}</p>}

      {!result && !error && (
        <div className="py-8">
          <p className="mb-2 text-main">
            {progress?.step ?? 'Đang bắt đầu'}
            {progress?.total ? ' (' + progress.done + '/' + progress.total + ')' : ''}
          </p>
          <ProgressBar percent={percent} />
          <p className="mt-3 text-sub text-slate-500">Nhóm đông có thể mất vài phút. Có thể bấm đóng để hủy.</p>
        </div>
      )}

      {result && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone="orange">Tổng {result.members.length} thành viên</Badge>
            <Badge tone="green">{withPhone} có số điện thoại</Badge>
            <Badge>{result.members.length - withPhone} không có số</Badge>
            {result.excludedAdmins > 0 && (
              <Badge tone="amber">Đã loại {result.excludedAdmins} trưởng nhóm / phó nhóm (theo Cấu hình)</Badge>
            )}
          </div>
          <div className="flex h-[48vh] flex-col rounded-md border border-slate-200">
            <DataTable columns={columns} rows={result.members} rowKey={(m) => m.userId} />
          </div>
          <p className="mt-2 text-sub text-slate-500">
            Zalo thường chỉ cho thấy số điện thoại của bạn bè hoặc người đã cho phép hiển thị, nên nhiều thành viên sẽ không
            có số. UID thì luôn có.
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <Button onClick={onClose}>Đóng</Button>
            <Button variant="primary" icon="download" onClick={() => void exportXlsx()}>
              Xuất Excel
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
}
