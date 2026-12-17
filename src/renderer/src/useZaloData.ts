import { errMsg } from './errors'
import { useCallback, useEffect, useState } from 'react'
import type { ExportRequest, SyncProgress, ZaloData } from '../../shared/types'
import { useToast } from './Toast'

const empty: ZaloData = { friends: [], groups: [], labels: [], contacts: [] }

export type ZaloState = ReturnType<typeof useZaloData>

/** Dữ liệu đã đồng bộ của một tài khoản cùng các thao tác đồng bộ và xuất file */
export function useZaloData(accountId: string): {
  data: ZaloData
  syncing: boolean
  progress: SyncProgress | null
  sync: () => Promise<void>
  exportCsv: (req: ExportRequest) => Promise<void>
} {
  const toast = useToast()
  const [data, setData] = useState<ZaloData>(empty)
  const [syncing, setSyncing] = useState(false)
  const [progress, setProgress] = useState<SyncProgress | null>(null)

  useEffect(() => {
    void window.api.loadData(accountId).then(setData)
    return window.api.onSyncProgress((p) => {
      if (p.accountId === accountId) setProgress(p)
    })
  }, [accountId])

  const sync = useCallback(async (): Promise<void> => {
    setSyncing(true)
    try {
      const r = await window.api.sync(accountId)
      setData(await window.api.loadData(accountId))
      toast.success('Đã đồng bộ ' + r.friends + ' bạn bè, ' + r.groups + ' nhóm, ' + r.labels + ' nhãn')
    } catch (err) {
      toast.error('Lỗi đồng bộ: ' + (errMsg(err)))
    } finally {
      setSyncing(false)
      setProgress(null)
    }
  }, [accountId, toast])

  const exportCsv = useCallback(
    async (req: ExportRequest): Promise<void> => {
      try {
        const path = await window.api.exportCsv(req)
        if (path) toast.success('Đã lưu file: ' + path)
      } catch (err) {
        toast.error('Lỗi xuất file: ' + (errMsg(err)))
      }
    },
    [toast]
  )

  return { data, syncing, progress, sync, exportCsv }
}
