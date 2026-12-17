import { errMsg } from './errors'
import { useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_SETTINGS, type Pacing, type Settings } from '../../shared/settings'
import { useToast } from './Toast'
import { Button, Card, PageHeader, inputClass } from './ui'

function Section({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  return (
    <section className="mb-4">
      <h2 className="mb-1.5 text-main font-semibold">{title}</h2>
      <Card>{children}</Card>
    </section>
  )
}

function Row({ children, hint }: { children: ReactNode; hint?: string }): React.JSX.Element {
  return (
    <div className="border-b border-slate-100 px-4 py-3 last:border-0">
      <div className="flex flex-wrap items-center gap-2 text-main">{children}</div>
      {hint && <p className="mt-1 text-sub text-slate-500">{hint}</p>}
    </div>
  )
}

function Num({ value, onChange }: { value: number; onChange: (n: number) => void }): React.JSX.Element {
  return (
    <input
      type="number"
      min={0}
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      className={inputClass + ' w-20 bg-slate-50 text-center'}
    />
  )
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={'relative h-6 w-11 shrink-0 rounded-full transition ' + (checked ? 'bg-orange-500' : 'bg-slate-300')}
    >
      <span
        className={
          'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ' + (checked ? 'left-[22px]' : 'left-0.5')
        }
      />
    </button>
  )
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange
}: {
  label: string
  hint: string
  checked: boolean
  onChange: (v: boolean) => void
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-4 border-b border-slate-100 px-4 py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="text-main">{label}</div>
        <p className="text-sub text-slate-500">{hint}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  )
}

/** Hai dòng nhịp gửi dùng chung: khoảng cách giữa hai lần và tạm dừng sau mỗi N lần */
function PacingRows({
  value,
  onChange,
  action,
  unit,
  pauseLabel
}: {
  value: Pacing
  onChange: (patch: Partial<Pacing>) => void
  action: string
  unit: string
  pauseLabel: string
}): React.JSX.Element {
  return (
    <>
      <Row>
        Khoảng cách giữa 2 lần {action} từ
        <Num value={value.delayMin} onChange={(n) => onChange({ delayMin: n })} />
        đến
        <Num value={value.delayMax} onChange={(n) => onChange({ delayMax: n })} />
        giây
      </Row>
      <Row>
        Tạm dừng
        <Num value={value.pauseSeconds} onChange={(n) => onChange({ pauseSeconds: n })} />
        giây {pauseLabel}
        <Num value={value.pauseEvery} onChange={(n) => onChange({ pauseEvery: n })} />
        {unit}
      </Row>
    </>
  )
}

export default function SettingsPage(): React.JSX.Element {
  const toast = useToast()
  const [saved, setSaved] = useState<Settings | null>(null)
  const [draft, setDraft] = useState<Settings | null>(null)

  useEffect(() => {
    void window.api.getSettings().then((s) => {
      setSaved(s)
      setDraft(s)
    })
  }, [])

  if (!draft || !saved) return <div className="p-6 text-slate-500">Đang tải...</div>

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const patch = <K extends keyof Settings>(key: K, p: Partial<Settings[K]>): void =>
    setDraft({ ...draft, [key]: { ...draft[key], ...p } })

  const save = async (): Promise<void> => {
    const sections: [string, Pacing][] = [
      ['Nhắn tin', draft.message],
      ['Kết bạn', draft.friend],
      ['Nhóm', draft.group]
    ]
    if (draft.safety.cooldownHours < 1) {
      toast.error('An toàn tài khoản: thời gian nghỉ phải từ 1 giờ')
      return
    }
    for (const [name, p] of sections) {
      if (p.delayMin < 1 || p.delayMax < p.delayMin) {
        toast.error(name + ': khoảng cách phải từ 1 giây và "đến" không được nhỏ hơn "từ"')
        return
      }
      if (p.pauseEvery < 1) {
        toast.error(name + ': số lần trước khi tạm dừng phải lớn hơn 0')
        return
      }
    }
    try {
      const result = await window.api.saveSettings(draft)
      setSaved(result)
      setDraft(result)
      toast.success('Đã lưu cấu hình')
    } catch (err) {
      toast.error(errMsg(err))
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto pr-1">
      <PageHeader
        title="Cấu hình"
        actions={
          <>
            <Button onClick={() => setDraft(DEFAULT_SETTINGS)}>Khôi phục mặc định</Button>
            <Button variant="primary" disabled={!dirty} onClick={() => void save()}>
              Lưu cấu hình
            </Button>
          </>
        }
      />
      <p className="mb-3 text-sub text-slate-500">
        Áp dụng cho mọi chiến dịch, kể cả chiến dịch đang chạy sau khi lưu. Khoảng cách càng ngắn thì càng dễ bị Zalo hạn chế
        hoặc khóa tài khoản.
      </p>

      <Section title="Ứng dụng">
        <ToggleRow
          label="Thu nhỏ xuống khay hệ thống khi đóng cửa sổ"
          hint="Bấm nút X không thoát app, chiến dịch vẫn chạy ngầm và giờ hẹn vẫn được kiểm tra. Thoát hẳn bằng chuột phải vào biểu tượng ở khay hệ thống rồi chọn Thoát."
          checked={draft.app.closeToTray}
          onChange={(v) => patch('app', { closeToTray: v })}
        />
        <ToggleRow
          label="Giữ máy thức khi có chiến dịch hẹn giờ sắp đến"
          hint="Khi có chiến dịch hẹn giờ trong 24 giờ tới, app ngăn máy vào chế độ ngủ để không lỡ giờ hẹn (màn hình vẫn tắt được). Máy tắt hẳn hoặc app đã thoát thì vẫn không chạy được."
          checked={draft.app.keepAwakeForSchedule}
          onChange={(v) => patch('app', { keepAwakeForSchedule: v })}
        />
      </Section>

      <Section title="Nhắn tin">
        <ToggleRow
          label="Cá nhân hóa giới tính (anh / chị)"
          hint='Dùng biến {anh/chị} trong nội dung tin, app thay bằng "anh" hoặc "chị" theo giới tính người nhận, chưa rõ thì gọi "bạn". Cần đồng bộ dữ liệu để có giới tính.'
          checked={draft.message.genderPersonalization}
          onChange={(v) => patch('message', { genderPersonalization: v })}
        />
        <PacingRows
          value={draft.message}
          onChange={(p) => patch('message', p)}
          action="nhắn tin"
          unit="tin nhắn"
          pauseLabel="khi gửi được"
        />
      </Section>

      <Section title="Kết bạn">
        <PacingRows
          value={draft.friend}
          onChange={(p) => patch('friend', p)}
          action="kết bạn"
          unit="lời mời"
          pauseLabel="khi gửi được"
        />
      </Section>

      <Section title="An toàn tài khoản">
        <Row hint="Khi Zalo báo vượt giới hạn hoặc hạn chế, chiến dịch dừng ngay và tài khoản không chạy việc gửi nào cho đến hết thời gian nghỉ. Bạn có thể bỏ nghỉ thủ công ở trang Tài khoản.">
          Khi Zalo báo giới hạn, cho tài khoản tạm nghỉ
          <Num value={draft.safety.cooldownHours} onChange={(n) => patch('safety', { cooldownHours: n })} />
          giờ
        </Row>
      </Section>

      <Section title="Nhật ký">
        <Row hint="Ghi lại các sự kiện chiến dịch, lỗi và cảnh báo từ Zalo (không ghi tên hay số điện thoại người nhận). Giữ 14 ngày. Gửi file log khi báo lỗi để được hỗ trợ nhanh hơn.">
          <Button onClick={() => void window.api.openLogs()}>Mở thư mục nhật ký</Button>
        </Row>
      </Section>

      <Section title="Nhóm">
        <ToggleRow
          label="Loại trừ trưởng nhóm / phó nhóm"
          hint="Bỏ trưởng nhóm và phó nhóm khỏi kết quả Quét thành viên (xem trước và file Excel)."
          checked={draft.group.excludeAdmins}
          onChange={(v) => patch('group', { excludeAdmins: v })}
        />
        <Row hint="Áp dụng cho Thêm thành viên vào nhóm: số người gửi trong một lượt gọi Zalo.">
          Mỗi lượt thêm vào nhóm gửi đồng thời tối đa
          <Num value={draft.group.maxPerBatch} onChange={(n) => patch('group', { maxPerBatch: n })} />
          người
        </Row>
        <PacingRows
          value={draft.group}
          onChange={(p) => patch('group', p)}
          action="gửi lời mời / thêm vào nhóm"
          unit="người"
          pauseLabel="sau khi xử lý được"
        />
      </Section>
    </div>
  )
}
