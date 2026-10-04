import type { PoolClient } from "pg"
import { createNotification } from "../repos/guild.js"

export const notificationCatalog = {
  PARTY_MEMBER_JOINED: {
    ledger: "Party",
    seal: "silver",
    delivery: "toast",
    title: "A companion joins your party",
  },
  PARTY_JOIN_REQUEST: {
    ledger: "Party",
    seal: "silver",
    delivery: "toast",
    title: "A party seat has been requested",
  },
  PARTY_JOIN_REQUEST_DECISION: {
    ledger: "Party",
    seal: "silver",
    delivery: "inbox",
    title: "Party request decision",
  },
  PARTY_EXPULSION_GUILD_REVIEW: {
    ledger: "Tribunal",
    seal: "black",
    delivery: "inbox",
    title: "Expulsion request submitted",
  },
  PARTY_EXPULSION_MEETING: {
    ledger: "Party",
    seal: "black",
    delivery: "summons",
    title: "Expulsion meeting opened",
  },
  PARTY_EXPULSION_RESULT: {
    ledger: "Party",
    seal: "black",
    delivery: "inbox",
    title: "Expulsion meeting concluded",
  },
  PARTY_LEADERSHIP_ELECTION: {
    ledger: "Party",
    seal: "silver",
    delivery: "summons",
    title: "Party leadership election",
  },
  PARTY_LEADERSHIP_TRANSFERRED: {
    ledger: "Party",
    seal: "gold",
    delivery: "inbox",
    title: "Party leadership transferred",
  },
  PARTY_QUEST_ACCEPTED: {
    ledger: "Party",
    seal: "silver",
    delivery: "toast",
    title: "A party quest awaits",
  },
  PARTY_QUEST_RESULT: {
    ledger: "Party",
    seal: "silver",
    delivery: "inbox",
    title: "Party quest concluded",
  },
  GUILD_DEMOTION: {
    ledger: "Tribunal",
    seal: "black",
    delivery: "summons",
    title: "Guild rank demoted",
  },
  GUILD_RANK_REVIEW_REJECTED: {
    ledger: "Tribunal",
    seal: "black",
    delivery: "inbox",
    title: "Council review closed",
  },
  GUILD_EXAM_APPROVED: {
    ledger: "Tribunal",
    seal: "black",
    delivery: "summons",
    title: "Placement Exam approved",
  },
  HUNT_TIER_UPGRADE: {
    ledger: "Hunt Ledger",
    seal: "red",
    delivery: "toast",
    title: "Your poster requires an upgrade",
  },
  HUNT_TARGET_MARKED: {
    ledger: "Hunt Ledger",
    seal: "red",
    delivery: "toast",
    title: "Hunter’s Mark",
  },
  HUNT_TARGET_REINFORCED: {
    ledger: "Hunt Ledger",
    seal: "red",
    delivery: "toast",
    title: "The Target Has Reinforced Their Defenses!",
  },
  HUNT_BOUNTY_WON: {
    ledger: "Treasury",
    seal: "gold",
    delivery: "toast",
    title: "Bounty secured",
  },
  HUNT_ESCROW_REFUNDED: {
    ledger: "Treasury",
    seal: "gold",
    delivery: "inbox",
    title: "Escrow returned",
  },
  HUNT_SNIPED: {
    ledger: "Hunt Ledger",
    seal: "red",
    delivery: "toast",
    title: "The hunt has been claimed",
  },
  HUNT_CHALLENGE_RESULT: {
    ledger: "Hunt Ledger",
    seal: "red",
    delivery: "inbox",
    title: "Challenge results recorded",
  },
  LOAN_DUE_SOON: {
    ledger: "Treasury",
    seal: "gold",
    delivery: "toast",
    title: "Treasury reminder",
  },
  LOAN_ISSUED: {
    ledger: "Treasury",
    seal: "gold",
    delivery: "inbox",
    title: "Guild loan issued",
  },
  WAR_TRUMP_VERDICT: {
    ledger: "War Desk",
    seal: "blue",
    delivery: "toast",
    title: "Trump card verdict",
  },
  WAR_SUMMONS: {
    ledger: "War Desk",
    seal: "blue",
    delivery: "toast",
    title: "The war desk calls",
  },
  WAR_CHAMPION_REWARD: {
    ledger: "War Desk",
    seal: "gold",
    delivery: "inbox",
    title: "Kingdoms War champion reward",
  },
  REPORT_RESOLVED: {
    ledger: "Tribunal",
    seal: "black",
    delivery: "inbox",
    title: "Tribunal verdict",
  },
  GUILD_RANK_ADJUSTED: {
    ledger: "Tribunal",
    seal: "black",
    delivery: "summons",
    title: "A summons from the Guild",
  },
  GUILD_RANK_REVIEW_PENDING: {
    ledger: "Tribunal",
    seal: "black",
    delivery: "summons",
    title: "Council review",
  },
  GUILD_DEMOTION_WARNING: {
    ledger: "Tribunal",
    seal: "black",
    delivery: "summons",
    title: "Rank warning",
  },
} as const

export async function notify(
  client: PoolClient,
  userId: number,
  kind: keyof typeof notificationCatalog,
  body: string,
  payload: Record<string, unknown> = {},
) {
  await createNotification(
    userId,
    kind,
    notificationCatalog[kind].title,
    body,
    payload,
    client,
  )
}
