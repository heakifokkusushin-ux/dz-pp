export interface GuildNotification {
  id: number
  kind: string
  title: string
  body: string
  payload: Record<string, unknown>
  read_at: string | null
  created_at: string
}

export type Seal = "red" | "gold" | "blue" | "silver" | "black"
export function notificationPresentation(
  item: Pick<GuildNotification, "kind" | "payload">,
) {
  const treasury =
    ["HUNT_BOUNTY_WON", "HUNT_ESCROW_REFUNDED"].includes(item.kind) ||
    item.kind.startsWith("LOAN_")
  const seal: Seal = treasury
    ? "gold"
    : item.kind.startsWith("HUNT_")
      ? "red"
      : item.kind.startsWith("WAR_")
        ? "blue"
        : item.kind.startsWith("PARTY_")
          ? "silver"
          : "black"
  const ledger = {
    red: "Hunt Ledger",
    gold: "Treasury",
    blue: "War Desk",
    silver: "Party",
    black: "Tribunal",
  }[seal]
  const summons = [
    "GUILD_RANK_ADJUSTED",
    "GUILD_RANK_REVIEW_PENDING",
    "GUILD_DEMOTION_WARNING",
    "GUILD_DEMOTION",
    "GUILD_EXAM_APPROVED",
  ].includes(item.kind)
  const inbox = [
    "HUNT_ESCROW_REFUNDED",
    "HUNT_CHALLENGE_RESULT",
    "LOAN_ISSUED",
    "REPORT_RESOLVED",
    "PARTY_QUEST_RESULT",
    "GUILD_RANK_REVIEW_REJECTED",
  ].includes(item.kind)
  const delivery = summons ? "summons" : inbox ? "inbox" : "toast"
  const action = summons
    ? "Answer the Summons"
    : item.kind === "HUNT_TARGET_MARKED"
      ? "View & Reinforce Target"
      : item.payload.huntId
        ? "View Hunt"
        : seal === "gold"
          ? "Visit the Treasury"
          : seal === "blue"
            ? "Visit the War Desk"
            : seal === "silver"
              ? "Visit the Party Table"
              : "Visit the Guild"
  return { seal, ledger, delivery, action }
}

export function newSince(
  previous: GuildNotification[],
  next: GuildNotification[],
) {
  const known = new Set(previous.map((item) => item.id))
  return next.filter((item) => !item.read_at && !known.has(item.id)).reverse()
}

export function dominantSeal(items: GuildNotification[]): Seal {
  const counts = new Map<Seal, number>()
  for (const item of items.filter((entry) => !entry.read_at)) {
    const seal = notificationPresentation(item).seal
    counts.set(seal, (counts.get(seal) ?? 0) + 1)
  }
  return (
    [...counts].sort((first, second) => second[1] - first[1])[0]?.[0] ?? "gold"
  )
}

export function groupByDay(items: GuildNotification[], now = new Date()) {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const groups = new Map<string, GuildNotification[]>()
  for (const item of items) {
    const date = new Date(item.created_at)
    const key =
      date.toDateString() === now.toDateString()
        ? "Today"
        : date.toDateString() === yesterday.toDateString()
          ? "Yesterday"
          : date.toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups]
}
