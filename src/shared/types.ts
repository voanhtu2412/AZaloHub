export type Friend = {
  /** 0 = nam, 1 = nữ, null = chưa rõ */
  gender: number | null
  userId: string
  displayName: string
  zaloName: string
  avatar: string
  phoneNumber: string
}

/** Vai trò của tài khoản đang đăng nhập trong nhóm. unknown = dữ liệu cũ, cần đồng bộ lại */
export type MyRole = 'owner' | 'admin' | 'member' | 'unknown'

export type Group = {
  myRole: MyRole
  groupId: string
  name: string
  avatar: string
  totalMember: number
}

export type Label = {
  id: number
  text: string
  color: string
  emoji: string
  threadIds: string[]
}

export type SyncResult = { friends: number; groups: number; labels: number }

export type AccountInfo = { userId: string; displayName: string; avatar: string }

/** online = đã kết nối Zalo trong phiên chạy này */
export type Account = AccountInfo & {
  online: boolean
  /** Tài khoản đang tạm nghỉ vì Zalo báo giới hạn, đến thời điểm này (ms) */
  blockedUntil: number | null
  blockReason: string | null
}

export type LoginEvent =
  | { type: 'qr'; image: string }
  | { type: 'scanned'; displayName: string; avatar: string }
  | { type: 'expired' }
  | { type: 'declined' }
  | { type: 'success'; account: AccountInfo }
  | { type: 'error'; message: string }

export type SyncProgress = { accountId: string; step: string; done?: number; total?: number }

/** contacts: người có hội thoại gắn nhãn nhưng không phải bạn bè */
export type ZaloData = { friends: Friend[]; groups: Group[]; labels: Label[]; contacts: Friend[] }

/** message = gửi tin nhắn; friend = gửi lời mời kết bạn theo số điện thoại */
export type CampaignKind = 'message' | 'friend'
/** queued = đã bấm bắt đầu nhưng tài khoản đang bận việc khác, sẽ tự chạy khi đến lượt */
export type CampaignStatus = 'draft' | 'scheduled' | 'queued' | 'running' | 'paused' | 'done' | 'cancelled'
/** sending = đã gọi Zalo nhưng chưa biết kết quả (nếu app tắt đúng lúc này thì kết quả không rõ) */
export type TargetStatus = 'pending' | 'sending' | 'sent' | 'failed'

/** threadType: 0 = người dùng, 1 = nhóm */
export type TargetInput = { threadId: string; threadType: 0 | 1; name: string }

export type CampaignInput = {
  kind: CampaignKind
  name: string
  template: string
  attachments: string[]
  targets: TargetInput[]
  scheduledAt: number | null
  dailyLimit: number
}

export type Campaign = Omit<CampaignInput, 'targets'> & {
  id: number
  accountId: string
  status: CampaignStatus
  note: string | null
  createdAt: number
  total: number
  sent: number
  failed: number
}

export type CampaignTarget = TargetInput & {
  id: number
  status: TargetStatus
  error: string | null
  sentAt: number | null
  /** Nội dung thật đã gửi cho người này (sau khi thay biến). Null với dữ liệu cũ hoặc mục chưa gửi */
  sentText: string | null
}

export type GroupMember = {
  userId: string
  displayName: string
  zaloName: string
  role: 'Trưởng nhóm' | 'Phó nhóm' | 'Thành viên'
  isFriend: boolean
  phoneNumber: string
}

/** excludedAdmins: số trưởng nhóm / phó nhóm bị bỏ khỏi kết quả theo Cấu hình */
export type MemberScanResult = { groupName: string; members: GroupMember[]; excludedAdmins: number }

/** Kết quả thêm/mời từng người vào nhóm */
export type GroupOpResult = { userId: string; name?: string; ok: boolean; skipped?: boolean; error?: string }

/** Người cần thêm/mời: bạn bè hoặc người quen đã có UID, và số điện thoại của người chưa là bạn */
export type GroupOpInput = { userIds: string[]; phones: string[] }

export type FilePreview = { name: string; size: number; thumb: string | null }

/** Số tin / lời mời gửi thành công trong một ngày (date dạng YYYY-MM-DD, giờ máy) */
export type DailyStat = { date: string; message: number; friend: number }

export type TodayStats = { message: number; friend: number }

export type ExportRequest =
  | { type: 'friends' | 'groups' | 'labels'; accountId: string }
  | { type: 'campaign'; campaignId: number }
