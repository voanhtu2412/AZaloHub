import { errMsg } from './errors'
import { useCallback, useEffect, useState } from 'react'
import type { Account, Campaign, CampaignKind, CampaignStatus, CampaignTarget, FilePreview, TargetInput } from '../../shared/types'
import CampaignForm from './CampaignForm'
import { estimateRun, formatDuration } from '../../shared/estimate'
import type { Settings } from '../../shared/settings'
import { renderTemplate } from '../../shared/template'
import FriendRequestForm from './FriendRequestForm'
import PacingNote from './PacingNote'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'
import {
  Badge,
  Button,
  Card,
  DataTable,
  IconButton,
  Icon,
  Modal,
  PageHeader,
  ProgressBar,
  SearchInput,
  Select,
  Toolbar,
  type Column
} from './ui'

export const STATUS_TEXT: Record<CampaignStatus, string> = {
  draft: 'Nháp',
  scheduled: 'Đã hẹn giờ',
  queued: 'Chờ đến lượt',
  running: 'Đang chạy',
  paused: 'Tạm dừng',
  done: 'Hoàn thành',
  cancelled: 'Đã hủy'
}

export const STATUS_TONE: Record<CampaignStatus, 'gray' | 'amber' | 'green' | 'orange' | 'blue' | 'red' | 'purple'> = {
  draft: 'gray',
  scheduled: 'amber',
  queued: 'purple',
  running: 'green',
  paused: 'orange',
  done: 'blue',
  cancelled: 'red'
}

export const fmtTime = (t: number): string => new Date(t).toLocaleString('vi-VN')

function SentText({ text, fallback }: { text: string | null; fallback: string }): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  const shown = text ?? fallback
  if (!shown) return null
  return (
    <button
      onClick={() => setOpen(!open)}
      title={open ? 'Thu gọn' : 'Bấm để xem đầy đủ'}
      className={'block w-full whitespace-pre-wrap text-left ' + (open ? '' : 'line-clamp-2 ') + (text === null ? 'italic text-slate-400' : '')}
    >
      {shown}
    </button>
  )
}

/** File đính kèm của chiến dịch: ảnh hiện ảnh thu nhỏ, file khác hiện biểu tượng cùng tên */
function AttachmentThumbs({ files }: { files: string[] }): React.JSX.Element {
  const [previews, setPreviews] = useState<Record<string, FilePreview | null>>({})

  useEffect(() => {
    for (const path of files) {
      window.api
        .filePreview(path)
        .then((p) => setPreviews((prev) => ({ ...prev, [path]: p })))
        .catch(() => setPreviews((prev) => ({ ...prev, [path]: null })))
    }
  }, [files])

  return (
    <div className="flex flex-wrap gap-3">
      {files.map((path) => {
        const p = previews[path]
        const missing = path in previews && p === null
        return (
          <div key={path} className="w-24">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50">
              {p?.thumb ? (
                <img src={p.thumb} className="h-full w-full object-cover" />
              ) : (
                <Icon name="paperclip" size={26} className="text-slate-400" />
              )}
            </div>
            <div className="mt-1 truncate text-sub" title={path}>
              {p?.name ?? path.split(/[\\/]/).pop()}
            </div>
            {missing && <div className="text-sub text-red-600">Không còn file</div>}
          </div>
        )
      })}
    </div>
  )
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5 last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  )
}

/** Chi tiết chiến dịch: nội dung và file đã gửi, thông tin chung và nhật ký từng người nhận kèm nội dung thật đã gửi */
function CampaignDetail({ campaign, onClose }: { campaign: Campaign; onClose: () => void }): React.JSX.Element {
  const [targets, setTargets] = useState<CampaignTarget[]>([])

  useEffect(() => {
    const load = (): void => void window.api.campaignTargets(campaign.id).then(setTargets)
    load()
    return window.api.onCampaignChanged(load)
  }, [campaign.id])

  const friend = campaign.kind === 'friend'
  const label = { pending: 'Chờ gửi', sending: 'Không rõ', sent: friend ? 'Đã mời' : 'Đã gửi', failed: 'Lỗi' } as const
  const tone = { pending: 'gray', sending: 'amber', sent: 'green', failed: 'red' } as const
  const pending = campaign.total - campaign.sent - campaign.failed

  const columns: Column<CampaignTarget>[] = [
    {
      key: 'name',
      title: friend ? 'Số điện thoại' : 'Người nhận',
      width: '22%',
      render: (t) =>
        friend
          ? t.threadId + (t.name !== t.threadId ? ' · ' + t.name : '')
          : (t.threadType === 1 ? '[Nhóm] ' : '') + t.name
    },
    { key: 'status', title: 'Trạng thái', width: '100px', render: (t) => <Badge tone={tone[t.status]}>{label[t.status]}</Badge> },
    {
      key: 'text',
      title: 'Nội dung đã gửi',
      render: (t) =>
        t.status === 'sent' ? (
          <SentText
            text={t.sentText}
            fallback={renderTemplate(campaign.template, t.name !== t.threadId ? t.name : '')}
          />
        ) : (
          <span className="text-red-600">{t.error}</span>
        )
    },
    { key: 'time', title: 'Thời gian', width: '150px', render: (t) => (t.sentAt ? fmtTime(t.sentAt) : '') }
  ]

  return (
    <Modal title={campaign.name} onClose={onClose} width="max-w-5xl">
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h3 className="mb-1 font-medium">{friend ? 'Lời nhắn kèm lời mời' : 'Nội dung tin nhắn'}</h3>
          <div className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
            {campaign.template || <span className="italic text-slate-400">(Không có nội dung chữ)</span>}
          </div>
          <p className="mt-1 text-sub text-slate-500">
            Đây là mẫu gốc, các biến như {'{tên}'} được thay riêng cho từng người. Nội dung thật đã gửi nằm trong bảng bên dưới.
          </p>
          {campaign.attachments.length > 0 && (
            <div className="mt-3">
              <h3 className="mb-1 font-medium">File đính kèm ({campaign.attachments.length})</h3>
              <AttachmentThumbs files={campaign.attachments} />
            </div>
          )}
        </div>

        <div className="content-start rounded-md border border-slate-200 px-3 py-1 text-sub">
          <InfoRow label="Trạng thái">
            <Badge tone={STATUS_TONE[campaign.status]}>{STATUS_TEXT[campaign.status]}</Badge>
          </InfoRow>
          <InfoRow label="Loại">{friend ? 'Kết bạn hàng loạt' : 'Gửi tin nhắn'}</InfoRow>
          <InfoRow label="Tạo lúc">{fmtTime(campaign.createdAt)}</InfoRow>
          {campaign.scheduledAt && <InfoRow label="Hẹn giờ">{fmtTime(campaign.scheduledAt)}</InfoRow>}
          <InfoRow label="Hạn mức mỗi ngày">{campaign.dailyLimit}</InfoRow>
          <InfoRow label="Thành công">{campaign.sent}</InfoRow>
          <InfoRow label="Lỗi">{campaign.failed}</InfoRow>
          <InfoRow label="Chờ gửi">{pending}</InfoRow>
          {campaign.note && <div className="py-1.5 text-amber-600">{campaign.note}</div>}
        </div>
      </div>

      <h3 className="mb-1 font-medium">Người nhận ({targets.length})</h3>
      <div className="flex h-[42vh] flex-col rounded-md border border-slate-200">
        <DataTable columns={columns} rows={targets} rowKey={(t) => String(t.id)} />
      </div>
    </Modal>
  )
}

/** Hỏi lại trước khi bắt đầu một chiến dịch mới: số người, thời gian ước tính, hạn mức hôm nay */
function ConfirmStartModal({
  campaign,
  onCancel,
  onConfirm
}: {
  campaign: Campaign
  onCancel: () => void
  onConfirm: () => void
}): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [sentToday, setSentToday] = useState(0)

  useEffect(() => {
    void window.api.getSettings().then(setSettings)
    void window.api.todayStats(campaign.accountId).then((t) => setSentToday(campaign.kind === 'friend' ? t.friend : t.message))
  }, [campaign.accountId, campaign.kind])

  const pending = campaign.total - campaign.sent - campaign.failed
  const friend = campaign.kind === 'friend'
  const est = settings
    ? estimateRun(pending, settings[friend ? 'friend' : 'message'], campaign.dailyLimit, sentToday)
    : null

  return (
    <Modal title="Xác nhận bắt đầu chiến dịch" onClose={onCancel} width="max-w-lg">
      <div className="flex flex-col gap-3">
        <p>
          Chiến dịch <b>{campaign.name}</b> sẽ {friend ? 'gửi lời mời kết bạn' : 'gửi tin nhắn'} cho <b>{pending} người</b>.
        </p>
        {est && (
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Thời gian gửi ước tính: khoảng <b>{formatDuration(est.seconds)}</b>
              {est.days > 1 && (
                <>
                  , trải qua <b>{est.days} ngày</b> vì hạn mức {campaign.dailyLimit} {friend ? 'lời mời' : 'tin'} mỗi ngày
                </>
              )}
              .
            </li>
            <li>
              Hôm nay gửi tối đa {Math.max(0, campaign.dailyLimit - sentToday)} (đã gửi {sentToday} / hạn mức {campaign.dailyLimit}).
            </li>
          </ul>
        )}
        <PacingNote kind={friend ? 'friend' : 'message'} />
        <p className="text-sub text-slate-500">
          Ứng dụng cần mở và máy không tắt trong suốt thời gian chạy. Trong lúc chạy, tài khoản này không thực hiện được việc gửi nào khác.
          Bạn có thể tạm dừng bất kỳ lúc nào.
        </p>
        <div className="flex justify-end gap-2">
          <Button onClick={onCancel}>Hủy</Button>
          <Button variant="primary" icon="play" onClick={onConfirm}>
            Bắt đầu gửi
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function CampaignsPage({
  account,
  kind,
  prefill,
  onPrefillUsed
}: {
  account: Account
  kind: CampaignKind
  prefill: TargetInput[] | null
  onPrefillUsed: () => void
}): React.JSX.Element {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [creating, setCreating] = useState(false)
  const [initialTargets, setInitialTargets] = useState<TargetInput[]>([])
  const [viewing, setViewing] = useState<Campaign | null>(null)
  const [confirming, setConfirming] = useState<Campaign | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | ''>('')
  const toast = useToast()
  const confirm = useConfirm()

  const refresh = useCallback(() => void window.api.listCampaigns(account.userId).then(setCampaigns), [account.userId])

  useEffect(() => {
    refresh()
    return window.api.onCampaignChanged(refresh)
  }, [refresh])

  // Mở sẵn form với người nhận được chọn từ trang Bạn bè / Nhóm / Nhãn
  useEffect(() => {
    if (prefill && kind === 'message') {
      setInitialTargets(prefill)
      setCreating(true)
      onPrefillUsed()
    }
  }, [prefill, kind, onPrefillUsed])

  const act = async (fn: () => Promise<unknown>, okMessage?: string): Promise<void> => {
    try {
      await fn()
      refresh()
      if (okMessage) toast.success(okMessage)
    } catch (err) {
      toast.error(errMsg(err))
    }
  }

  /** Lần chạy đầu phải xác nhận, tiếp tục chiến dịch đang tạm dừng thì chạy luôn */
  const requestStart = (c: Campaign): void => {
    if (c.status === 'paused') void start(c)
    else setConfirming(c)
  }

  const start = async (c: Campaign): Promise<void> => {
    try {
      const status = await window.api.startCampaign(c.id)
      refresh()
      if (status === 'queued') toast.info('Tài khoản đang bận việc khác, chiến dịch đã xếp vào hàng chờ và sẽ tự chạy khi đến lượt')
      else toast.success(c.status === 'paused' ? 'Đã tiếp tục chiến dịch' : 'Đã bắt đầu chiến dịch')
    } catch (err) {
      refresh()
      toast.error(errMsg(err))
    }
  }

  const askCancel = async (c: Campaign): Promise<void> => {
    const ok = await confirm({
      title: 'Hủy chiến dịch',
      message: (
        <>
          Hủy chiến dịch <b>{c.name}</b>? Những người chưa nhận sẽ không được gửi nữa và không thể chạy tiếp chiến dịch này.
        </>
      ),
      confirmText: 'Hủy chiến dịch',
      cancelText: 'Giữ lại',
      danger: true
    })
    if (ok) await act(() => window.api.cancelCampaign(c.id), 'Đã hủy chiến dịch')
  }

  const askDelete = async (c: Campaign): Promise<void> => {
    const ok = await confirm({
      title: 'Xóa chiến dịch',
      message: (
        <>
          Xóa chiến dịch <b>{c.name}</b> cùng toàn bộ nhật ký gửi? Hành động này không thể hoàn tác.
        </>
      ),
      confirmText: 'Xóa',
      danger: true
    })
    if (ok) await act(() => window.api.deleteCampaign(c.id), 'Đã xóa chiến dịch')
  }

  const exportReport = async (id: number): Promise<void> => {
    try {
      const path = await window.api.exportCsv({ type: 'campaign', campaignId: id })
      if (path) toast.success('Đã lưu file: ' + path)
    } catch (err) {
      toast.error(errMsg(err))
    }
  }

  const q = query.trim().toLowerCase()
  const rows = campaigns.filter(
    (c) => c.kind === kind && c.name.toLowerCase().includes(q) && (!statusFilter || c.status === statusFilter)
  )

  const columns: Column<Campaign>[] = [
    {
      key: 'name',
      title: 'Tên chiến dịch',
      width: '26%',
      render: (c) => (
        <div>
          <div className="font-medium">{c.name}</div>
          {c.note && <div className="text-sub text-amber-600">{c.note}</div>}
        </div>
      )
    },
    { key: 'status', title: 'Trạng thái', width: '120px', render: (c) => <Badge tone={STATUS_TONE[c.status]}>{STATUS_TEXT[c.status]}</Badge> },
    {
      key: 'progress',
      title: 'Tiến độ',
      width: '24%',
      render: (c) => {
        const done = c.sent + c.failed
        return (
          <div>
            <ProgressBar percent={c.total ? Math.round((done / c.total) * 100) : 0} />
            <div className="mt-1 text-sub text-slate-500">
              {c.sent} {kind === 'friend' ? 'đã mời' : 'đã gửi'} · {c.failed} lỗi · {c.total - done} chờ · tổng {c.total}
            </div>
          </div>
        )
      }
    },
    {
      key: 'schedule',
      title: 'Hẹn giờ',
      width: '150px',
      render: (c) => (c.scheduledAt ? fmtTime(c.scheduledAt) : '')
    },
    { key: 'created', title: 'Tạo lúc', width: '150px', render: (c) => fmtTime(c.createdAt) },
    {
      key: 'actions',
      title: 'Thao tác',
      width: '230px',
      render: (c) => {
        const canStart = ['draft', 'scheduled', 'paused'].includes(c.status)
        return (
          <div className="flex gap-0.5" onClick={(e) => e.stopPropagation()}>
            {canStart && (
              <IconButton
                icon="play"
                tone="success"
                title={c.status === 'paused' ? 'Tiếp tục' : 'Bắt đầu'}
                onClick={() => requestStart(c)}
              />
            )}
            {(c.status === 'running' || c.status === 'queued') && (
              <IconButton
                icon="pause"
                title={c.status === 'queued' ? 'Rút khỏi hàng chờ' : 'Tạm dừng'}
                onClick={() => void act(() => window.api.pauseCampaign(c.id), 'Đã tạm dừng chiến dịch')}
              />
            )}
            {c.failed > 0 && c.status !== 'running' && (
              <IconButton icon="retry" title="Thử lại các mục lỗi" onClick={() => void act(() => window.api.retryCampaign(c.id), 'Đã đặt lại các mục lỗi để gửi lại')} />
            )}
            {!['done', 'cancelled'].includes(c.status) && (
              <IconButton
                icon="x"
                title="Hủy chiến dịch"
                onClick={() => void askCancel(c)}
              />
            )}
            <IconButton icon="list" title="Chi tiết" onClick={() => setViewing(c)} />
            <IconButton
              icon="download"
              title="Xuất CSV"
              onClick={() => void exportReport(c.id)}
            />
            {c.status !== 'running' && (
              <IconButton
                icon="trash"
                tone="danger"
                title="Xóa"
                onClick={() => void askDelete(c)}
              />
            )}
          </div>
        )
      }
    }
  ]

  return (
    <>
      <PageHeader
        title={kind === 'friend' ? 'Kết bạn hàng loạt' : 'Chiến dịch gửi tin nhắn'}
        actions={
          <Button
            variant="primary"
            icon="plus"
            disabled={!account.online}
            title={account.online ? undefined : 'Tài khoản chưa kết nối Zalo'}
            onClick={() => {
              setInitialTargets([])
              setCreating(true)
            }}
          >
            Thêm
          </Button>
        }
      />

      <Card className="flex-1">
        <Toolbar>
          <SearchInput value={query} onChange={setQuery} placeholder="Tìm theo tên chiến dịch" />
          <Select
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as CampaignStatus | '')}
            options={[
              { value: '', label: 'Trạng thái: Tất cả' },
              ...(Object.keys(STATUS_TEXT) as CampaignStatus[]).map((s) => ({ value: s, label: STATUS_TEXT[s] }))
            ]}
            className="w-52"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(c) => String(c.id)}
          onRowClick={(c) => setViewing(c)}
          empty="Chưa có chiến dịch nào."
        />
      </Card>

      {creating && kind === 'message' && (
        <CampaignForm
          accountId={account.userId}
          initialTargets={initialTargets}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false)
            refresh()
            toast.success('Tạo chiến dịch thành công')
          }}
        />
      )}
      {creating && kind === 'friend' && (
        <FriendRequestForm
          accountId={account.userId}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false)
            refresh()
            toast.success('Tạo chiến dịch thành công')
          }}
        />
      )}
      {viewing && (
        <CampaignDetail campaign={campaigns.find((c) => c.id === viewing.id) ?? viewing} onClose={() => setViewing(null)} />
      )}
      {confirming && (
        <ConfirmStartModal
          campaign={confirming}
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            const c = confirming
            setConfirming(null)
            void start(c)
          }}
        />
      )}
    </>
  )
}
