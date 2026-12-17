import { errMsg } from './errors'
import { useMemo, useState } from 'react'
import { extractPhones } from '../../shared/phones'
import { findUnknownVariables, honorificFor, renderTemplate, SUPPORTED_VARIABLES } from '../../shared/template'
import PacingNote from './PacingNote'
import { Button, Field, Modal, inputClass } from './ui'

export default function FriendRequestForm({
  accountId,
  onClose,
  onCreated
}: {
  accountId: string
  onClose: () => void
  onCreated: () => void
}): React.JSX.Element {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('Xin chào {tên}, mình muốn kết nối với bạn.')
  const [pasted, setPasted] = useState('')
  const [imported, setImported] = useState<string[]>([])
  const [dailyLimit, setDailyLimit] = useState(25)
  const [scheduledAt, setScheduledAt] = useState('')
  const [error, setError] = useState('')
  const unknownVars = findUnknownVariables(message)

  const phones = useMemo(() => [...new Set([...extractPhones(pasted), ...imported])], [pasted, imported])

  const importFile = async (): Promise<void> => {
    const list = await window.api.importPhones()
    if (list.length === 0) return setError('Không tìm thấy số điện thoại hợp lệ trong file')
    setError('')
    setImported(list)
  }

  const submit = async (): Promise<void> => {
    if (!name.trim()) return setError('Hãy nhập tên chiến dịch')
    if (!message.trim()) return setError('Hãy nhập lời nhắn kèm lời mời')
    if (unknownVars.length > 0) {
      return setError('Lời nhắn có biến không hợp lệ: ' + unknownVars.join(', ') + '. Biến hỗ trợ: ' + SUPPORTED_VARIABLES)
    }
    if (phones.length === 0) return setError('Hãy nhập hoặc nhập file ít nhất một số điện thoại')
    if (dailyLimit < 1) return setError('Giới hạn mỗi ngày phải lớn hơn 0')
    const when = scheduledAt ? new Date(scheduledAt).getTime() : null
    if (when !== null && when <= Date.now()) return setError('Thời điểm hẹn giờ phải ở tương lai')
    try {
      await window.api.createCampaign(accountId, {
        kind: 'friend',
        name: name.trim(),
        template: message,
        attachments: [],
        targets: phones.map((p) => ({ threadId: p, threadType: 0 as const, name: p })),
        scheduledAt: when,
        dailyLimit
      })
      onCreated()
    } catch (err) {
      setError(errMsg(err))
    }
  }

  return (
    <Modal title="Kết bạn hàng loạt" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label="Tên chiến dịch">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>

        <Field label="Lời nhắn kèm lời mời" hint="(biến: {tên}, {anh/chị})">
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} className={inputClass + ' h-auto py-2'} />
        </Field>

        <Field label="Danh sách số điện thoại">
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={5}
            placeholder="Dán số điện thoại, mỗi số một dòng hoặc cách nhau bằng dấu phẩy. Chấp nhận 0912345678, +84 912 345 678..."
            className={inputClass + ' h-auto py-2'}
          />
        </Field>
        <div className="flex items-center gap-3 text-sub">
          <Button icon="download" onClick={() => void importFile()}>
            Nhập từ file (CSV, TXT, Excel)
          </Button>
          {imported.length > 0 && (
            <span className="text-slate-500">
              Đã nhập {imported.length} số từ file{' '}
              <button onClick={() => setImported([])} className="underline">
                bỏ
              </button>
            </span>
          )}
          <span className="ml-auto font-medium">{phones.length} số hợp lệ (đã loại trùng)</span>
        </div>

        {unknownVars.length > 0 ? (
          <p className="text-sub text-red-600">
            Lời nhắn có biến không hợp lệ: {unknownVars.join(', ')}. Biến hỗ trợ: {SUPPORTED_VARIABLES}.
          </p>
        ) : (
          message.trim() && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="mb-1 text-sub text-slate-500">Xem trước (ví dụ với người tên "Lan")</div>
              <div className="whitespace-pre-wrap rounded border border-slate-200 bg-white px-3 py-2">
                {renderTemplate(message, 'Lan', honorificFor(1, false, true))}
              </div>
            </div>
          )
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Giới hạn lời mời/ngày">
            <input type="number" min={1} value={dailyLimit} onChange={(e) => setDailyLimit(+e.target.value)} className={inputClass} />
          </Field>
          <Field label="Hẹn giờ (tùy chọn)">
            <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <p className="text-sub text-slate-500">
          Zalo siết kết bạn hàng loạt rất mạnh. Nên giữ khoảng 20–30 lời mời mỗi ngày. Giới hạn này tính riêng với giới hạn gửi tin.
        </p>

        <PacingNote kind="friend" />

        {error && <p className="text-sub text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Hủy</Button>
          <Button variant="primary" onClick={() => void submit()}>
            Tạo chiến dịch
          </Button>
        </div>
      </div>
    </Modal>
  )
}
