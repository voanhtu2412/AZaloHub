import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

/* ---------- Icon ---------- */

const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  users:
    'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  userPlus: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M22 11h-6',
  userCircle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6.2 19a6 6 0 0 1 11.6 0',
  tag: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3',
  refresh: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
  chevronRight: 'M9 18l6-6-6-6',
  chevronLeft: 'M15 18l-6-6 6-6',
  chevronDown: 'M6 9l6 6 6-6',
  first: 'M17 18l-6-6 6-6M7 6v12',
  last: 'M7 18l6-6-6-6M17 6v12',
  plus: 'M12 5v14M5 12h14',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  collapse: 'M3 3h18v18H3zM9 3v18M16 15l-3-3 3-3',
  expand: 'M3 3h18v18H3zM9 3v18M14 9l3 3-3 3',
  play: 'M5 3l14 9-14 9z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  x: 'M18 6L6 18M6 6l12 12',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  check: 'M20 6L9 17l-5-5',
  retry: 'M1 4v6h6M3.5 15a9 9 0 1 0 2.1-9.4L1 10',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  paperclip: 'M21.4 11l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
  checkCircle: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  more: 'M12 5h.01M12 12h.01M12 19h.01',
  alert: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01'
} as const

export type IconName = keyof typeof ICONS

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={ICONS[name]} />
    </svg>
  )
}

/* ---------- Buttons ---------- */

type Variant = 'primary' | 'secondary' | 'danger' | 'dangerSolid' | 'ghost'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-orange-600 text-white hover:bg-orange-700 border border-orange-600',
  secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50',
  danger: 'bg-white text-red-600 border border-red-300 hover:bg-red-50',
  dangerSolid: 'bg-red-600 text-white hover:bg-red-700 border border-red-600',
  ghost: 'text-slate-600 hover:bg-slate-100 border border-transparent'
}

export function Button({
  variant = 'secondary',
  icon,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName }): React.JSX.Element {
  return (
    <button
      {...props}
      className={
        'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 text-main font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ' +
        VARIANT[variant] +
        ' ' +
        className
      }
    >
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  )
}

export function IconButton({
  icon,
  title,
  tone = 'default',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; title: string; tone?: 'default' | 'danger' | 'success' }): React.JSX.Element {
  const color =
    tone === 'danger'
      ? 'text-red-600 hover:bg-red-50'
      : tone === 'success'
        ? 'text-green-600 hover:bg-green-50'
        : 'text-slate-600 hover:bg-slate-100'
  return (
    <button
      {...props}
      title={title}
      aria-label={title}
      className={'inline-flex h-7 w-7 items-center justify-center rounded-md disabled:opacity-40 ' + color}
    >
      <Icon name={icon} size={16} />
    </button>
  )
}

/* ---------- Form controls ---------- */

export const inputClass =
  'h-9 rounded-md border border-slate-300 bg-white px-3 text-main outline-none placeholder:text-slate-400 focus:border-orange-500 focus:ring-1 focus:ring-orange-500'

export function SearchInput({
  value,
  onChange,
  placeholder = 'Tìm kiếm'
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}): React.JSX.Element {
  return (
    <div className="relative w-64">
      <Icon name="search" size={16} className="absolute left-2.5 top-2.5 text-slate-400" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={inputClass + ' w-full pl-8'}
      />
    </div>
  )
}

/**
 * Nhãn + điều khiển. Mặc định dùng <label> để bấm vào nhãn thì focus ô nhập.
 * Với nội dung có nhiều nút (ví dụ vùng đính kèm) phải đặt group, vì bấm vào chỗ trống trong <label>
 * sẽ bị trình duyệt "bấm hộ" nút đầu tiên bên trong
 */
export function Field({
  label,
  hint,
  group = false,
  children
}: {
  label: string
  hint?: string
  group?: boolean
  children: ReactNode
}): React.JSX.Element {
  const Wrapper = group ? 'div' : 'label'
  return (
    <Wrapper className="flex flex-col gap-1 text-main">
      <span className="font-medium">
        {label} {hint && <span className="text-sub font-normal text-slate-400">{hint}</span>}
      </span>
      {children}
    </Wrapper>
  )
}

/* ---------- Menu thả xuống ---------- */

export type MenuItem = { label: string; icon?: IconName; disabled?: boolean; onClick: () => void }

/** Nút ba chấm mở menu. Menu định vị theo cửa sổ nên không bị cắt bởi vùng cuộn của bảng */
export function MenuButton({ items, title = 'Thao tác' }: { items: MenuItem[]; title?: string }): React.JSX.Element {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pos) return
    const close = (): void => setPos(null)
    const onDown = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [pos])

  return (
    <div ref={ref} className="inline-block">
      <IconButton
        icon="more"
        title={title}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setPos(pos ? null : { top: r.bottom + 4, right: window.innerWidth - r.right })
        }}
      />
      {pos && (
        <div
          style={{ position: 'fixed', top: pos.top, right: pos.right }}
          className="z-40 min-w-52 overflow-hidden rounded-md border border-slate-200 bg-white py-1 shadow-lg"
        >
          {items.map((it) => (
            <button
              key={it.label}
              disabled={it.disabled}
              onClick={() => {
                setPos(null)
                it.onClick()
              }}
              className="flex w-full items-center gap-2 whitespace-nowrap px-3 py-2 text-left text-main hover:bg-orange-50 disabled:opacity-40 disabled:hover:bg-white"
            >
              {it.icon && <Icon name={it.icon} size={16} className="text-slate-500" />}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------- Select ---------- */

export function Select({
  value,
  options,
  onChange,
  placement = 'bottom',
  className = ''
}: {
  value: string
  options: { value: string; label: string }[]
  onChange: (v: string) => void
  placement?: 'top' | 'bottom'
  className?: string
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const current = options.find((o) => o.value === value)

  return (
    <div ref={ref} className={'relative ' + className}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={
          inputClass +
          ' flex w-full items-center justify-between gap-2 text-left ' +
          (open ? 'border-orange-500 ring-1 ring-orange-500' : '')
        }
      >
        <span className="truncate">{current?.label ?? ''}</span>
        <Icon name="chevronDown" size={16} className={'shrink-0 text-slate-400 transition ' + (open ? 'rotate-180' : '')} />
      </button>
      {open && (
        <div
          className={
            'absolute left-0 z-40 max-h-64 min-w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg ' +
            (placement === 'top' ? 'bottom-full mb-1' : 'top-full mt-1')
          }
        >
          {options.map((o) => (
            <button
              type="button"
              key={o.value}
              onClick={() => {
                onChange(o.value)
                setOpen(false)
              }}
              className={
                'flex w-full items-center justify-between gap-3 whitespace-nowrap px-3 py-1.5 text-left text-main hover:bg-orange-50 ' +
                (o.value === value ? 'font-medium text-orange-600' : '')
              }
            >
              {o.label}
              {o.value === value && <Icon name="check" size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------- Display ---------- */

export function Avatar({ src, name, size = 32 }: { src?: string; name: string; size?: number }): React.JSX.Element {
  const style = { width: size, height: size }
  return src ? (
    <img src={src} style={style} className="shrink-0 rounded-full object-cover" />
  ) : (
    <div
      style={style}
      className="flex shrink-0 items-center justify-center rounded-full bg-orange-100 text-sub font-semibold text-orange-700"
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  )
}

type Tone = 'gray' | 'orange' | 'green' | 'amber' | 'blue' | 'red' | 'purple'

const TONE: Record<Tone, string> = {
  gray: 'bg-slate-100 text-slate-600',
  orange: 'bg-orange-100 text-orange-700',
  green: 'bg-green-100 text-green-700',
  amber: 'bg-amber-100 text-amber-700',
  blue: 'bg-sky-100 text-sky-700',
  red: 'bg-red-100 text-red-700',
  purple: 'bg-purple-100 text-purple-700'
}

export function Badge({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }): React.JSX.Element {
  return <span className={'inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-sub ' + TONE[tone]}>{children}</span>
}

export function ProgressBar({ percent }: { percent: number }): React.JSX.Element {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded bg-slate-100">
      <div className="h-full bg-orange-500" style={{ width: percent + '%' }} />
    </div>
  )
}

/* ---------- Layout ---------- */

export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }): React.JSX.Element {
  return (
    <div className="mb-3 flex items-center gap-2">
      <h1 className="flex-1 text-main font-semibold">{title}</h1>
      {actions}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }): React.JSX.Element {
  return <div className={'flex min-h-0 flex-col rounded-lg bg-white ' + className}>{children}</div>
}

export function Toolbar({ children, right }: { children: ReactNode; right?: ReactNode }): React.JSX.Element {
  return (
    <div className="flex items-center gap-2 border-b border-slate-100 p-3">
      {children}
      <div className="ml-auto flex items-center gap-2">{right}</div>
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
  width = 'max-w-2xl'
}: {
  title: string
  onClose: () => void
  children: ReactNode
  width?: string
}): React.JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-6">
      <div className={'flex max-h-full w-full flex-col rounded-lg bg-white shadow-xl ' + width}>
        <div className="flex items-center border-b border-slate-100 px-5 py-3">
          <h2 className="flex-1 text-main font-semibold">{title}</h2>
          <IconButton icon="x" title="Đóng" onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-5">{children}</div>
      </div>
    </div>
  )
}

/* ---------- DataTable ---------- */

export type Column<T> = { key: string; title: string; width?: string; render: (row: T) => ReactNode }

const PAGE_SIZES = [10, 25, 50, 100]

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  selected,
  onSelectedChange,
  onRowClick,
  empty = 'Không có dữ liệu'
}: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  selected?: Set<string>
  onSelectedChange?: (s: Set<string>) => void
  /** Bấm vào một dòng (không tính ô chọn và các nút trong dòng) */
  onRowClick?: (row: T) => void
  empty?: string
}): React.JSX.Element {
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(50)
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const cur = Math.min(page, pages - 1)
  const from = rows.length === 0 ? 0 : cur * size + 1
  const to = Math.min((cur + 1) * size, rows.length)
  const slice = rows.slice(cur * size, (cur + 1) * size)

  const selectable = !!selected && !!onSelectedChange
  const allOnPage = selectable && slice.length > 0 && slice.every((r) => selected.has(rowKey(r)))

  const toggleAll = (): void => {
    if (!selectable) return
    const next = new Set(selected)
    for (const r of slice) {
      if (allOnPage) next.delete(rowKey(r))
      else next.add(rowKey(r))
    }
    onSelectedChange(next)
  }

  const toggleOne = (key: string): void => {
    if (!selectable) return
    const next = new Set(selected)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    onSelectedChange(next)
  }

  const nav = (icon: IconName, title: string, disabled: boolean, go: () => void): React.JSX.Element => (
    <IconButton icon={icon} title={title} disabled={disabled} onClick={go} />
  )

  return (
    <>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-slate-200">
              {selectable && (
                <th className="w-10 px-3 py-2">
                  <input type="checkbox" checked={allOnPage} onChange={toggleAll} />
                </th>
              )}
              {columns.map((c) => (
                <th
                  key={c.key}
                  style={{ width: c.width }}
                  className="border-l border-slate-200 px-3 py-2 font-semibold first:border-l-0"
                >
                  {c.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((row) => {
              const key = rowKey(row)
              return (
                <tr
                  key={key}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={'border-b border-slate-100 hover:bg-slate-50 ' + (onRowClick ? 'cursor-pointer' : '')}
                >
                  {selectable && (
                    <td className="px-3 py-1.5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selected.has(key)} onChange={() => toggleOne(key)} />
                    </td>
                  )}
                  {columns.map((c) => (
                    <td key={c.key} className="px-3 py-1.5">
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-8 text-center text-slate-500">{empty}</p>}
      </div>

      <div className="flex items-center gap-3 border-t border-slate-200 px-3 py-2 text-sub">
        <span>
          Tổng số: <b>{rows.length}</b>
          {selectable && selected.size > 0 && <span className="ml-3 text-orange-600">Đã chọn: {selected.size}</span>}
        </span>
        <div className="ml-auto flex items-center gap-3">
          <span>Số dòng/trang</span>
          <Select
            value={String(size)}
            options={PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
            onChange={(v) => {
              setSize(+v)
              setPage(0)
            }}
            placement="top"
            className="w-20"
          />
          <b>
            {from} - {to}
          </b>
          <div className="flex">
            {nav('first', 'Trang đầu', cur === 0, () => setPage(0))}
            {nav('chevronLeft', 'Trang trước', cur === 0, () => setPage(cur - 1))}
            {nav('chevronRight', 'Trang sau', cur >= pages - 1, () => setPage(cur + 1))}
            {nav('last', 'Trang cuối', cur >= pages - 1, () => setPage(pages - 1))}
          </div>
        </div>
      </div>
    </>
  )
}
