import { pool } from '../db.js';
import type { PoolClient } from 'pg';
import { rankFamily } from '../domain/beatmapHunts/rules.js';
import { calculatePartyExpShares } from '../domain/guildParty.js';
import * as guild from '../repos/guild.js';
import * as parties from '../repos/guildParties.js';
import { maybePromoteGuildPlayer } from './guildProgression.js';
import { notify } from './guildNotifications.js';

export class GuildPartyRuleError extends Error {}

const MAX_PARTY_SIZE = 4;
const EXPULSION_VOTE_WINDOW_MS = 24 * 60 * 60 * 1000;
const LEADERSHIP_VOTE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

export async function getPartyDashboard(userId: number) {
  const profile = await guild.getGuildProfile(userId);
  if (profile.registration_status !== 'ACTIVE') return null;
  const party = await parties.findPartyForUser(userId);
  if (!party) return { party: null, templates: [], joinRequests: await parties.listJoinRequestsForApplicant(userId) };
  return {
    party: { ...party, members: await parties.listMembers(party.id) },
    templates: await parties.listPartyQuestTemplates(),
    quests: await parties.listPartyQuests(party.id),
    joinRequests: Number(party.leader_user_id) === userId ? await parties.listJoinRequests(party.id) : [],
    expulsionMeetings: await parties.listExpulsionMeetings(party.id),
    leadershipElections: await parties.listLeadershipElections(party.id),
    guildExpulsionReviews: await parties.listGuildExpulsionReviewsForRequester(userId),
  };
}

async function requireEliteMember(userId: number, client: PoolClient | typeof pool = pool) {
  const profile = await guild.getGuildProfile(userId, client);
  if (profile.registration_status !== 'ACTIVE') throw new GuildPartyRuleError('Register with the Adventurer Guild before joining a Party.');
  const family = rankFamily(profile.guild_rank);
  if (family !== 'ELITE' && family !== 'LEGENDARY_MASTER') {
    throw new GuildPartyRuleError('Adventurer Parties unlock at the Elite Family (Platinum/Mithril).');
  }
  return profile;
}

export async function createAdventurerParty(userId: number, name: string) {
  if (!name.trim()) throw new GuildPartyRuleError('Party name is required.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await requireEliteMember(userId, client);
    if (await parties.findPartyForUser(userId, client)) throw new GuildPartyRuleError('You are already in an Adventurer Party.');
    const id = await parties.createParty(userId, name.trim().slice(0, 80), client);
    await client.query('COMMIT');
    return { id, name: name.trim().slice(0, 80), leaderUserId: userId };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

export async function joinAdventurerParty(userId: number, partyId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await requireEliteMember(userId, client);
    if (await parties.findPartyForUser(userId, client)) throw new GuildPartyRuleError('You are already in an Adventurer Party.');
    const party = await parties.lockParty(partyId, client);
    if (!party) throw new GuildPartyRuleError('Party not found.');
    const members = await parties.listMembers(partyId, client);
    if (members.length >= MAX_PARTY_SIZE) throw new GuildPartyRuleError('This party has no open seats.');
    const requests = await parties.listJoinRequests(partyId, client);
    if (requests.some((request) => Number(request.applicant_user_id) === userId && request.status === 'PENDING')) {
      throw new GuildPartyRuleError('You already have a pending join request for this party.');
    }
    const id = await parties.createJoinRequest(partyId, userId, client);
    await notify(client, Number(party.leader_user_id), 'PARTY_JOIN_REQUEST', 'An adventurer has requested a seat in your party. Review the request at the Party Table.', { partyId, requestId: id, applicantUserId: userId });
    await client.query('COMMIT');
    return { ok: true, requestId: id, status: 'PENDING' };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

export async function leaveAdventurerParty(userId: number) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const membership = await parties.findPartyForUser(userId, client);
    if (!membership) throw new GuildPartyRuleError('You are not in an Adventurer Party.');
    // Serialize all leave/election decisions for this Party. Without this lock,
    // two concurrent Leader-leave requests can both observe no open election
    // and create two leadership elections.
    const party = await parties.lockParty(membership.id, client);
    if (!party) throw new GuildPartyRuleError('Your Party no longer exists.');
    const membersNow = await parties.listMembers(party.id, client);
    if (!membersNow.some((member) => Number(member.user_id) === userId)) {
      throw new GuildPartyRuleError('You are no longer a member of this Party.');
    }
    if (Number(party.leader_user_id) === userId) {
      const existing = await parties.listLeadershipElections(party.id, client);
      if (existing.some((election) => election.status === 'OPEN')) throw new GuildPartyRuleError('A Party leadership election is already open.');
      const members = membersNow.filter((member) => Number(member.user_id) !== userId);
      if (!members.length) {
        await parties.removeMember(party.id, userId, client);
        await client.query('COMMIT');
        return { ok: true, status: 'PARTY_EMPTY' };
      }
      const electionId = await parties.createLeadershipElection(party.id, userId, client);
      for (const member of members) {
        await notify(client, Number(member.user_id), 'PARTY_LEADERSHIP_ELECTION', 'The Party Leader has opened a leadership election. You have 3 days to choose a successor.', { partyId: party.id, electionId });
      }
      await client.query('COMMIT');
      return { ok: true, status: 'LEADERSHIP_ELECTION_OPEN', electionId, closesAt: new Date(Date.now() + LEADERSHIP_VOTE_WINDOW_MS).toISOString() };
    }
    await parties.removeMember(party.id, userId, client);
    await client.query('COMMIT');
    return { ok: true };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function voteOnLeadershipElection(voterUserId: number, electionId: string, candidateUserId: number) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const election = await parties.lockLeadershipElection(electionId, client);
    if (!election || election.status !== 'OPEN') throw new GuildPartyRuleError('This leadership election is no longer open.');
    if (new Date(election.closes_at).getTime() <= Date.now()) throw new GuildPartyRuleError('The 3-day leadership election has closed.');
    if (Number(election.outgoing_leader_user_id) === voterUserId) throw new GuildPartyRuleError('The outgoing Party Leader does not vote.');
    const party = await parties.lockParty(election.party_id, client);
    if (!party) throw new GuildPartyRuleError('Party not found.');
    const members = (await parties.listMembers(election.party_id, client)).filter((member) => Number(member.user_id) !== Number(election.outgoing_leader_user_id));
    if (!members.some((member) => Number(member.user_id) === voterUserId)) throw new GuildPartyRuleError('Only current Party members can vote.');
    if (!members.some((member) => Number(member.user_id) === candidateUserId)) throw new GuildPartyRuleError('The candidate must be a current Party member.');
    await parties.castLeadershipVote(electionId, voterUserId, candidateUserId, client);
    await client.query('COMMIT');
    return { ok: true, candidateUserId };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

export async function resolveLeadershipElection(resolverUserId: number, electionId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const election = await parties.lockLeadershipElection(electionId, client);
    if (!election || election.status !== 'OPEN') throw new GuildPartyRuleError('This leadership election is no longer open.');
    if (new Date(election.closes_at).getTime() > Date.now()) throw new GuildPartyRuleError('The leadership election remains open until its 3-day deadline.');
    const party = await parties.lockParty(election.party_id, client);
    if (!party) throw new GuildPartyRuleError('Party not found.');
    if (!(await parties.listMembers(election.party_id, client)).some((member) => Number(member.user_id) === resolverUserId)) {
      throw new GuildPartyRuleError('Only current party members can resolve a leadership election.');
    }
    const members = (await parties.listMembers(election.party_id, client)).filter((member) => Number(member.user_id) !== Number(election.outgoing_leader_user_id));
    if (!members.length) {
      await parties.removeMember(election.party_id, Number(election.outgoing_leader_user_id), client);
      await parties.resolveLeadershipElection(electionId, Number(election.outgoing_leader_user_id), client);
      await client.query('COMMIT');
      return { ok: true, status: 'PARTY_EMPTY' };
    }
    const votes = await parties.listLeadershipVotes(electionId, client);
    const eligible = new Set(members.map((member) => Number(member.user_id)));
    const validVotes = votes.filter((vote) => eligible.has(Number(vote.voter_user_id)) && eligible.has(Number(vote.candidate_user_id)));
    const quorum = Math.ceil(members.length / 2);
    let electedUserId: number;
    let method: 'VOTE' | 'HIGHEST_RANK';
    if (validVotes.length >= quorum) {
      const counts = new Map<number, number>();
      for (const vote of validVotes) counts.set(Number(vote.candidate_user_id), (counts.get(Number(vote.candidate_user_id)) ?? 0) + 1);
      const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
      electedUserId = ranked[0]?.[0] ?? 0;
      method = 'VOTE';
    } else {
      const rankedMembers = await client.query(
        "SELECT m.user_id FROM guild_party_members m JOIN user_guild_profiles p ON p.user_id = m.user_id WHERE m.party_id = $1 AND m.user_id <> $2 ORDER BY array_position(ARRAY['IRON','COPPER','SILVER','GOLD','PLATINUM','MITHRIL','ORICHALCUM','ADAMANTITE']::text[], p.guild_rank) DESC, p.guild_exp DESC, m.user_id ASC",
        [election.party_id, election.outgoing_leader_user_id],
      );
      electedUserId = Number(rankedMembers.rows[0]?.user_id);
      method = 'HIGHEST_RANK';
    }
    if (!electedUserId) throw new GuildPartyRuleError('No eligible successor exists.');
    await parties.setPartyLeader(election.party_id, electedUserId, client);
    await parties.removeMember(election.party_id, Number(election.outgoing_leader_user_id), client);
    await parties.resolveLeadershipElection(electionId, electedUserId, client);
    await notify(client, electedUserId, 'PARTY_LEADERSHIP_TRANSFERRED', method === 'VOTE' ? 'The Party has chosen you as its new Leader.' : 'The leadership vote did not reach half participation. The Guild appointed you as the highest-ranked eligible member.', { partyId: election.party_id, electionId, method });
    await client.query('COMMIT');
    return { ok: true, status: 'RESOLVED', electedUserId, method, participation: validVotes.length, requiredParticipation: quorum };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

export async function settleExpiredLeadershipElections() {
  const expired = await parties.listExpiredLeadershipElections();
  for (const election of expired) {
    try { await resolveLeadershipElection(Number(election.outgoing_leader_user_id), election.id); }
    catch (error) { console.error('[guild] failed to settle expired Party leadership election', election.id, error); }
  }
}

export async function decidePartyJoinRequest(
  leaderUserId: number,
  requestId: string,
  decision: 'ACCEPTED' | 'REJECTED',
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const request = await parties.lockJoinRequest(requestId, client);
    if (!request || request.status !== 'PENDING') throw new GuildPartyRuleError('That join request is no longer pending.');
    const party = await parties.lockParty(request.party_id, client);
    if (!party || Number(party.leader_user_id) !== leaderUserId) throw new GuildPartyRuleError('Only the Party Leader can decide join requests.');
    if (decision === 'ACCEPTED') {
      if (await parties.findPartyForUser(Number(request.applicant_user_id), client)) {
        throw new GuildPartyRuleError('That adventurer is already in a Party.');
      }
      if ((await parties.listMembers(request.party_id, client)).length >= MAX_PARTY_SIZE) {
        throw new GuildPartyRuleError('This party has no open seats.');
      }
      await parties.addMember(request.party_id, Number(request.applicant_user_id), client);
    }
    await parties.decideJoinRequest(requestId, decision, leaderUserId, client);
    await notify(client, Number(request.applicant_user_id), 'PARTY_JOIN_REQUEST_DECISION',
      decision === 'ACCEPTED' ? 'Your Party request was accepted.' : 'Your Party request was declined.',
      { partyId: request.party_id, requestId, decision });
    await client.query('COMMIT');
    return { ok: true, decision };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function requestGuildExpulsionReview(
  leaderUserId: number,
  partyId: string,
  targetUserId: number,
  cause: string,
) {
  const trimmed = cause.trim().slice(0, 2000);
  if (!trimmed) throw new GuildPartyRuleError('An expulsion request must include the cause for the Guild to investigate.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const party = await parties.lockParty(partyId, client);
    if (!party || Number(party.leader_user_id) !== leaderUserId) throw new GuildPartyRuleError('Only the Party Leader can request a Guild investigation.');
    const members = await parties.listMembers(partyId, client);
    if (!members.some((member) => Number(member.user_id) === targetUserId)) {
      throw new GuildPartyRuleError('That adventurer is not a member of this party.');
    }
    if (targetUserId === leaderUserId) throw new GuildPartyRuleError('The Party Leader cannot request their own expulsion.');
    const id = await parties.createGuildExpulsionReview(partyId, targetUserId, leaderUserId, trimmed, client);
    await notify(client, leaderUserId, 'PARTY_EXPULSION_GUILD_REVIEW', 'Your expulsion request has been submitted to the Guild for review.', { partyId, targetUserId, reviewId: id });
    await client.query('COMMIT');
    return { ok: true, reviewId: id };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function provideGuildExpulsionReviewDetails(
  leaderUserId: number,
  reviewId: string,
  details: string,
) {
  const trimmed = details.trim().slice(0, 2000);
  if (!trimmed) throw new GuildPartyRuleError('Additional details are required before resubmitting the Guild investigation.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const review = await parties.lockGuildExpulsionReview(reviewId, client);
    if (!review || Number(review.requested_by) !== leaderUserId) throw new GuildPartyRuleError('You can only provide details for your own Guild investigation request.');
    if (review.status !== 'MORE_DETAILS') throw new GuildPartyRuleError('That Guild investigation is not waiting for more details.');
    const party = await parties.lockParty(review.party_id, client);
    if (!party || Number(party.leader_user_id) !== leaderUserId) throw new GuildPartyRuleError('Only the current Party Leader can provide the requested details.');
    const members = await parties.listMembers(review.party_id, client);
    if (!members.some((member) => Number(member.user_id) === Number(review.target_user_id))) {
      throw new GuildPartyRuleError('That adventurer is no longer a member of this party.');
    }
    const cause = `${String(review.cause).trim()}\n\nAdditional details:\n${trimmed}`.slice(0, 2000);
    await parties.updateGuildExpulsionReviewDetails(reviewId, cause, client);
    await notify(client, leaderUserId, 'PARTY_EXPULSION_GUILD_REVIEW', 'Your additional details have been submitted and the Guild investigation is pending review again.', { reviewId, status: 'PENDING' });
    await client.query('COMMIT');
    return { ok: true, status: 'PENDING' as const };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function openExpulsionMeeting(
  leaderUserId: number,
  partyId: string,
  targetUserId: number,
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const party = await parties.lockParty(partyId, client);
    if (!party || Number(party.leader_user_id) !== leaderUserId) throw new GuildPartyRuleError('Only the Party Leader can open an expulsion meeting.');
    if (targetUserId === leaderUserId) throw new GuildPartyRuleError('The Party Leader cannot be the target of an expulsion meeting.');
    const members = await parties.listMembers(partyId, client);
    if (!members.some((member) => Number(member.user_id) === targetUserId)) throw new GuildPartyRuleError('That adventurer is not a member of this party.');
    const id = await parties.createExpulsionMeeting(partyId, targetUserId, leaderUserId, client);
    for (const member of members) {
      if (Number(member.user_id) !== targetUserId) {
        await notify(client, Number(member.user_id), 'PARTY_EXPULSION_MEETING', 'An expulsion meeting is open. You have 24 hours to choose EXPEL, KEEP, or NOT MY BUSINESS.', { partyId, meetingId: id, targetUserId });
      }
    }
    await client.query('COMMIT');
    return { ok: true, meetingId: id, closesAt: new Date(Date.now() + EXPULSION_VOTE_WINDOW_MS).toISOString() };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function voteOnExpulsionMeeting(
  voterUserId: number,
  meetingId: string,
  choice: 'EXPEL' | 'KEEP' | 'NOT_MY_BUSINESS',
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const meeting = await parties.lockExpulsionMeeting(meetingId, client);
    if (!meeting || meeting.status !== 'OPEN') throw new GuildPartyRuleError('This expulsion meeting is no longer open.');
    if (new Date(meeting.closes_at).getTime() <= Date.now()) throw new GuildPartyRuleError('The 24-hour expulsion meeting has closed.');
    if (Number(meeting.target_user_id) === voterUserId || Number(meeting.opened_by) === voterUserId) {
      throw new GuildPartyRuleError('The target and Party Leader do not vote in the expulsion meeting.');
    }
    const party = await parties.lockParty(meeting.party_id, client);
    if (!party || !(await parties.listMembers(meeting.party_id, client)).some((member) => Number(member.user_id) === voterUserId)) {
      throw new GuildPartyRuleError('Only current party members can vote in the meeting.');
    }
    await parties.castExpulsionVote(meetingId, voterUserId, choice, client);
    await client.query('COMMIT');
    return { ok: true, choice };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function resolveExpulsionMeeting(resolverUserId: number, meetingId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const meeting = await parties.lockExpulsionMeeting(meetingId, client);
    if (!meeting || meeting.status !== 'OPEN') throw new GuildPartyRuleError('This expulsion meeting is no longer open.');
    if (new Date(meeting.closes_at).getTime() > Date.now()) throw new GuildPartyRuleError('The expulsion meeting remains open until its 24-hour deadline.');
    const party = await parties.lockParty(meeting.party_id, client);
    if (!party) throw new GuildPartyRuleError('Party not found.');
    const currentMembers = await parties.listMembers(meeting.party_id, client);
    if (resolverUserId !== Number(meeting.opened_by) && !currentMembers.some((member) => Number(member.user_id) === resolverUserId)) {
      throw new GuildPartyRuleError('Only current party members can resolve an expulsion meeting.');
    }
    const eligible = currentMembers
      .filter((member) => Number(member.user_id) !== Number(meeting.target_user_id) && Number(member.user_id) !== Number(meeting.opened_by));
    const votes = await parties.listExpulsionVotes(meetingId, client);
    const expelVotes = votes.filter((vote) => vote.choice === 'EXPEL' && eligible.some((member) => Number(member.user_id) === Number(vote.voter_user_id))).length;
    const required = Math.ceil((eligible.length * 2) / 3);
    const expelled = eligible.length > 0 && expelVotes >= required;
    if (expelled) await parties.removeMember(meeting.party_id, Number(meeting.target_user_id), client);
    await parties.resolveExpulsionMeeting(meetingId, expelled ? 'EXPELLED' : 'KEPT', client);
    await notify(client, Number(meeting.target_user_id), 'PARTY_EXPULSION_RESULT',
      expelled ? 'The Party expulsion meeting has removed you from the party.' : 'The Party expulsion meeting has ended and you remain a party member.',
      { meetingId, partyId: meeting.party_id, status: expelled ? 'EXPELLED' : 'KEPT' });
    await client.query('COMMIT');
    return { ok: true, status: expelled ? 'EXPELLED' : 'KEPT', expelVotes, requiredVotes: required };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function settleExpiredExpulsionMeetings() {
  const expired = await parties.listExpiredExpulsionMeetings();
  for (const meeting of expired) {
    try {
      await resolveExpulsionMeeting(Number(meeting.opened_by), meeting.id);
    } catch (error) {
      console.error('[guild] failed to settle expired Party expulsion meeting', meeting.id, error);
    }
  }
}

export async function acceptPartyQuest(userId: number, partyId: string, templateId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await requireEliteMember(userId, client);
    const membership = await parties.findPartyForUser(userId, client);
    const party = membership ? await parties.lockParty(membership.id, client) : null;
    if (!party || party.id !== partyId || party.leader_user_id !== userId) throw new GuildPartyRuleError('Only the Party Leader can accept a Party Quest for this party.');
    const template = await parties.findPartyQuestTemplate(templateId, client);
    if (!template) throw new GuildPartyRuleError('That Party Quest is no longer available.');
    const existing = await client.query("SELECT id FROM guild_party_quests WHERE party_id = $1 AND status = 'ACCEPTED' LIMIT 1 FOR UPDATE", [partyId]);
    if (existing.rows[0]) throw new GuildPartyRuleError('This party already has an active Party Quest.');
    const members = await parties.listMembers(partyId, client);
    if (members.length < 2) throw new GuildPartyRuleError('A Party Quest requires at least two party members.');
    const id = await parties.createPartyQuest(partyId, template.id, userId, Number(template.exp_bounty), client);
    for (const member of members) await notify(client, Number(member.user_id), 'PARTY_QUEST_ACCEPTED', `Your party accepted ${template.title}. Coordinate with your companions at the Party Table.`, { partyId, partyQuestId: id });
    await client.query('COMMIT');
    return { id, templateId: template.id, title: template.title, expBounty: Number(template.exp_bounty) };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

export async function resolvePartyQuest(userId: number, partyQuestId: string, results: Array<{ userId: number; attemptId?: string | null; outcome: 'ACTIVE' | 'LEECH' }>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const quest = await parties.lockPartyQuest(partyQuestId, client);
    if (!quest || quest.status !== 'ACCEPTED') throw new GuildPartyRuleError('This Party Quest is no longer active.');
    await requireEliteMember(userId, client);
    const party = await parties.findPartyForUser(userId, client);
    if (!party || party.id !== quest.party_id || party.leader_user_id !== userId) throw new GuildPartyRuleError('Only the Party Leader can finalize a Party Quest.');
    const members = await parties.listQuestMembers(partyQuestId, client);
    const memberIds = new Set(members.map((member) => Number(member.user_id)));
    if (results.some((result) => !memberIds.has(result.userId))) throw new GuildPartyRuleError('Every Party Quest result must belong to the party.');

    for (const member of members) {
      const result = results.find((candidate) => candidate.userId === Number(member.user_id));
      if (!result || result.outcome === 'LEECH') {
        await parties.setQuestMemberResult(partyQuestId, Number(member.user_id), 'LEECH', 0, null, client);
        continue;
      }
      if (!result.attemptId) throw new GuildPartyRuleError('An active Party Quest participant must provide a qualifying attempt.');
      const attempt = await client.query('SELECT id, user_id, qualifies, score FROM beatmap_hunt_attempts WHERE id = $1 AND deleted_at IS NULL', [result.attemptId]);
      const row = attempt.rows[0];
      if (!row || Number(row.user_id) !== Number(member.user_id) || row.qualifies !== true) throw new GuildPartyRuleError('Each active Party Quest participant must reference their own qualifying attempt.');
      await parties.setQuestMemberResult(partyQuestId, Number(member.user_id), 'ACTIVE', Number(row.score), result.attemptId, client);
    }

    const finalized = await parties.listQuestMembers(partyQuestId, client);
    const activeCount = finalized.filter((member) => member.outcome === 'ACTIVE').length;
    if (activeCount < 2) {
      await parties.completePartyQuest(partyQuestId, 'FAILED', client);
      for (const member of members) await notify(client, Number(member.user_id), 'PARTY_QUEST_RESULT', 'Your party quest failed: at least two active companions were required.', { partyQuestId, status: 'FAILED' });
      await client.query('COMMIT');
      return { status: 'FAILED', shares: [] };
    }

    const shares = calculatePartyExpShares(Number(quest.exp_bounty), finalized.map((member) => ({
      userId: Number(member.user_id),
      outcome: member.outcome,
      contribution: Number(member.contribution),
    })));
    for (const share of shares) {
      const application = await guild.addGuildExp(share.userId, share.exp, share.outcome === 'ACTIVE' ? 'Party Quest active share' : 'Party Quest passive leech share', null, null, client, 'PARTY_QUEST');
      await parties.awardQuestMember(partyQuestId, share.userId, application.appliedDelta, client);
      await notify(client, share.userId, 'PARTY_QUEST_RESULT', `Your party quest is complete. The Guild recorded ${application.appliedDelta} EXP for your contribution.`, { partyQuestId, exp: application.appliedDelta, status: 'COMPLETED' });
      await maybePromoteGuildPlayer(share.userId, client);
    }
    await parties.completePartyQuest(partyQuestId, 'COMPLETED', client);
    await client.query('COMMIT');
    return { status: 'COMPLETED', shares };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}
