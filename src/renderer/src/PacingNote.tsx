import { useEffect, useState } from 'react'
import type { Settings } from '../../shared/settings'

/** Dòng nhắc nhịp gửi hiện tại (lấy từ Cấu hình) trong form tạo chiến dịch */
export default function PacingNote({ kind }: { kind: 'message' | 'friend' }): React.JSX.Element | null {
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    void window.api.getSettings().then(setSettings)
  }, [])

  if (!settings) return null
  const p = settings[kind]
  const unit = kind === 'friend' ? 'lời mời' : 'tin'
  return (
    <p className="text-sub text-slate-500">
      Nhịp gửi theo mục Cấu hình: cách nhau {p.delayMin}–{p.delayMax} giây
      {p.pauseSeconds > 0 ? ', nghỉ thêm ' + p.pauseSeconds + ' giây sau mỗi ' + p.pauseEvery + ' ' + unit : ''}.
    </p>
  )
}
