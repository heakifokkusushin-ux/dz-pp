import { randomUUID } from "node:crypto"

import type { PoolClient } from "pg"
import { pool } from "../db.js"

export async function createParty(
  leaderUserId: number,
  name: string,
  client: PoolClient,
) {
  const id = randomUUID()
  await client.query(
    "INSERT INTO guild_parties (id, leader_user_id, name) VALUES ($1, $2, $3)",
    [id, leaderUserId, name],
  )
  await client.query(
    "INSERT INTO guild_party_members (party_id, user_id) VALUES ($1, $2)",
    [id, leaderUserId],
  )
  return id
}

export async function findPartyForUser(
  userId: number,
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT p.id, p.leader_user_id, p.name, p.created_at, p.updated_at FROM guild_parties p JOIN guild_party_members m ON m.party_id = p.id WHERE m.user_id = $1 ORDER BY p.created_at DESC LIMIT 1",
    [userId],
  )
  return rows[0] ?? null
}

export async function listPartyQuestTemplates(
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT id, title, exp_bounty, enabled FROM guild_party_quest_templates WHERE enabled = true ORDER BY exp_bounty DESC, title ASC",
  )
  return rows
}

export async function listPartyQuests(partyId: string) {
  const { rows } = await pool.query(
    `SELECT q.id,t.title,q.status,q.exp_bounty,q.accepted_at,q.completed_at,
    COALESCE((SELECT json_agg(json_build_object('user_id',m.user_id,'username',COALESCE(g.adventurer_name,u.username),'outcome',m.outcome,'exp_awarded',m.exp_awarded,'attempt_id',m.attempt_id))
      FROM guild_party_quest_members m JOIN users u ON u.id=m.user_id LEFT JOIN user_guild_profiles g ON g.user_id=u.id WHERE m.party_quest_id=q.id), '[]'::json) AS members
    FROM guild_party_quests q JOIN guild_party_quest_templates t ON t.id=q.template_id WHERE q.party_id=$1 ORDER BY q.accepted_at DESC LIMIT 50`,
    [partyId],
  )
  return rows
}

export async function addMember(
  partyId: string,
  userId: number,
  client: PoolClient,
) {
  await client.query(
    "INSERT INTO guild_party_members (party_id, user_id) VALUES ($1, $2)",
    [partyId, userId],
  )
}

export async function removeMember(
  partyId: string,
  userId: number,
  client: PoolClient,
) {
  await client.query(
    "DELETE FROM guild_party_members WHERE party_id = $1 AND user_id = $2",
    [partyId, userId],
  )
}

export async function lockParty(partyId: string, client: PoolClient) {
  const { rows } = await client.query(
    "SELECT id, leader_user_id, name, created_at, updated_at FROM guild_parties WHERE id = $1 FOR UPDATE",
    [partyId],
  )
  return rows[0] ?? null
}

export async function createJoinRequest(
  partyId: string,
  userId: number,
  client: PoolClient,
) {
  const id = randomUUID()
  await client.query(
    "INSERT INTO guild_party_join_requests (id, party_id, applicant_user_id) VALUES ($1, $2, $3)",
    [id, partyId, userId],
  )
  return id
}

export async function listJoinRequests(
  partyId: string,
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT r.id, r.party_id, r.applicant_user_id, r.status, r.requested_at, r.decided_at, u.username, COALESCE(g.adventurer_name, u.username) AS adventurer_name FROM guild_party_join_requests r JOIN users u ON u.id = r.applicant_user_id LEFT JOIN user_guild_profiles g ON g.user_id = r.applicant_user_id WHERE r.party_id = $1 ORDER BY CASE WHEN r.status = 'PENDING' THEN 0 ELSE 1 END, r.requested_at DESC",
    [partyId],
  )
  return rows
}

export async function listJoinRequestsForApplicant(
  userId: number,
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT r.id, r.party_id, r.applicant_user_id, r.status, r.requested_at, r.decided_at, p.name AS party_name FROM guild_party_join_requests r JOIN guild_parties p ON p.id = r.party_id WHERE r.applicant_user_id = $1 ORDER BY r.requested_at DESC LIMIT 20",
    [userId],
  )
  return rows
}

export async function lockJoinRequest(id: string, client: PoolClient) {
  const { rows } = await client.query(
    "SELECT id, party_id, applicant_user_id, status, requested_at FROM guild_party_join_requests WHERE id = $1 FOR UPDATE",
    [id],
  )
  return rows[0] ?? null
}

export async function decideJoinRequest(
  id: string,
  status: "ACCEPTED" | "REJECTED",
  leaderUserId: number,
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_party_join_requests SET status = $2, decided_at = now(), decided_by = $3 WHERE id = $1",
    [id, status, leaderUserId],
  )
}

export async function createGuildExpulsionReview(
  partyId: string,
  targetUserId: number,
  leaderUserId: number,
  cause: string,
  client: PoolClient,
) {
  const id = randomUUID()
  await client.query(
    "INSERT INTO guild_party_guild_reviews (id, party_id, target_user_id, requested_by, cause) VALUES ($1, $2, $3, $4, $5)",
    [id, partyId, targetUserId, leaderUserId, cause],
  )
  return id
}

export async function listGuildExpulsionReviews(
  status?: string,
  client: PoolClient | typeof pool = pool,
) {
  const params: string[] = []
  const where = status ? "WHERE r.status = $1" : ""
  if (status) params.push(status)
  const { rows } = await client.query(
    "SELECT r.id, r.party_id, r.target_user_id, r.requested_by, r.cause, r.status, r.response_note, r.requested_at, r.reviewed_at, r.reviewed_by, p.name AS party_name, target.username AS target_username, leader.username AS leader_username FROM guild_party_guild_reviews r JOIN guild_parties p ON p.id = r.party_id JOIN users target ON target.id = r.target_user_id JOIN users leader ON leader.id = r.requested_by " +
      where +
      " ORDER BY r.requested_at DESC",
    params,
  )
  return rows
}

export async function listGuildExpulsionReviewsForRequester(
  requestedBy: number,
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT id, party_id, target_user_id, requested_by, cause, status, response_note, requested_at, reviewed_at, reviewed_by FROM guild_party_guild_reviews WHERE requested_by = $1 ORDER BY requested_at DESC LIMIT 20",
    [requestedBy],
  )
  return rows
}

export async function lockGuildExpulsionReview(id: string, client: PoolClient) {
  const { rows } = await client.query(
    "SELECT id, party_id, target_user_id, requested_by, cause, status FROM guild_party_guild_reviews WHERE id = $1 FOR UPDATE",
    [id],
  )
  return rows[0] ?? null
}

export async function updateGuildExpulsionReview(
  id: string,
  status: "MORE_DETAILS" | "APPROVED_EXPELLED" | "REJECTED",
  reviewerId: number,
  note: string,
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_party_guild_reviews SET status = $2, response_note = $3, reviewed_at = now(), reviewed_by = $4 WHERE id = $1",
    [id, status, note, reviewerId],
  )
}

export async function updateGuildExpulsionReviewDetails(
  id: string,
  cause: string,
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_party_guild_reviews SET cause = $2, status = 'PENDING', reviewed_at = NULL, reviewed_by = NULL WHERE id = $1",
    [id, cause],
  )
}

export async function createExpulsionMeeting(
  partyId: string,
  targetUserId: number,
  leaderUserId: number,
  client: PoolClient,
) {
  const id = randomUUID()
  await client.query(
    "INSERT INTO guild_party_expulsion_meetings (id, party_id, target_user_id, opened_by, closes_at) VALUES ($1, $2, $3, $4, now() + interval '24 hours')",
    [id, partyId, targetUserId, leaderUserId],
  )
  return id
}

export async function lockExpulsionMeeting(id: string, client: PoolClient) {
  const { rows } = await client.query(
    "SELECT id, party_id, target_user_id, opened_by, opened_at, closes_at, status FROM guild_party_expulsion_meetings WHERE id = $1 FOR UPDATE",
    [id],
  )
  return rows[0] ?? null
}

export async function listExpulsionMeetings(
  partyId: string,
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT m.id, m.party_id, m.target_user_id, m.opened_by, m.opened_at, m.closes_at, m.status, m.resolved_at, target.username AS target_username, COALESCE(g.adventurer_name, target.username) AS target_adventurer_name FROM guild_party_expulsion_meetings m JOIN users target ON target.id = m.target_user_id LEFT JOIN user_guild_profiles g ON g.user_id = m.target_user_id WHERE m.party_id = $1 ORDER BY m.opened_at DESC",
    [partyId],
  )
  return rows
}

export async function listExpiredExpulsionMeetings(
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT id FROM guild_party_expulsion_meetings WHERE status = 'OPEN' AND closes_at <= now() ORDER BY closes_at ASC LIMIT 50",
  )
  return rows
}

export async function castExpulsionVote(
  meetingId: string,
  voterUserId: number,
  choice: "EXPEL" | "KEEP" | "NOT_MY_BUSINESS",
  client: PoolClient,
) {
  await client.query(
    "INSERT INTO guild_party_expulsion_votes (meeting_id, voter_user_id, choice) VALUES ($1, $2, $3) ON CONFLICT (meeting_id, voter_user_id) DO UPDATE SET choice = EXCLUDED.choice, voted_at = now()",
    [meetingId, voterUserId, choice],
  )
}

export async function listExpulsionVotes(
  meetingId: string,
  client: PoolClient,
) {
  const { rows } = await client.query(
    "SELECT voter_user_id, choice, voted_at FROM guild_party_expulsion_votes WHERE meeting_id = $1 ORDER BY voted_at ASC, voter_user_id ASC",
    [meetingId],
  )
  return rows
}

export async function resolveExpulsionMeeting(
  id: string,
  status: "EXPELLED" | "KEPT",
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_party_expulsion_meetings SET status = $2, resolved_at = now() WHERE id = $1",
    [id, status],
  )
}

export async function createLeadershipElection(
  partyId: string,
  outgoingLeaderUserId: number,
  client: PoolClient,
) {
  const id = randomUUID()
  await client.query(
    "INSERT INTO guild_party_leadership_elections (id, party_id, outgoing_leader_user_id, closes_at) VALUES ($1, $2, $3, now() + interval '3 days')",
    [id, partyId, outgoingLeaderUserId],
  )
  return id
}

export async function lockLeadershipElection(id: string, client: PoolClient) {
  const { rows } = await client.query(
    "SELECT id, party_id, outgoing_leader_user_id, opened_at, closes_at, status, resolved_at, elected_user_id FROM guild_party_leadership_elections WHERE id = $1 FOR UPDATE",
    [id],
  )
  return rows[0] ?? null
}

export async function listLeadershipElections(
  partyId: string,
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT id, party_id, outgoing_leader_user_id, opened_at, closes_at, status, resolved_at, elected_user_id FROM guild_party_leadership_elections WHERE party_id = $1 ORDER BY opened_at DESC",
    [partyId],
  )
  return rows
}

export async function castLeadershipVote(
  electionId: string,
  voterUserId: number,
  candidateUserId: number,
  client: PoolClient,
) {
  await client.query(
    "INSERT INTO guild_party_leadership_votes (election_id, voter_user_id, candidate_user_id) VALUES ($1, $2, $3) ON CONFLICT (election_id, voter_user_id) DO UPDATE SET candidate_user_id = EXCLUDED.candidate_user_id, voted_at = now()",
    [electionId, voterUserId, candidateUserId],
  )
}

export async function listLeadershipVotes(
  electionId: string,
  client: PoolClient,
) {
  const { rows } = await client.query(
    "SELECT voter_user_id, candidate_user_id, voted_at FROM guild_party_leadership_votes WHERE election_id = $1 ORDER BY voted_at ASC, voter_user_id ASC",
    [electionId],
  )
  return rows
}

export async function listExpiredLeadershipElections(
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT id FROM guild_party_leadership_elections WHERE status = 'OPEN' AND closes_at <= now() ORDER BY closes_at ASC LIMIT 50",
  )
  return rows
}

export async function resolveLeadershipElection(
  id: string,
  electedUserId: number,
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_party_leadership_elections SET status = $2, resolved_at = now(), elected_user_id = $3 WHERE id = $1",
    [id, "RESOLVED", electedUserId],
  )
}

export async function setPartyLeader(
  partyId: string,
  leaderUserId: number,
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_parties SET leader_user_id = $2, updated_at = now() WHERE id = $1",
    [partyId, leaderUserId],
  )
}

export async function listMembers(
  partyId: string,
  client: PoolClient | typeof pool = pool,
) {
  const { rows } = await client.query(
    "SELECT m.user_id, u.username, COALESCE(g.adventurer_name, u.username) AS adventurer_name, m.joined_at FROM guild_party_members m JOIN users u ON u.id = m.user_id LEFT JOIN user_guild_profiles g ON g.user_id = m.user_id WHERE m.party_id = $1 ORDER BY m.joined_at ASC, m.user_id ASC",
    [partyId],
  )
  return rows
}

export async function lockPartyQuest(id: string, client: PoolClient) {
  const { rows } = await client.query(
    "SELECT id, party_id, template_id, accepted_by, exp_bounty, status, accepted_at, completed_at FROM guild_party_quests WHERE id = $1 FOR UPDATE",
    [id],
  )
  return rows[0] ?? null
}

export async function findPartyQuestTemplate(id: string, client: PoolClient) {
  const { rows } = await client.query(
    "SELECT id, title, exp_bounty, enabled FROM guild_party_quest_templates WHERE id = $1 AND enabled = true",
    [id],
  )
  return rows[0] ?? null
}

export async function createPartyQuestTemplate(
  title: string,
  expBounty: number,
  client: PoolClient,
) {
  const id = randomUUID()
  await client.query(
    "INSERT INTO guild_party_quest_templates (id, title, exp_bounty) VALUES ($1, $2, $3)",
    [id, title, expBounty],
  )
  return id
}

export async function createPartyQuest(
  partyId: string,
  templateId: string,
  acceptedBy: number,
  expBounty: number,
  client: PoolClient,
) {
  const id = randomUUID()
  await client.query(
    "INSERT INTO guild_party_quests (id, party_id, template_id, accepted_by, exp_bounty) VALUES ($1, $2, $3, $4, $5)",
    [id, partyId, templateId, acceptedBy, expBounty],
  )
  const members = await listMembers(partyId, client)
  for (const member of members) {
    await client.query(
      "INSERT INTO guild_party_quest_members (party_quest_id, user_id, outcome) VALUES ($1, $2, 'LEECH')",
      [id, member.user_id],
    )
  }
  return id
}

export async function setQuestMemberResult(
  id: string,
  userId: number,
  outcome: "ACTIVE" | "LEECH",
  contribution: number,
  attemptId: string | null,
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_party_quest_members SET outcome = $3, contribution = $4, attempt_id = $5 WHERE party_quest_id = $1 AND user_id = $2",
    [id, userId, outcome, contribution, attemptId],
  )
}

export async function listQuestMembers(id: string, client: PoolClient) {
  const { rows } = await client.query(
    "SELECT party_quest_id, user_id, outcome, contribution, exp_awarded, attempt_id FROM guild_party_quest_members WHERE party_quest_id = $1 ORDER BY user_id",
    [id],
  )
  return rows
}

export async function awardQuestMember(
  id: string,
  userId: number,
  exp: number,
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_party_quest_members SET exp_awarded = $3 WHERE party_quest_id = $1 AND user_id = $2",
    [id, userId, exp],
  )
}

export async function completePartyQuest(
  id: string,
  status: "COMPLETED" | "FAILED",
  client: PoolClient,
) {
  await client.query(
    "UPDATE guild_party_quests SET status = $2, completed_at = now() WHERE id = $1",
    [id, status],
  )
}
