import type { Label, TargetInput, ZaloData } from '../../shared/types'

/** Đổi danh sách ID hội thoại (từ nhãn, ô chọn) thành người nhận. ID không khớp bạn bè/nhóm đã đồng bộ được đếm vào unresolved */
export function resolveThreads(data: ZaloData, ids: Iterable<string>): { targets: TargetInput[]; unresolved: number } {
  // Người có hội thoại gắn nhãn nhưng không phải bạn bè cũng nhắn được
  const friends = new Map([...data.contacts, ...data.friends].map((f) => [f.userId, f.displayName]))
  const groups = new Map(data.groups.map((g) => [g.groupId, g.name]))
  const targets: TargetInput[] = []
  const seen = new Set<string>()
  let unresolved = 0
  for (const id of ids) {
    if (seen.has(id)) continue
    seen.add(id)
    if (friends.has(id)) targets.push({ threadId: id, threadType: 0, name: friends.get(id)! })
    else if (groups.has(id)) targets.push({ threadId: id, threadType: 1, name: groups.get(id)! })
    else unresolved++
  }
  return { targets, unresolved }
}

/** Nhãn gắn với từng hội thoại, khóa theo ID bạn bè/nhóm */
export function labelsByThread(labels: Label[]): Map<string, Label[]> {
  const map = new Map<string, Label[]>()
  for (const l of labels) {
    for (const id of l.threadIds) map.set(id, [...(map.get(id) ?? []), l])
  }
  return map
}
