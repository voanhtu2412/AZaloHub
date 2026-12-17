import { errMsg } from './errors'
import { useEffect, useMemo, useState } from 'react'
import { extractPhones } from '../../shared/phones'
import type { Friend, Group, GroupOpResult, SyncProgress, ZaloData } from '../../shared/types'
import { useToast } from './Toast'
import { Badge, Button, DataTable, Field, Modal, ProgressBar, SearchInput, inputClass, type Column } from './ui'

export type GroupOpMode = 'add' | 'invite'
type Tab = 'friends' | 'labels' | 'phones'

const COPY: Record<GroupOpMode, { title: string; run: string; hint: string; done: string }> = {
  add: {
    title: 'Thêm thành viên vào nhóm',
    run: 'Thêm vào nhóm',
    hint: 'Thêm trực tiếp vào nhóm. Zalo có thể từ chối nếu bạn không đủ quyền hoặc người đó không cho phép được thêm, nhất là với người chưa là bạn bè.',
    done: 'đã thêm'
  },
  invite: {
    title: 'Mời vào nhóm',
    run: 'Gửi lời mời',
    hint: 'Gửi lời mời cho từng người, họ cần đồng ý mới vào nhóm. Mỗi lời mời cách nhau vài giây để tránh bị Zalo giới hạn.',
    done: 'đã mời'
  }
}

function toggle<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

/** Thêm / mời vào nhóm: chọn bạn bè, cả một nhãn hoặc nhập số điện thoại của người chưa là bạn. Tự bỏ qua người đã ở trong nhóm */
export default function GroupMembersModal({
  mode,
  accountId,
  group,
  data,
  onClose
}: {
  mode: GroupOpMode
  accountId: string
  group: Group
  data: ZaloData
  onClose: () => void
}): React.JSX.Element {
  const copy = COPY[mode]
  const [tab, setTab] = useState<Tab>('friends')
  const [query, setQuery] = useState('')
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set())
  const [labelIds, setLabelIds] = useState<Set<number>>(new Set())
  const [pasted, setPasted] = useState('')
  const [imported, setImported] = useState<string[]>([])
  const [hideMembers, setHideMembers] = useState(true)
  const [inGroup, setInGroup] = useState<Set<string> | null>(null)
  const [memberCheckFailed, setMemberCheckFailed] = useState(false)
  const [phase, setPhase] = useState<'pick' | 'running' | 'done'>('pick')
  const [progress, setProgress] = useState<SyncProgress | null>(null)
  const [results, setResults] = useState<GroupOpResult[]>([])
  const [error, setError] = useState('')
  const toast = useToast()

  useEffect(() => {
    return window.api.onGroupOpProgress((p) => {
      if (p.accountId === accountId) setProgress(p)
    })
  }, [accountId])

  // Lấy trước danh sách thành viên hiện có để đánh dấu và loại ra khỏi lựa chọn
  useEffect(() => {
    let alive = true
    window.api
      .groupMemberIds(accountId, group.groupId)
      .then((ids) => alive && setInGroup(new Set(ids)))
      .catch(() => alive && (setInGroup(new Set()), setMemberCheckFailed(true)))
    return () => {
      alive = false
    }
  }, [accountId, group.groupId])

  // Bạn bè và người ngoài danh sách bạn có hội thoại gắn nhãn
  const people = useMemo(() => new Map([...data.contacts, ...data.friends].map((f) => [f.userId, f])), [data])
  const isMember = (id: string): boolean => inGroup?.has(id) ?? false

  // Người đã chọn = tick tay + người trong các nhãn đã chọn, trừ người đã ở trong nhóm
  const selectedIds = useMemo(() => {
    const ids = new Set(friendIds)
    for (const l of data.labels) {
      if (!labelIds.has(l.id)) continue
      for (const id of l.threadIds) if (people.has(id)) ids.add(id)
    }
    return [...ids].filter((id) => !inGroup?.has(id))
  }, [friendIds, labelIds, data.labels, people, inGroup])

  const phones = useMemo(() => [...new Set([...extractPhones(pasted), ...imported])], [pasted, imported])
  const total = selectedIds.length + phones.length

  const q = query.trim().toLowerCase()
  const shown = data.friends.filter(
    (f) => f.displayName.toLowerCase().includes(q) && !(hideMembers && isMember(f.userId))
  )
  const pickable = shown.filter((f) => !isMember(f.userId))
  const allShown = pickable.length > 0 && pickable.every((f) => friendIds.has(f.userId))

  const importFile = async (): Promise<void> => {
    const list = await window.api.importPhones()
    if (list.length === 0) return setError('Không tìm thấy số điện thoại hợp lệ trong file')
    setError('')
    setImported(list)
  }

  const run = async (): Promise<void> => {
    setError('')
    setPhase('running')
    setProgress(null)
    try {
      const fn = mode === 'add' ? window.api.addToGroup : window.api.inviteToGroup
      const res = await fn(accountId, group.groupId, { userIds: selectedIds, phones })
      setResults(res)
      setPhase('done')
      const ok = res.filter((r) => r.ok).length
      if (ok > 0) toast.success(ok + ' người ' + copy.done + ' vào nhóm ' + group.name)
      else toast.info('Không có ai được xử lý thành công. Xem chi tiết trong bảng kết quả')
    } catch (err) {
      setError(errMsg(err))
      setPhase('pick')
    }
  }

  const close = (): void => {
    if (phase === 'running') void window.api.cancelGroupOp()
    onClose()
  }

  const okCount = results.filter((r) => r.ok).length
  const skipCount = results.filter((r) => r.skipped).length
  const failCount = results.length - okCount - skipCount
  const percent = progress?.total ? Math.round(((progress.done ?? 0) / progress.total) * 100) : 0

  const columns: Column<GroupOpResult>[] = [
    { key: 'name', title: 'Người', render: (r) => r.name ?? people.get(r.userId)?.displayName ?? r.userId },
    {
      key: 'status',
      title: 'Kết quả',
      width: '120px',
      render: (r) =>
        r.ok ? (
          <Badge tone="green">Thành công</Badge>
        ) : r.skipped ? (
          <Badge tone="amber">Bỏ qua</Badge>
        ) : (
          <Badge tone="red">Lỗi</Badge>
        )
    },
    { key: 'error', title: 'Chi tiết', render: (r) => <span className={r.skipped ? 'text-slate-500' : 'text-red-600'}>{r.error}</span> }
  ]

  const row = 'flex items-center gap-2 border-b border-slate-100 px-3 py-1.5'

  return (
    <Modal title={copy.title + ': ' + group.name} onClose={close} width="max-w-3xl">
      {phase === 'pick' && (
        <div className="flex flex-col gap-3">
          <p className="text-sub text-slate-500">{copy.hint}</p>

          <div className="flex items-center gap-2">
            {(
              [
                ['friends', 'Bạn bè'],
                ['labels', 'Theo nhãn'],
                ['phones', 'Số điện thoại (chưa là bạn)']
              ] as const
            ).map(([k, t]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={
                  'rounded-md px-3 py-1 text-main ' + (tab === k ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-700')
                }
              >
                {t}
              </button>
            ))}
            {tab === 'friends' && (
              <div className="ml-auto">
                <SearchInput value={query} onChange={setQuery} placeholder="Tìm bạn bè" />
              </div>
            )}
          </div>

          {tab === 'phones' ? (
            <div className="flex flex-col gap-2">
              <Field label="Danh sách số điện thoại">
                <textarea
                  value={pasted}
                  onChange={(e) => setPasted(e.target.value)}
                  rows={8}
                  placeholder="Dán số điện thoại, mỗi số một dòng hoặc cách nhau bằng dấu phẩy"
                  className={inputClass + ' h-auto py-2'}
                />
              </Field>
              <div className="flex items-center gap-3">
                <Button icon="download" onClick={() => void importFile()}>
                  Nhập từ file (CSV, TXT, Excel)
                </Button>
                {imported.length > 0 && (
                  <span className="text-sub text-slate-500">
                    Đã nhập {imported.length} số từ file{' '}
                    <button onClick={() => setImported([])} className="underline">
                      bỏ
                    </button>
                  </span>
                )}
                <span className="ml-auto font-medium">{phones.length} số hợp lệ</span>
              </div>
              <p className="text-sub text-slate-500">
                App tra từng số để tìm tài khoản Zalo, nên mất vài giây cho mỗi số. Số không có Zalo hoặc chặn tìm kiếm theo số sẽ báo lỗi.
              </p>
            </div>
          ) : (
            <div className="h-72 overflow-auto rounded-md border border-slate-200">
              {tab === 'friends' && (
                <>
                  <label className={row + ' sticky top-0 bg-slate-50 font-medium'}>
                    <input
                      type="checkbox"
                      checked={allShown}
                      onChange={() => {
                        const next = new Set(friendIds)
                        for (const f of pickable) {
                          if (allShown) next.delete(f.userId)
                          else next.add(f.userId)
                        }
                        setFriendIds(next)
                      }}
                    />
                    Chọn tất cả đang hiển thị ({pickable.length})
                  </label>
                  {shown.map((f: Friend) => {
                    const member = isMember(f.userId)
                    return (
                      <label key={f.userId} className={row + (member ? ' text-slate-400' : '')}>
                        <input
                          type="checkbox"
                          disabled={member}
                          checked={!member && friendIds.has(f.userId)}
                          onChange={() => setFriendIds(toggle(friendIds, f.userId))}
                        />
                        {f.displayName}
                        {member && <Badge>Đã trong nhóm</Badge>}
                      </label>
                    )
                  })}
                </>
              )}
              {tab === 'labels' &&
                data.labels.map((l) => {
                  const ids = l.threadIds.filter((id) => people.has(id))
                  const free = ids.filter((id) => !isMember(id)).length
                  return (
                    <label key={l.id} className={row}>
                      <input
                        type="checkbox"
                        checked={labelIds.has(l.id)}
                        disabled={free === 0}
                        onChange={() => setLabelIds(toggle(labelIds, l.id))}
                      />
                      <span className="h-3 w-3 rounded-full" style={{ background: l.color }} />
                      {l.text}
                      <span className="text-sub text-slate-400">
                        {free} người{ids.length > free ? ' (' + (ids.length - free) + ' đã trong nhóm)' : ''}
                      </span>
                    </label>
                  )
                })}
              {data.friends.length === 0 && tab === 'friends' && (
                <p className="p-6 text-center text-slate-500">Chưa có bạn bè. Hãy đồng bộ dữ liệu trước.</p>
              )}
            </div>
          )}

          <div className="flex items-center gap-4 text-sub text-slate-600">
            {tab === 'friends' && (
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={hideMembers} onChange={(e) => setHideMembers(e.target.checked)} />
                Ẩn người đã ở trong nhóm
              </label>
            )}
            <span className="ml-auto">
              {inGroup === null
                ? 'Đang kiểm tra thành viên hiện có của nhóm...'
                : memberCheckFailed
                  ? 'Không đọc được thành viên nhóm, chưa lọc được người đã ở trong nhóm'
                  : 'Nhóm hiện có ' + inGroup.size + ' thành viên'}
            </span>
          </div>

          {error && <p className="text-main text-red-600">{error}</p>}
          <div className="flex items-center justify-end gap-3">
            <span className="mr-auto text-main">
              Đã chọn: <b>{total}</b> người
              {phones.length > 0 && <span className="text-sub text-slate-500"> (gồm {phones.length} số điện thoại)</span>}
            </span>
            <Button onClick={onClose}>Hủy</Button>
            <Button variant="primary" disabled={total === 0 || inGroup === null} onClick={() => void run()}>
              {copy.run} ({total})
            </Button>
          </div>
        </div>
      )}

      {phase === 'running' && (
        <div className="py-8">
          <p className="mb-2 text-main">
            {progress?.step ?? 'Đang bắt đầu'}
            {progress?.total ? ' (' + progress.done + '/' + progress.total + ')' : ''}
          </p>
          <ProgressBar percent={percent} />
          <p className="mt-3 text-sub text-slate-500">Bấm đóng để dừng. Những người đã xử lý trước đó không bị hoàn tác.</p>
        </div>
      )}

      {phase === 'done' && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone="green">
              {okCount} {copy.done}
            </Badge>
            {skipCount > 0 && <Badge tone="amber">{skipCount} bỏ qua hoặc chưa xử lý</Badge>}
            <Badge tone={failCount > 0 ? 'red' : 'gray'}>{failCount} lỗi</Badge>
            {results.length < total && <Badge tone="amber">Đã dừng sớm</Badge>}
          </div>
          <div className="flex h-[44vh] flex-col rounded-md border border-slate-200">
            <DataTable columns={columns} rows={results} rowKey={(r) => r.userId} />
          </div>
          <div className="mt-3 flex justify-end">
            <Button variant="primary" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
}
