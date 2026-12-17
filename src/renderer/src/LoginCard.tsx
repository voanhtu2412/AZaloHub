import { useEffect, useState } from 'react'
import type { AccountInfo, LoginEvent } from '../../shared/types'
import { Button } from './ui'

/** Khung quét QR đăng nhập Zalo. onCancel chỉ có khi đang thêm tài khoản (không phải lần đầu) */
export default function LoginCard({
  onSuccess,
  onCancel
}: {
  onSuccess: (a: AccountInfo) => void
  onCancel?: () => void
}): React.JSX.Element {
  const [qr, setQr] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [failed, setFailed] = useState(false)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    return window.api.onLoginEvent((e: LoginEvent) => {
      if (e.type === 'qr') {
        setQr(e.image)
        setStatus('Mở Zalo trên điện thoại và quét mã QR')
      } else if (e.type === 'scanned') {
        setQr(null)
        setStatus('Đã quét bởi ' + e.displayName + '. Hãy xác nhận trên điện thoại')
      } else if (e.type === 'expired') setStatus('Mã hết hạn, đang tạo mã mới...')
      else if (e.type === 'declined') {
        setStatus('Đã từ chối đăng nhập')
        setFailed(true)
        setRunning(false)
      } else if (e.type === 'error') {
        setStatus('Lỗi: ' + e.message)
        setFailed(true)
        setRunning(false)
      } else if (e.type === 'success') onSuccess(e.account)
    })
  }, [onSuccess])

  const start = (): void => {
    setRunning(true)
    setFailed(false)
    setQr(null)
    setStatus('Đang tạo mã QR...')
    void window.api.loginQR()
  }

  const cancel = (): void => {
    void window.api.cancelLogin()
    setRunning(false)
    onCancel?.()
  }

  return (
    <div className="text-center">
      <p className="mb-4 text-sub text-slate-500">Đăng nhập bằng cách quét mã QR trong ứng dụng Zalo trên điện thoại.</p>
      {qr && <img src={qr} className="mx-auto mb-4 h-56 w-56" />}
      {status && <p className={'mb-4 text-main ' + (failed ? 'text-red-600' : '')}>{status}</p>}
      <div className="flex justify-center gap-2">
        {!running && (
          <Button variant="primary" onClick={start}>
            Đăng nhập bằng QR
          </Button>
        )}
        {(running || onCancel) && <Button onClick={cancel}>Hủy</Button>}
      </div>
      <p className="mt-5 text-sub text-slate-400">
        Thư viện không chính thức: dùng quá mức có thể khiến tài khoản bị khóa.
      </p>
    </div>
  )
}
