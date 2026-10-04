import { get, send } from './clientCore';
import type { GuildNotification } from '../lib/guildNotifications';
import type { ApiResult } from './types';

export interface ApiGuildProfile {
  profile: {
    user_id: number;
    registration_status: 'UNREGISTERED' | 'ACTIVE';
    guild_rank: string;
    guild_exp: number;
    attempted_hunts: number;
    successful_hunts: number;
    failed_hunts: number;
    exam_used: boolean;
    registered_at: string | null;
    adventurer_name: string | null;
    onboarding_completed: boolean;
    kingdom: string | null;
    travel_started_at: string | null;
    travel_arrives_at: string | null;
    travel_destination: string | null;
    kingdom_cooldown_until: string | null;
  };
  nextRank: string | null;
  nextRankExp: number | null;
  progressPercent: number | null;
  rankMultiplier: number;
  demotionWarning: { startedAt: string; expiresAt: string; targetRank: string | null } | null;
  rankReview: { id: string; requestedRank: string; status: string; requestedAt: string } | null;
  badgeAsset: string;
  loan: { id: string; remainingDzp: number; dueAt: string; installmentPercent: number } | null;
}

export interface ApiGuildExam {
  id: string;
  user_id: number;
  current_test_number: number;
  highest_cleared_test: number;
  started_at: string;
  expires_at: string;
  status: string;
  assigned_rank: string | null;
  reward_dzp: number;
  currentTemplate?: {
    test_number: number;
    difficulty_id: number;
    requirements: Record<string, unknown>;
    reward_rank: string | null;
    reward_dzp: number;
  } | null;
}

export const guildApi = {
  gateTest: () => get<GuildGateStatus>('/guild/gate-test'),
  importGateTest: (score: string) => send<{ ok: boolean; rank: string; reviewPending: boolean }>('POST', '/guild/gate-test/import', { score }),
  questRewards: () => get<GuildQuestReward[]>('/guild/quests'),
  claimQuest: (huntId: string) => send<{ bountyDzp: number; creditedDzp: number; repaymentDzp: number }>('POST', '/guild/quests/' + huntId + '/claim'),
  leaderboard: () => get<KingdomStanding[]>('/guild/leaderboard'),
  profile: () => get<ApiGuildProfile>('/guild/profile'),
  registerIron: () => send<{ user_id: number; guild_rank: string }>('POST', '/guild/register/iron'),
  notifications: () => get<GuildNotification[]>('/guild/notifications'),
  readAllNotifications: () => send<{ ok: boolean }>('POST', '/guild/notifications/read-all'),
  readNotification: (id: number) => send<{ ok: boolean }>('POST', '/guild/notifications/' + id + '/read'),
  exam: () => get<ApiGuildExam | null>('/guild/exam'),
  startExam: () => send<{ id: string; startedAt: string; expiresAt: string; currentTestNumber: number; highestClearedTest: number }>('POST', '/guild/exam/start'),
  importExamScore: (score: string) => send<Record<string, unknown>>('POST', '/guild/exam/import', { score }),
  cashOutExam: () => send<Record<string, unknown>>('POST', '/guild/exam/cashout'),
  kingdoms: () => get<Array<{ kingdom: string; display_name: string; capital: string; lore: string; travel_cost_dzp: number; travel_duration_hours: number; cooldown_months: number }>>('/guild/kingdoms'),
  onboarding: (adventurerName: string, kingdom: string, path: 'IRON' | 'EXAM') => send<Record<string, unknown>>('POST', '/guild/onboarding', { adventurerName, kingdom, path }),
  travel: (kingdom: string) => send<Record<string, unknown>>('POST', '/guild/travel', { kingdom }),
  kingdom: (kingdom: string) => get<Record<string, unknown>>('/guild/kingdom/' + kingdom),
  war: () => get<any>('/guild/war'),
  importWarScore: (cycleId: string, questId: string, score: string) => send<{ ok: boolean; category: string }>('POST', '/guild/war/' + cycleId + '/quests/' + questId + '/import', { score }),
  loadWarScore: (cycleId: string, questId: string) => send<{ ok: boolean; category: string }>('POST', '/guild/war/' + cycleId + '/quests/' + questId + '/load'),
  submitTrump: (cycleId: string, body: Record<string, unknown>) => send<any>('POST', '/guild/war/' + cycleId + '/trump', body),
  submitVipWarMap: (cycleId: string, body: Record<string, unknown>) => send<any>('POST', '/guild/war/' + cycleId + '/vip-maps', body),
  useWarSummons: (cycleId: string) => send<any>('POST', '/guild/war/' + cycleId + '/summons'),
  warSummons: (cycleId: string) => get<any>('/guild/war/' + cycleId + '/summons'),
  party: () => get<any>('/guild/party'),
  createParty: (name: string) => send<any>('POST', '/guild/parties', { name }),
  joinParty: (partyId: string) => send<any>('POST', '/guild/parties/' + partyId + '/join'),
  leaveParty: () => send<any>('POST', '/guild/party/leave'),
  decidePartyJoinRequest: (partyId: string, requestId: string, decision: 'ACCEPTED' | 'REJECTED') => send<any>('POST', '/guild/parties/' + partyId + '/join-requests/' + requestId + '/decision', { decision }),
  requestPartyExpulsionReview: (partyId: string, targetUserId: number, cause: string) => send<any>('POST', '/guild/parties/' + partyId + '/expulsion-review', { targetUserId, cause }),
  providePartyExpulsionReviewDetails: (reviewId: string, details: string) => send<any>('POST', '/guild/party/expulsion-reviews/' + reviewId + '/details', { details }),
  openPartyExpulsionMeeting: (partyId: string, targetUserId: number) => send<any>('POST', '/guild/parties/' + partyId + '/expulsion-meetings', { targetUserId }),
  votePartyExpulsion: (meetingId: string, choice: 'EXPEL' | 'KEEP' | 'NOT_MY_BUSINESS') => send<any>('POST', '/guild/party/expulsion-meetings/' + meetingId + '/vote', { choice }),
  resolvePartyExpulsion: (meetingId: string) => send<any>('POST', '/guild/party/expulsion-meetings/' + meetingId + '/resolve'),
  votePartyLeadership: (electionId: string, candidateUserId: number) => send<any>('POST', '/guild/party/leadership-elections/' + electionId + '/vote', { candidateUserId }),
  resolvePartyLeadership: (electionId: string) => send<any>('POST', '/guild/party/leadership-elections/' + electionId + '/resolve'),
  acceptPartyQuest: (partyId: string, templateId: string) => send<any>('POST', '/guild/parties/' + partyId + '/quests', { templateId }),
  resolvePartyQuest: (questId: string, results: Array<{ userId: number; outcome: 'ACTIVE' | 'LEECH'; attemptId: string | null }>) => send<{ status: string }>('POST', '/guild/party-quests/' + questId + '/resolve', { results }),
};

export type { ApiResult };

export interface GuildQuestReward {
  huntId: string;
  title: string;
  coverUrl: string | null;
  kingdom: string;
  bountyDzp: number;
  earnedAt: string;
  claimedAt: string | null;
  creditedDzp: number | null;
}

export interface KingdomStanding {
  userId: number;
  username: string;
  adventurerName: string;
  kingdom: string;
  rank: string;
  badgeAsset: string;
  exp: number;
  dzpGained: number;
  questsTakenDown: number;
  questsAttempted: number;
  successRate: number;
}

export interface GuildGateTemplate {
  target_rank: string;
  difficulty_id: number | null;
  title: string;
  requirements: Record<string, unknown>;
  enabled: boolean;
  revision: number;
  min_exp: number | null;
}

export interface GuildGateStatus {
  currentRank: string;
  nextRank: string | null;
  exp: number;
  requiredExp: number | null;
  progressionSatisfied: boolean;
  progressionReason: string;
  passed: boolean;
  inTransit: boolean;
  gates: GuildGateTemplate[];
}
