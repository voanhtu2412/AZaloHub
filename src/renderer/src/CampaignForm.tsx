import { errMsg } from './errors'
import { useEffect, useMemo, useState } from 'react'
import { findUnknownVariables, honorificFor, renderTemplate, SUPPORTED_VARIABLES } from '../../shared/template'
import type { TargetInput, ZaloData } from '../../shared/types'
import { resolveThreads } from './targets'
import AttachmentPicker from './AttachmentPicker'
import PacingNote from './PacingNote'
import { useToast } from './Toast'
import { Button, Field, Modal, Select, inputClass } from './ui'

const fileName = (p: string): string => p.split(/[\\/]/).pop() ?? p

function toggle<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

export default function CampaignForm({
  accountId,
  initialTargets = [],
  onClose,
  onCreated
}: {
  accountId: string
  initialTargets?: TargetInput[]
  onClose: () => void
  onCreated: () => void
}): React.JSX.Element {
  const [data, setData] = useState<ZaloData>({ friends: [], groups: [], labels: [], contacts: [] })
  const [name, setName] = useState('')
  const [template, setTemplate] = useState('Chào {tên}, ')
  const [attachments, setAttachments] = useState<string[]>([])
  const [labels, setLabels] = useState<Set<number>>(new Set())
  const [groups, setGroups] = useState<Set<string>>(
    new Set(initialTargets.filter((t) => t.threadType === 1).map((t) => t.threadId))
  )
  const [friends, setFriends] = useState<Set<string>>(
    new Set(initialTargets.filter((t) => t.threadType === 0).map((t) => t.threadId))
  )
  const [pickTab, setPickTab] = useState<'labels' | 'groups' | 'friends'>(
    initialTargets.length > 0 ? (initialTargets[0].threadType === 1 ? 'groups' : 'friends') : 'labels'
  )
  const [query, setQuery] = useState('')
  const [dailyLimit, setDailyLimit] = useState(50)
  const [scheduledAt, setScheduledAt] = useState('')
  const [error, setError] = useState('')
  const [personalize, setPersonalize] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testRecipient, setTestRecipient] = useState<string>(() => {
    try {
      return localStorage.getItem('azalohub.testRecipient.' + accountId) ?? 'self'
    } catch {
      return 'self'
    }
  })
  const toast = useToast()

  useEffect(() => {
    void window.api.loadData(accountId).then(setData)
  }, [accountId])

  // Gộp mọi nguồn chọn thành một danh sách người nhận duy nhất
  const { targets, unresolved } = useMemo(() => {
    const ids: string[] = [...groups, ...friends]
    for (const l of data.labels) if (labels.has(l.id)) ids.push(...l.threadIds)
    return resolveThreads(data, ids)
  }, [data, labels, groups, friends])

  useEffect(() => {
    void window.api.getSettings().then((s) => setPersonalize(s.message.genderPersonalization))
  }, [])

  // Xem trước tin đã thay biến cho vài người đầu danh sách, để thấy đúng thứ người nhận sẽ đọc
  const previews = useMemo(() => {
    const gender = new Map([...data.contacts, ...data.friends].map((f) => [f.userId, f.gender]))
    return targets.slice(0, 3).map((t) => ({
      key: t.threadType + ':' + t.threadId,
      name: t.name,
      text: renderTemplate(template, t.name, honorificFor(gender.get(t.threadId), t.threadType === 1, personalize))
    }))
  }, [targets, data, template, personalize])

  const unknownVars = findUnknownVariables(template)

  // Người bạn đã chọn từng được lưu nhưng không còn trong danh sách thì quay về "Chính tôi"
  const recipientFriend = data.friends.find((f) => f.userId === testRecipient)
  const recipientId = recipientFriend ? testRecipient : 'self'

  const sendTest = async (): Promise<void> => {
    if (unknownVars.length > 0) return setError('Nội dung có biến không hợp lệ: ' + unknownVars.join(', '))
    if (!template.trim() && attachments.length === 0) return setError('Hãy nhập nội dung hoặc đính kèm file')
    setError('')
    setTesting(true)
    try {
      const to = recipientFriend ? { userId: recipientFriend.userId, name: recipientFriend.displayName } : null
      await window.api.sendTest(accountId, template, attachments, to)
      toast.success(to ? 'Đã gửi tin thử cho ' + to.name : 'Đã gửi tin thử cho chính bạn. Hãy mở Zalo để kiểm tra')
    } catch (err) {
      setError(
        errMsg(err) +
          (recipientFriend ? '' : '. Nếu Zalo không cho gửi tin cho chính mình, hãy chọn một người bạn ở ô "Gửi thử cho"')
      )
    } finally {
      setTesting(false)
    }
  }

  const q = query.trim().toLowerCase()
  const shownGroups = data.groups.filter((g) => g.name.toLowerCase().includes(q))
  const shownFriends = data.friends.filter((f) => f.displayName.toLowerCase().includes(q))

  const submit = async (): Promise<void> => {
    if (!name.trim()) return setError('Hãy nhập tên chiến dịch')
    if (!template.trim() && attachments.length === 0) return setError('Hãy nhập nội dung hoặc đính kèm file')
    if (unknownVars.length > 0) {
      return setError('Nội dung có biến không hợp lệ: ' + unknownVars.join(', ') + '. Biến hỗ trợ: ' + SUPPORTED_VARIABLES)
    }
    if (targets.length === 0) return setError('Hãy chọn ít nhất một người nhận')
    if (dailyLimit < 1) return setError('Giới hạn mỗi ngày phải lớn hơn 0')
    const when = scheduledAt ? new Date(scheduledAt).getTime() : null
    if (when !== null && when <= Date.now()) return setError('Thời điểm hẹn giờ phải ở tương lai')
    try {
      await window.api.createCampaign(accountId, {
        kind: 'message',
        name: name.trim(),
        template,
        attachments,
        targets,
        scheduledAt: when,
        dailyLimit
      })
      onCreated()
    } catch (err) {
      setError(errMsg(err))
    }
  }

  const row = 'flex items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-main'

  return (
    <Modal title="Tạo chiến dịch gửi tin" onClose={onClose} width="max-w-3xl">
      <div className="flex flex-col gap-3">
        <Field label="Tên chiến dịch">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>

        <Field label="Nội dung" hint="(biến: {tên}, {anh/chị})">
          <textarea
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            rows={4}
            className={inputClass + ' h-auto py-2'}
          />
        </Field>

        <Field label="Ảnh/file đính kèm" hint="(tùy chọn)" group>
          <AttachmentPicker files={attachments} onChange={setAttachments} />
        </Field>

        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="text-main font-medium">Người nhận ({targets.length})</span>
            {(
              [
                ['labels', 'Theo nhãn'],
                ['groups', 'Nhóm'],
                ['friends', 'Bạn bè']
              ] as const
            ).map(([k, t]) => (
              <button
                key={k}
                onClick={() => setPickTab(k)}
                className={
                  'rounded-md px-3 py-1 text-main ' +
                  (pickTab === k ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-700')
                }
              >
                {t}
              </button>
            ))}
            {pickTab !== 'labels' && (
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm kiếm"
                className={inputClass + ' ml-auto w-48'}
              />
            )}
          </div>
          <div className="h-48 overflow-auto rounded-md border border-slate-200">
            {pickTab === 'labels' &&
              data.labels.map((l) => (
                <label key={l.id} className={row}>
                  <input type="checkbox" checked={labels.has(l.id)} onChange={() => setLabels(toggle(labels, l.id))} />
                  <span className="h-3 w-3 rounded-full" style={{ background: l.color }} />
                  {l.text}
                  <span className="text-sub text-slate-400">{l.threadIds.length} hội thoại</span>
                </label>
              ))}
            {pickTab === 'groups' &&
              shownGroups.map((g) => (
                <label key={g.groupId} className={row}>
                  <input type="checkbox" checked={groups.has(g.groupId)} onChange={() => setGroups(toggle(groups, g.groupId))} />
                  {g.name}
                </label>
              ))}
            {pickTab === 'friends' &&
              shownFriends.map((f) => (
                <label key={f.userId} className={row}>
                  <input type="checkbox" checked={friends.has(f.userId)} onChange={() => setFriends(toggle(friends, f.userId))} />
                  {f.displayName}
                </label>
              ))}
          </div>
          {unresolved > 0 && (
            <p className="mt-1 text-sub text-amber-600">
              {unresolved} hội thoại trong nhãn không khớp bạn bè/nhóm đã đồng bộ nên bị bỏ qua. Hãy đồng bộ lại dữ liệu.
            </p>
          )}
        </div>

        {unknownVars.length > 0 && (
          <p className="text-sub text-red-600">
            Nội dung có biến không hợp lệ: {unknownVars.join(', ')}. Biến hỗ trợ: {SUPPORTED_VARIABLES}. Nếu để nguyên, người nhận sẽ thấy
            đúng chuỗi này trong tin.
          </p>
        )}

        {targets.length > 0 && (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="font-medium">Xem trước</span>
              <span className="text-sub text-slate-500">
                ({previews.length}/{targets.length} người đầu danh sách)
              </span>
              <div className="ml-auto flex items-center gap-2">
                <span className="text-sub text-slate-500">Gửi thử cho</span>
                <Select
                  value={recipientId}
                  onChange={(v) => {
                    setTestRecipient(v)
                    try {
                      localStorage.setItem('azalohub.testRecipient.' + accountId, v)
                    } catch {
                      /* không lưu được lựa chọn thì thôi */
                    }
                  }}
                  options={[
                    { value: 'self', label: 'Chính tôi' },
                    ...data.friends.map((f) => ({ value: f.userId, label: f.displayName }))
                  ]}
                  className="w-52"
                />
                <Button icon="send" disabled={testing} onClick={() => void sendTest()}>
                  {testing ? 'Đang gửi...' : 'Gửi thử'}
                </Button>
              </div>
            </div>
            <div className="grid gap-2">
              {previews.map((p) => (
                <div key={p.key}>
                  <div className="text-sub text-slate-500">Gửi tới {p.name}</div>
                  <div className="whitespace-pre-wrap rounded border border-slate-200 bg-white px-3 py-2">{p.text}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Giới hạn mỗi ngày">
            <input type="number" min={1} value={dailyLimit} onChange={(e) => setDailyLimit(+e.target.value)} className={inputClass} />
          </Field>
          <Field label="Hẹn giờ (tùy chọn)">
            <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <p className="text-sub text-slate-500">
          Giới hạn mỗi ngày tính chung cho cả tài khoản (mọi chiến dịch gửi tin). Tài khoản mới nên để thấp, ví dụ dưới 50 tin/ngày.
        </p>

        <PacingNote kind="message" />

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
