import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from './ui'

type Kind = 'success' | 'error' | 'info'
type Item = { id: number; kind: Kind; message: string }

type Toaster = {
  success: (message: string) => void
  error: (message: string) => void
  info: (message: string) => void
}

const STYLE: Record<Kind, { bg: string; icon: IconName; ms: number }> = {
  success: { bg: 'bg-green-500', icon: 'checkCircle', ms: 4000 },
  error: { bg: 'bg-red-500', icon: 'alert', ms: 7000 },
  info: { bg: 'bg-slate-700', icon: 'alert', ms: 5000 }
}

const ToastContext = createContext<Toaster | null>(null)

/** Thông báo nhỏ góc phải phía trên sau mỗi thao tác, tự tắt sau vài giây */
export function ToastProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [items, setItems] = useState<Item[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setItems((cur) => cur.filter((t) => t.id !== id)), [])

  const push = useCallback(
    (kind: Kind, message: string) => {
      const id = nextId.current++
      setItems((cur) => [...cur.slice(-3), { id, kind, message }])
      setTimeout(() => dismiss(id), STYLE[kind].ms)
    },
    [dismiss]
  )

  const toaster = useMemo<Toaster>(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      info: (m) => push('info', m)
    }),
    [push]
  )

  return (
    <ToastContext.Provider value={toaster}>
      {children}
      <div className="pointer-events-none fixed right-4 top-14 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={
              'toast-in pointer-events-auto flex items-start gap-3 rounded-md px-4 py-3 text-main text-white shadow-lg ' +
              STYLE[t.kind].bg
            }
          >
            <Icon name={STYLE[t.kind].icon} size={20} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1 break-words">{t.message}</div>
            <button onClick={() => dismiss(t.id)} aria-label="Đóng" className="mt-0.5 shrink-0 opacity-90 hover:opacity-100">
              <Icon name="x" size={18} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): Toaster {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast phải nằm trong ToastProvider')
  return ctx
}
