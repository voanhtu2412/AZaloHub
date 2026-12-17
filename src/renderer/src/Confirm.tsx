import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Button, Icon, Modal } from './ui'

export type ConfirmOptions = {
  title: string
  message: ReactNode
  confirmText?: string
  cancelText?: string
  /** Hành động không hoàn tác được (xóa, gỡ...): nút xác nhận màu đỏ */
  danger?: boolean
}

type Ask = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<Ask | null>(null)

/** Hộp xác nhận cùng kiểu giao diện với app, thay cho confirm() của trình duyệt */
export function ConfirmProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [pending, setPending] = useState<{ options: ConfirmOptions; resolve: (ok: boolean) => void } | null>(null)

  const ask = useCallback<Ask>(
    (options) => new Promise<boolean>((resolve) => setPending({ options, resolve })),
    []
  )

  const close = (ok: boolean): void => {
    pending?.resolve(ok)
    setPending(null)
  }

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {pending && (
        <Modal title={pending.options.title} onClose={() => close(false)} width="max-w-md">
          <div className="flex gap-3">
            <div
              className={
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full ' +
                (pending.options.danger ? 'bg-red-100 text-red-600' : 'bg-orange-100 text-orange-600')
              }
            >
              <Icon name="alert" size={20} />
            </div>
            <div className="min-w-0 flex-1 pt-1.5 text-main text-slate-700">{pending.options.message}</div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => close(false)}>{pending.options.cancelText ?? 'Hủy bỏ'}</Button>
            <Button
              variant={pending.options.danger ? 'dangerSolid' : 'primary'}
              autoFocus
              onClick={() => close(true)}
            >
              {pending.options.confirmText ?? 'Xác nhận'}
            </Button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): Ask {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm phải nằm trong ConfirmProvider')
  return ctx
}
