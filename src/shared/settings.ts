/** Nhịp gửi: khoảng cách giữa hai lần (giây) và nghỉ thêm sau mỗi N lần thành công */
export type Pacing = {
  delayMin: number
  delayMax: number
  pauseSeconds: number
  pauseEvery: number
}

export type Settings = {
  message: Pacing & {
    /** Thay {anh/chị} theo giới tính người nhận */
    genderPersonalization: boolean
  }
  friend: Pacing
  app: {
    /** Bấm nút đóng cửa sổ thì ẩn xuống khay hệ thống thay vì thoát */
    closeToTray: boolean
    /** Giữ máy thức khi có chiến dịch hẹn giờ sắp đến (trong 24 giờ tới) */
    keepAwakeForSchedule: boolean
  }
  safety: {
    /** Số giờ tài khoản tạm nghỉ khi Zalo báo giới hạn hoặc hạn chế */
    cooldownHours: number
  }
  group: Pacing & {
    /** Bỏ trưởng nhóm, phó nhóm khỏi kết quả quét thành viên */
    excludeAdmins: boolean
    /** Số người tối đa trong một lượt thêm vào nhóm */
    maxPerBatch: number
  }
}

export const DEFAULT_SETTINGS: Settings = {
  message: { genderPersonalization: false, delayMin: 10, delayMax: 20, pauseSeconds: 30, pauseEvery: 3 },
  friend: { delayMin: 15, delayMax: 60, pauseSeconds: 30, pauseEvery: 3 },
  app: { closeToTray: true, keepAwakeForSchedule: true },
  safety: { cooldownHours: 24 },
  group: { excludeAdmins: true, maxPerBatch: 25, delayMin: 10, delayMax: 20, pauseSeconds: 30, pauseEvery: 3 }
}

const int = (v: unknown, fallback: number, min: number, max: number): number => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

function pacing(raw: Partial<Pacing> | undefined, base: Pacing): Pacing {
  const delayMin = int(raw?.delayMin, base.delayMin, 1, 3600)
  const delayMax = Math.max(delayMin, int(raw?.delayMax, base.delayMax, 1, 3600))
  return {
    delayMin,
    delayMax,
    pauseSeconds: int(raw?.pauseSeconds, base.pauseSeconds, 0, 3600),
    pauseEvery: int(raw?.pauseEvery, base.pauseEvery, 1, 1000)
  }
}

/** Ghép với giá trị mặc định và ép về khoảng hợp lệ (delay tối đa không nhỏ hơn tối thiểu) */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw ?? {}) as Partial<Record<keyof Settings, Record<string, unknown>>>
  const d = DEFAULT_SETTINGS
  return {
    message: {
      ...pacing(r.message as Partial<Pacing>, d.message),
      genderPersonalization: Boolean(r.message?.genderPersonalization ?? d.message.genderPersonalization)
    },
    friend: pacing(r.friend as Partial<Pacing>, d.friend),
    app: {
      closeToTray: Boolean(r.app?.closeToTray ?? d.app.closeToTray),
      keepAwakeForSchedule: Boolean(r.app?.keepAwakeForSchedule ?? d.app.keepAwakeForSchedule)
    },
    safety: { cooldownHours: int(r.safety?.cooldownHours, d.safety.cooldownHours, 1, 168) },
    group: {
      ...pacing(r.group as Partial<Pacing>, d.group),
      excludeAdmins: Boolean(r.group?.excludeAdmins ?? d.group.excludeAdmins),
      maxPerBatch: int(r.group?.maxPerBatch, d.group.maxPerBatch, 1, 50)
    }
  }
}

/** Dựng bộ đếm nhịp: gọi next() sau mỗi lần thành công, trả về số giây cần chờ trước lần kế tiếp */
export function createPacer(getPacing: () => Pacing): { next: (units?: number) => number } {
  let count = 0
  return {
    next(units = 1): number {
      const p = getPacing()
      const before = count
      count += units
      let seconds = p.delayMin + Math.random() * (p.delayMax - p.delayMin)
      // Nghỉ thêm mỗi khi vượt qua một mốc pauseEvery
      if (p.pauseSeconds > 0 && Math.floor(count / p.pauseEvery) > Math.floor(before / p.pauseEvery)) {
        seconds += p.pauseSeconds
      }
      return seconds
    }
  }
}
