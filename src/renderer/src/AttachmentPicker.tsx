import { useEffect, useRef, useState } from 'react'
import type { FilePreview } from '../../shared/types'
import { Icon } from './ui'

const fmtSize = (n: number): string =>
  n < 1024 ? n + ' B' : n < 1024 * 1024 ? (n / 1024).toFixed(0) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB'

/** Vùng chọn ảnh/file đính kèm: bấm để chọn hoặc kéo thả, ảnh được hiện ngay bản xem trước */
export default function AttachmentPicker({
  files,
  onChange
}: {
  files: string[]
  onChange: (files: string[]) => void
}): React.JSX.Element {
  const [previews, setPreviews] = useState<Record<string, FilePreview>>({})
  const [dragging, setDragging] = useState(false)
  const requested = useRef(new Set<string>())

  useEffect(() => {
    for (const path of files) {
      if (requested.current.has(path)) continue
      requested.current.add(path)
      void window.api
        .filePreview(path)
        .then((p) => setPreviews((prev) => ({ ...prev, [path]: p })))
        .catch(() => setPreviews((prev) => ({ ...prev, [path]: { name: path.split(/[\\/]/).pop() ?? path, size: 0, thumb: null } })))
    }
  }, [files])

  const add = (paths: string[]): void => {
    const next = [...new Set([...files, ...paths.filter(Boolean)])]
    if (next.length !== files.length) onChange(next)
  }

  const pick = async (): Promise<void> => add(await window.api.pickFiles())

  const onDrop = (e: React.DragEvent): void => {
    e.preventDefault()
    setDragging(false)
    add(Array.from(e.dataTransfer.files).map((f) => window.api.pathForFile(f)))
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      onClick={files.length === 0 ? () => void pick() : undefined}
      className={
        'rounded-md border-2 border-dashed p-3 transition ' +
        (dragging ? 'border-orange-500 bg-orange-50' : 'border-slate-300 bg-slate-50') +
        (files.length === 0 ? ' cursor-pointer hover:border-orange-400' : '')
      }
    >
      {files.length === 0 ? (
        <div className="flex flex-col items-center gap-1 py-4 text-slate-500">
          <Icon name="paperclip" size={24} className="text-orange-500" />
          <div>
            <span className="font-medium text-orange-600">Bấm để chọn</span> hoặc kéo thả ảnh/file vào đây
          </div>
          <div className="text-sub text-slate-400">Có thể chọn nhiều file cùng lúc</div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {files.map((path) => {
            const p = previews[path]
            return (
              <div key={path} className="group relative w-28">
                <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
                  {p?.thumb ? (
                    <img src={p.thumb} className="h-full w-full object-cover" />
                  ) : (
                    <Icon name="list" size={28} className="text-slate-400" />
                  )}
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onChange(files.filter((x) => x !== path))
                  }}
                  title="Bỏ file này"
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-white shadow hover:bg-red-600"
                >
                  <Icon name="x" size={12} />
                </button>
                <div className="mt-1 truncate text-sub" title={p?.name ?? path}>
                  {p?.name ?? '...'}
                </div>
                {p && <div className="text-sub text-slate-400">{fmtSize(p.size)}</div>}
              </div>
            )
          })}
          <button
            onClick={() => void pick()}
            className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-slate-300 bg-white text-sub text-slate-500 hover:border-orange-400 hover:text-orange-600"
          >
            <Icon name="plus" size={20} />
            Thêm file
          </button>
        </div>
      )}
    </div>
  )
}
