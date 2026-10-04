import type { ApiGuildExam, ApiGuildProfile, GuildQuestReward, GuildGateTemplate } from '../api/guild';
import type { ApiHunt, ApiHuntAttempt } from '../api/beatmapHunts';
import type { GuildNotification } from './guildNotifications';
import type { ApiResult } from '../api/types';
import type { DzpLedgerEntry } from '../components/platform/shop/shop.types';

export const guildDemoAvailable = import.meta.env.DEV && ['development', 'test'].includes(import.meta.env.MODE);
export const guildDemoEvent = 'osudz:guild-demo-change';
const enabledKey = 'osudz:guild-demo-enabled';
const stateKey = 'osudz:guild-demo-v1';
export const demoRanks = ['IRON', 'COPPER', 'SILVER', 'GOLD', 'PLATINUM', 'MITHRIL', 'ORICHALCUM', 'ADAMANTITE'];
const multipliers = [1, 1.4, 2, 2.8, 3.8, 5, 7, 10];
const thresholds = [0, 300, 1000, 2500, 6000, 12000, 25000, 50000];
function demoGateTemplates(): GuildGateTemplate[] {
  return demoRanks.slice(1).map((rank, index) => ({ target_rank: rank, difficulty_id: 123100 + index, title: `${rank.charAt(0)}${rank.slice(1).toLowerCase()} · The Threshold of Resolve`, enabled: true, revision: 1, min_exp: thresholds[index + 1], requirements: { minAccuracy: 98, requiredMods: ['NM'], exactMods: true } }));
}
const demoUserId = 900001;
const stamp = () => new Date().toISOString();
const future = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();
export const demoKingdoms = [
  { kingdom: 'RE_ESTIZE', display_name: 'Re-Estize Kingdom', capital: 'Re-Estize', lore: 'An old kingdom of noble houses and worn banners. Its Adventurer Guild remains an independent, respected mercenary institution.' },
  { kingdom: 'BAHARUTH', display_name: 'Baharuth Empire', capital: 'Arwintar', lore: 'The Blood Emperor rules through his Imperial Knights. Adventurers earn their keep exploring ruins and escorting caravans beyond the reach of the army.' },
  { kingdom: 'SORCERER_KINGDOM', display_name: 'The Sorcerer Kingdom', capital: 'E-Rantel', lore: 'Under Ainz Ooal Gown, the undead maintain perfect order. The reformed Guild ventures into unknown lands. Here stands the throne that summons all four kingdoms.' },
  { kingdom: 'ROBLE_HOLY_KINGDOM', display_name: 'Roble Holy Kingdom', capital: 'Holy Kingdom', lore: 'Beyond the great bay and behind the Great Wall, paladins and priests defend the realm. Adventurers answer when even their holy orders are stretched too thin.' },
].map((kingdom) => ({ ...kingdom, travel_cost_dzp: 500, travel_duration_hours: 8, cooldown_months: 2 }));

type DemoParty = { id: string; name: string; leader_user_id: number; members: Array<{ user_id: number; username: string }> };
type DemoState = {
  profile: ApiGuildProfile; hunts: ApiHunt[]; attempts: Record<string, ApiHuntAttempt[]>;
  balance: number; ledger: DzpLedgerEntry[]; exam: ApiGuildExam | null; party: DemoParty | null;
  questRewards: GuildQuestReward[];
  gateTests: GuildGateTemplate[];
  gatePasses: string[];
  notifications: GuildNotification[];
  counterNotifications?: Array<GuildNotification & { userId: number }>;
  warPhase: string; summoned: boolean; participant: boolean; warAttempts: Array<Record<string, unknown>>;
  partyQuests: Array<{ id: string; title: string; status: string; exp_bounty: number; members?: Array<{ user_id: number; username: string; outcome: string; exp_awarded: number }> }>;
};

function poster(index: number, tier: ApiHunt['tier'], title: string, bounty: number, own = false): ApiHunt {
  return {
    id: `demo-hunt-${index}`, poster: { userId: own ? demoUserId : 900010 + index, username: own ? 'Moonwarden' : ['Aster', 'Ashen', 'Vesper', 'Momon'][index % 4] },
    huntType: index % 3 === 0 ? 'BEAT_MY_SCORE' : index % 3 === 1 ? 'BEATMAP_CHALLENGE' : 'SNIPE_SCORE', status: 'ACTIVE', tier, autoTier: tier, adminTier: null,
    beatmap: { difficultyId: 123000 + index, beatmapsetId: 10000 + index, title, artist: ['The Guild Orchestra', 'Nightfall Ensemble', 'Winter Court'][index % 3], mapper: 'Guild Archivist', difficultyName: ['Hard', 'Insane', 'Extra'][index % 3], coverUrl: index % 2 ? '/guild/scenes/entrance.jpg' : '/guild/scenes/throne.jpg', previewUrl: null, stars: 3.2 + index * .4, cs: 4, ar: 9, od: 8, hp: 6, maxCombo: 1500 },
    bountyDzp: bounty, escrowedDzp: bounty, requirements: { minAccuracy: 98, requiredMods: index % 2 ? ['NM'] : ['HD', 'HR'], exactMods: true }, description: 'Demonstration contract. Scores and rewards in this hall are simulated, not verified osu! records.',
    targetScore: index % 3 === 1 ? null : { id: index, userId: 900010, username: 'Ashen', score: 850000, accuracy: 98.2, maxCombo: 1430, misses: 1, mods: index % 2 ? 'NM' : 'HDHR', pp: 220 },
    reinforceCount: 0, upgradeRequiredDzp: 0, expiresAt: future(48), publishedAt: stamp(), completedAt: null, winner: null,
  };
}

export function freshGuildDemo(): DemoState {
  const hunts = [poster(1, 'BEGINNER', 'A Night Beyond the Wall', 350), poster(2, 'BEGINNER', 'The Hollow Crown', 700), poster(3, 'BEGINNER', 'A Rival in the Rain', 500, true), poster(4, 'ADVANCED', 'Beneath the Scarlet Moon', 1200), poster(5, 'ADVANCED', 'The Silent Cathedral', 1500), poster(6, 'ELITE', 'A Vow of Silver and Steel', 2500), poster(7, 'ELITE', 'The Gatekeeper of E-Rantel', 3200), poster(8, 'LEGENDARY_MASTER', 'The Last Throne', 6000)];
  hunts.push({ ...poster(9, 'BEGINNER', 'A Contract Remembered', 750), status: 'CLAIMED', completedAt: stamp(), winner: { userId: demoUserId, username: 'Moonwarden' }, escrowedDzp: 0 });
  hunts.push({ ...poster(10, 'ELITE', 'Unsealed Oath', 1500, true), status: 'PENDING_UPGRADE', upgradeRequiredDzp: 500 });
  hunts.push({ ...poster(11, 'BEGINNER', 'The Moonlit Watch', 1100), status: 'CLAIMED', completedAt: stamp(), winner: { userId: demoUserId, username: 'Moonwarden' }, escrowedDzp: 0 });
  hunts.push(poster(12, 'BEGINNER', 'Echoes in the Old Keep', 450), poster(13, 'BEGINNER', 'The Lantern Keeper', 600), poster(14, 'BEGINNER', 'A Letter from the Border', 800));
  return {
    profile: { profile: { user_id: demoUserId, registration_status: 'ACTIVE', guild_rank: 'PLATINUM', guild_exp: 12500, attempted_hunts: 24, successful_hunts: 18, failed_hunts: 6, exam_used: false, registered_at: stamp(), adventurer_name: 'Moonwarden', onboarding_completed: true, kingdom: 'SORCERER_KINGDOM', travel_started_at: null, travel_arrives_at: null, travel_destination: null, kingdom_cooldown_until: null }, nextRank: 'MITHRIL', nextRankExp: 12000, progressPercent: 100, rankMultiplier: 3.8, demotionWarning: null, rankReview: null, badgeAsset: '/guild/badges/platinum.png', loan: null },
    gateTests: demoGateTemplates(), gatePasses: [],
    hunts, attempts: Object.fromEntries(hunts.map((hunt) => [hunt.id, [sampleAttempt(hunt, 1, 'Aster', true), sampleAttempt(hunt, 2, 'Ashen', false)]])), balance: 12000, ledger: [{ id: 'demo-ledger-1', season: 1, amountDzp: 750, transactionType: 'admin_adjustment', description: 'Demo bounty · A Contract Remembered', createdAt: stamp(), spendable: true }, { id: 'demo-opening-funds', season: 1, amountDzp: 11250, transactionType: 'admin_adjustment', description: 'Demo opening funds', createdAt: stamp(), spendable: true }],
    questRewards: [{ huntId: 'demo-hunt-9', title: 'A Contract Remembered', coverUrl: '/guild/scenes/entrance.jpg', kingdom: 'RE_ESTIZE', bountyDzp: 750, earnedAt: stamp(), claimedAt: stamp(), creditedDzp: 750 }, { huntId: 'demo-hunt-11', title: 'The Moonlit Watch', coverUrl: '/guild/scenes/throne.jpg', kingdom: 'RE_ESTIZE', bountyDzp: 1100, earnedAt: stamp(), claimedAt: null, creditedDzp: null }],
    exam: null, party: { id: 'demo-party', name: 'The Moonlit Oath', leader_user_id: demoUserId, members: [{ user_id: demoUserId, username: 'Moonwarden' }, { user_id: 900002, username: 'Aster' }, { user_id: 900003, username: 'Vesper' }] }, notifications: [], warPhase: 'MASCARA', summoned: false, participant: true, warAttempts: [], partyQuests: [],
  };
}

export function isGuildDemoActive() {
  if (!guildDemoAvailable || typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('guildDemo') === '1') sessionStorage.setItem(enabledKey, '1');
  return sessionStorage.getItem(enabledKey) === '1';
}
export function readGuildDemo(): DemoState {
  try { const value = JSON.parse(sessionStorage.getItem(stateKey) ?? 'null'); if (value?.profile?.profile && Array.isArray(value.hunts) && Array.isArray(value.ledger)) { value.questRewards ??= []; value.gateTests ??= demoGateTemplates(); value.gatePasses ??= []; return value; } } catch {}
  const state = freshGuildDemo(); saveGuildDemo(state); return state;
}
export function saveGuildDemo(state: DemoState) { sessionStorage.setItem(stateKey, JSON.stringify(state)); }
export function startGuildDemo() {
  if (!guildDemoAvailable) return;
  sessionStorage.setItem(enabledKey, '1'); saveGuildDemo(freshGuildDemo()); window.location.assign('/guild?guildDemo=1');
}
export function leaveGuildDemo() {
  sessionStorage.removeItem(enabledKey); sessionStorage.removeItem(stateKey); window.location.assign('/guild');
}
export function changeGuildDemo(scene: string, rank?: string) {
  if (!isGuildDemoActive()) return;
  const state = readGuildDemo();
  if (scene === 'reset') { saveGuildDemo(freshGuildDemo()); window.dispatchEvent(new CustomEvent(guildDemoEvent, { detail: { section: 'board' } })); return; }
  if (rank && demoRanks.includes(rank)) {
    const index = demoRanks.indexOf(rank); state.profile.profile.guild_rank = rank;
    state.profile.badgeAsset = `/guild/badges/${rank.toLowerCase()}.png`; state.profile.rankMultiplier = multipliers[index];
    state.profile.nextRank = demoRanks[index + 1] ?? null; state.profile.nextRankExp = thresholds[index + 1] ?? null; state.profile.progressPercent = index === 7 ? 100 : 45;
    state.gatePasses = [];
  }
  const identity = state.profile.profile;
  identity.travel_destination = null; identity.travel_arrives_at = null; identity.travel_started_at = null; identity.kingdom_cooldown_until = null; state.profile.demotionWarning = null;
  let section = 'board';
  if (scene === 'onboarding') { identity.onboarding_completed = false; identity.registration_status = 'UNREGISTERED'; state.exam = null; identity.exam_used = false; }
  else if (scene === 'travel') { identity.travel_destination = 'SORCERER_KINGDOM'; identity.travel_started_at = stamp(); identity.travel_arrives_at = future(8); }
  else if (scene === 'arrive') { identity.kingdom = 'SORCERER_KINGDOM'; identity.kingdom_cooldown_until = future(24 * 60); section = 'map'; }
  else if (scene === 'warning') { state.profile.demotionWarning = { startedAt: stamp(), expiresAt: future(24), targetRank: demoRanks[Math.max(0, demoRanks.indexOf(identity.guild_rank) - 1)] }; }
  else if (scene === 'promotion') { const newRank = identity.guild_rank === 'IRON' ? 'COPPER' : identity.guild_rank; state.notifications = [{ id: Date.now(), kind: 'GUILD_RANK_ADJUSTED', title: 'Your new badge awaits', body: 'Demonstration promotion', payload: { newRank }, read_at: null, created_at: stamp() }]; }
  else if (['war', 'trump', 'spectator'].includes(scene)) { state.warPhase = scene === 'trump' ? 'TRUMP' : 'MASCARA'; state.participant = scene !== 'spectator'; section = 'war'; }
  else if (scene === 'courier') {
    state.notifications = ['HUNT_TARGET_MARKED', 'LOAN_DUE_SOON', 'WAR_SUMMONS', 'PARTY_MEMBER_JOINED', 'REPORT_RESOLVED'].map((kind, index) => ({ id: Date.now() + index, kind, title: ['Hunter’s Mark', 'Treasury reminder', 'The war desk calls', 'A companion joins your party', 'Tribunal verdict'][index], body: ['Aster has placed a bounty on your score. The Hunt Ledger awaits.', 'Your loan enters repayment within 24 hours.', 'New war maps are ready at the War Desk.', 'Vesper has taken a seat at your party table.', 'Your report has been reviewed by the Guild.'][index], payload: index === 0 ? { huntId: 'demo-hunt-2' } : {}, read_at: null, created_at: stamp() }));
  }
  else if (scene === 'marked') {
    const hunt = state.hunts.find((item) => item.id === 'demo-hunt-2')!;
    hunt.status = 'ACTIVE'; hunt.huntType = 'SNIPE_SCORE'; hunt.reinforceCount = 0; hunt.expiresAt = future(48);
    hunt.targetScore = { ...hunt.targetScore!, userId: demoUserId, username: 'Moonwarden', score: 850000 };
    state.notifications.unshift({ id: Date.now(), kind: 'HUNT_TARGET_MARKED', title: 'Hunter’s Mark', body: `${hunt.poster.username} placed a ${hunt.bountyDzp} DZP bounty on your score. Reinforce your defenses with a higher qualifying score.`, payload: { huntId: hunt.id }, read_at: null, created_at: stamp() });
  }
  else if (scene === 'party') section = 'party';
  else if (scene === 'solo') { state.party = null; state.partyQuests = []; section = 'party'; }
  else if (scene === 'summons') { state.summoned = false; state.participant = true; state.warPhase = 'MASCARA'; section = 'summons'; }
  else if (scene === 'leaderboard') section = 'leaderboard';
  else if (scene === 'rewards') section = 'desk';
  else if (scene === 'gate') section = 'desk';
  else if (scene === 'administration') section = 'administration';
  else if (scene.startsWith('kingdom-')) { const kingdom = scene.slice(8); if (demoKingdoms.some((item) => item.kingdom === kingdom)) { identity.kingdom = kingdom; identity.kingdom_cooldown_until = future(24 * 60); } }
  saveGuildDemo(state); window.dispatchEvent(new CustomEvent(guildDemoEvent, { detail: { section, deskTab: scene === 'rewards' ? 'quests' : scene === 'gate' ? 'gate' : undefined } }));
}

const success = <T,>(data: T): ApiResult<T> => ({ ok: true, data });
const rejected = (error: string): ApiResult<never> => ({ ok: false, kind: 'http', status: 400, error });
function record(state: DemoState, amount: number, description: string) {
  state.balance += amount; state.ledger.unshift({ id: crypto.randomUUID(), season: 1, amountDzp: amount, transactionType: 'admin_adjustment', description: `Demo · ${description}`, createdAt: stamp(), spendable: true });
}

export async function handleGuildDemo(method: string, path: string, body?: unknown): Promise<ApiResult<unknown>> {
  if (!isGuildDemoActive()) return rejected('Guild demo is disabled.');
  const state = readGuildDemo(); const input = (body ?? {}) as Record<string, unknown>;
  const pathname = path.split('?')[0]; const segments = pathname.split('/').filter(Boolean);
  let result: ApiResult<unknown> = rejected('This action is unavailable in the Guild-only demo. No live API request was sent.');
  const identity = state.profile.profile;
  if (method === 'GET') {
    if (pathname === '/auth/me') result = success({ id: demoUserId, osuId: 900001, username: 'Mocker', country: 'DZ', avatarUrl: '', globalRank: 12000, isAdmin: false, canVote: false, canSubmit: false, canChallenge: false });
    else if (pathname === '/guild/profile') result = success(state.profile);
    else if (pathname === '/guild/gate-test') {
      const nextRank = demoRanks[demoRanks.indexOf(identity.guild_rank) + 1] ?? null;
      const gate = state.gateTests.find((test) => test.target_rank === nextRank);
      result = success({ currentRank: identity.guild_rank, nextRank, exp: identity.guild_exp, requiredExp: gate?.min_exp ?? null, progressionSatisfied: true, progressionReason: 'Demo Guild achievements fulfilled. Real eligibility is computed by the server.', passed: Boolean(gate && state.gatePasses.includes(`${identity.guild_rank}:${gate.target_rank}:${gate.revision}`)), inTransit: Boolean(identity.travel_destination), gates: state.gateTests });
    }
    else if (pathname === '/admin/guild/gate-tests') result = success(state.gateTests);
    else if (pathname === '/admin/guild/hunts') result = success(state.hunts.filter((hunt) => ['ACTIVE', 'PENDING_UPGRADE'].includes(hunt.status)).map((hunt) => ({ ...hunt, title: hunt.beatmap.title, stars: hunt.beatmap.stars })));
    else if (pathname === '/admin/guild/rank-rules') result = success(demoRanks.map((rank, index) => ({ rank, rank_order: index + 1, min_exp: thresholds[index], gate_requirements: {} })));
    else if (pathname.startsWith('/admin/guild/')) result = success([]);
    else if (pathname === '/guild/quests') result = success(state.questRewards);
    else if (pathname === '/guild/leaderboard') result = success([
      { userId: 900002, username: 'Aster', adventurerName: 'Aster of the North', kingdom: identity.kingdom, rank: 'MITHRIL', badgeAsset: '/guild/badges/mithril.png', exp: 24600, dzpGained: 8400, questsTakenDown: 31, questsAttempted: 40, successRate: 77.5 },
      { userId: demoUserId, username: 'Mocker', adventurerName: identity.adventurer_name, kingdom: identity.kingdom, rank: identity.guild_rank, badgeAsset: state.profile.badgeAsset, exp: identity.guild_exp, dzpGained: state.questRewards.reduce((sum, quest) => sum + (quest.creditedDzp ?? 0), 0), questsTakenDown: identity.successful_hunts, questsAttempted: identity.attempted_hunts, successRate: identity.attempted_hunts ? identity.successful_hunts / identity.attempted_hunts * 100 : 0 },
      { userId: 900003, username: 'Vesper', adventurerName: 'The Quiet Flame', kingdom: identity.kingdom, rank: 'GOLD', badgeAsset: '/guild/badges/gold.png', exp: 7800, dzpGained: 3800, questsTakenDown: 12, questsAttempted: 20, successRate: 60 },
    ].sort((first, second) => second.exp - first.exp));
    else if (pathname === '/guild/kingdoms') result = success(demoKingdoms);
    else if (pathname === '/guild/notifications') result = success(state.notifications);
    else if (pathname === '/guild/exam') result = success(state.exam);
    else if (pathname === '/beatmap-hunts/target-scores') result = success([{ osuScoreId: 123456, score: 850000, accuracy: 98.5, maxCombo: 1450, misses: 1, mods: 'NM', pp: 240, rank: 'A', endedAt: stamp() }]);
    else if (pathname === '/beatmap-hunts' || pathname === '/beatmap-hunts/claimed' || pathname === '/beatmap-hunts/mine') {
      if (identity.travel_destination) result = rejected('The quest board is sealed during travel.');
      else result = success(state.hunts.filter((hunt) => pathname.endsWith('/mine') ? hunt.poster.userId === demoUserId && ['ACTIVE', 'PENDING_UPGRADE'].includes(hunt.status) : hunt.status === (pathname.endsWith('/claimed') ? 'CLAIMED' : 'ACTIVE')));
    } else if (segments[0] === 'beatmap-hunts' && segments.length === 2) {
      const hunt = state.hunts.find((item) => item.id === segments[1]); result = hunt ? success({ hunt, leaderboard: state.attempts[hunt.id] ?? [], myHistory: (state.attempts[hunt.id] ?? []).filter((attempt) => attempt.user_id === demoUserId) }) : rejected('Demo hunt not found.');
    } else if (pathname === '/dzp/history') result = success(state.ledger);
    else if (pathname.startsWith('/shop/profile')) result = success({ userId: demoUserId, equipped: [] });
    else if (pathname === '/guild/party') result = success({ party: state.party, templates: [{ id: 'demo-party-template', title: 'The Watchers of the Northern Gate', exp_bounty: 2000 }], quests: state.partyQuests });
    else if (pathname === '/guild/war') result = success(demoWar(state));
    else if (pathname.endsWith('/summons')) result = success(state.summoned ? { cycle_id: 'demo-war', user_id: demoUserId } : null);
    else if (['/rounds/current', '/votes/my', '/guild/exam'].includes(pathname)) result = success(null);
    else if (pathname === '/settings') result = success({});
    else if (['/submissions', '/submissions/mine', '/challenge/beatmaps', '/favorites', '/rankings', '/rounds'].includes(pathname)) result = success([]);
  } else if (segments[0] === 'admin' && segments[1] === 'guild' && segments[2] === 'gate-tests' && method === 'PUT') {
    const gate = state.gateTests.find((test) => test.target_rank === segments[3]);
    const difficulty = Number(input.difficultyId);
    const requirements = input.requirements as Record<string, unknown> | undefined;
    const chosen = Object.keys(requirements ?? {}).filter((key) => ['minAccuracy', 'maxMisses', 'minCombo', 'minScore', 'minPp', 'fullCombo'].includes(key));
    const challenge = chosen[0]; const value = requirements?.[challenge];
    const validChallenge = chosen.length === 1 && (challenge === 'fullCombo' ? value === true : typeof value === 'number' && Number.isFinite(value) && value >= 0 && (challenge !== 'minAccuracy' || value <= 100));
    const mods = requirements?.requiredMods;
    const validMods = Array.isArray(mods) && mods.length > 0 && mods.every((mod) => ['NM', 'FM', 'HD', 'HR', 'DT', 'NC', 'HT', 'EZ', 'FL', 'SD', 'PF', 'NF', 'SO'].includes(String(mod))) && (!mods.some((mod) => ['NM', 'FM'].includes(String(mod))) || mods.length === 1);
    if (!gate || !Number.isSafeInteger(difficulty) || difficulty <= 0 || !validChallenge || !validMods) result = rejected('Configure one valid challenge and mod requirement with a positive difficulty ID.');
    else { gate.difficulty_id = difficulty; gate.requirements = { [challenge]: value, requiredMods: mods, exactMods: true }; gate.enabled = input.enabled === true; gate.revision++; gate.title = `${gate.target_rank} · Official demo beatmap #${difficulty}`; result = success({ ok: true }); }
  } else if (segments[0] === 'guild') {
    if (pathname === '/guild/gate-test/import') {
      const index = demoRanks.indexOf(identity.guild_rank);
      const next = demoRanks[index + 1];
      const gate = state.gateTests.find((test) => test.target_rank === next);
      const passKey = `${identity.guild_rank}:${next}:${gate?.revision}`;
      const score = String(input.score ?? '').match(/^(?:https:\/\/osu\.ppy\.sh\/scores\/(?:osu\/)?)?(\d+)\/?$/);
      if (!identity.onboarding_completed || identity.travel_destination || !gate?.enabled || gate.min_exp == null || identity.guild_exp < gate.min_exp || state.gatePasses.includes(passKey) || !score || !Number.isSafeInteger(Number(score[1])) || Number(score[1]) <= 0) result = rejected('The current Gate Test is locked, already passed, or the score ID is invalid.');
      else {
        state.gatePasses.push(passKey);
        if (next === 'ADAMANTITE') state.profile.rankReview = { id: 'demo-tribunal', requestedRank: next, status: 'PENDING_REVIEW', requestedAt: stamp() };
        else { identity.guild_rank = next; state.profile.nextRank = demoRanks[index + 2] ?? null; state.profile.nextRankExp = thresholds[index + 2] ?? null; state.profile.rankMultiplier = multipliers[index + 1]; state.profile.badgeAsset = `/guild/badges/${next.toLowerCase()}.png`; state.profile.progressPercent = Math.max(0, Math.min(100, (identity.guild_exp - thresholds[index + 1]) / (thresholds[index + 2] - thresholds[index + 1]) * 100)); state.notifications.push({ id: Date.now(), kind: 'GUILD_RANK_ADJUSTED', title: 'Gate Test passed', body: `Rise, ${next} Adventurer! Your trial is complete.`, payload: { newRank: next }, read_at: null, created_at: stamp() }); }
        result = success({ ok: true, rank: identity.guild_rank, reviewPending: next === 'ADAMANTITE', simulated: true });
      }
    } else
    if (segments[1] === 'quests' && segments[3] === 'claim') {
      const reward = state.questRewards.find((quest) => quest.huntId === segments[2]);
      if (!reward || reward.claimedAt) result = rejected('This quest has no unclaimed reward for you.');
      else {
        const loan = state.profile.loan;
        const repayment = loan && new Date(loan.dueAt).getTime() <= Date.now() ? Math.min(loan.remainingDzp, Math.floor(reward.bountyDzp * loan.installmentPercent / 100)) : 0;
        reward.claimedAt = stamp(); reward.creditedDzp = reward.bountyDzp - repayment;
        record(state, reward.creditedDzp, `Claimed bounty · ${reward.title}`);
        if (loan && repayment) { loan.remainingDzp -= repayment; if (!loan.remainingDzp) state.profile.loan = null; }
        result = success({ bountyDzp: reward.bountyDzp, creditedDzp: reward.creditedDzp, repaymentDzp: repayment });
      }
    } else if (pathname === '/guild/onboarding') {
      const name = String(input.adventurerName ?? '').trim();
      if (identity.onboarding_completed) result = rejected('Your permanent identity is already registered.');
      else if (!/^[A-Za-z0-9 _'-]{2,32}$/.test(name) || !demoKingdoms.some((item) => item.kingdom === input.kingdom)) result = rejected('Choose a valid identity and kingdom.');
      else { identity.adventurer_name = name; identity.kingdom = String(input.kingdom); identity.onboarding_completed = true; identity.registration_status = 'ACTIVE'; identity.guild_rank = 'IRON'; identity.guild_exp = 0; state.profile.badgeAsset = '/guild/badges/iron.png'; state.profile.rankMultiplier = 1; state.profile.nextRank = 'COPPER'; state.profile.nextRankExp = 1000; state.profile.progressPercent = 0; if (input.path === 'EXAM') state.exam = demoExam(); result = success({ ok: true }); }
    } else if (pathname === '/guild/travel') {
      const destination = demoKingdoms.find((item) => item.kingdom === input.kingdom);
      if (!destination || destination.kingdom === identity.kingdom || identity.travel_destination || identity.kingdom_cooldown_until && new Date(identity.kingdom_cooldown_until).getTime() > Date.now()) result = rejected('Migration is unavailable.');
      else if (state.balance < destination.travel_cost_dzp) result = rejected('Not enough demo DZP.');
      else { record(state, -500, 'Kingdom travel'); identity.travel_destination = destination.kingdom; identity.travel_started_at = stamp(); identity.travel_arrives_at = future(8); result = success({ ok: true }); }
    } else if (pathname === '/guild/exam/start') {
      if (identity.exam_used || state.exam) result = rejected('This one-time exam is already used.');
      else { state.exam = demoExam(); identity.exam_used = true; result = success(state.exam); }
    } else if (pathname === '/guild/exam/import') {
      if (!state.exam || state.exam.status !== 'IN_PROGRESS') result = rejected('No active exam.');
      else { state.exam.highest_cleared_test = Math.min(6, state.exam.highest_cleared_test + 1); state.exam.current_test_number = Math.min(6, state.exam.highest_cleared_test + 1); if (state.exam.currentTemplate) state.exam.currentTemplate.test_number = state.exam.current_test_number; result = success({ ok: true, simulated: true }); }
    } else if (pathname === '/guild/exam/cashout') {
      if (!state.exam || state.exam.status !== 'IN_PROGRESS') result = rejected('No active exam.');
      else { state.exam.status = 'COMPLETED'; state.exam.assigned_rank = demoRanks[state.exam.highest_cleared_test]; identity.guild_rank = state.exam.assigned_rank; identity.exam_used = true; state.profile.badgeAsset = `/guild/badges/${identity.guild_rank.toLowerCase()}.png`; state.profile.rankMultiplier = multipliers[demoRanks.indexOf(identity.guild_rank)]; result = success({ ok: true }); }
    } else if (pathname === '/guild/notifications/read-all') { state.notifications.forEach((item) => { item.read_at ??= stamp(); }); result = success({ ok: true }); }
    else if (segments[1] === 'notifications' && segments[3] === 'read') { const notification = state.notifications.find((item) => item.id === Number(segments[2])); if (notification) notification.read_at = stamp(); result = success({ ok: true }); }
    else if (pathname === '/guild/parties') { state.party = { id: 'demo-party', name: String(input.name), leader_user_id: demoUserId, members: [{ user_id: demoUserId, username: identity.adventurer_name ?? 'Moonwarden' }, { user_id: 900002, username: 'Aster' }] }; result = success(state.party); }
    else if (segments[1] === 'parties' && segments[3] === 'join') {
      if (state.party) result = rejected('Already in a demo party.');
      else if (segments[2] !== 'demo-party') result = rejected('Use the sample Party ID: demo-party.');
      else { state.party = { id: 'demo-party', name: 'The Moonlit Oath', leader_user_id: 900002, members: [{ user_id: 900002, username: 'Aster' }, { user_id: demoUserId, username: identity.adventurer_name ?? 'Moonwarden' }] }; result = success(state.party); }
    }
    else if (segments[1] === 'parties' && segments[3] === 'quests') { if (state.partyQuests.some((quest) => quest.status === 'ACCEPTED')) result = rejected('Your party already has an active quest.'); else { state.partyQuests.push({ id: 'demo-party-quest', title: 'The Watchers of the Northern Gate', status: 'ACCEPTED', exp_bounty: 2000, members: state.party?.members.map((member) => ({ ...member, outcome: 'LEECH', exp_awarded: 0 })) }); result = success({ ok: true }); } }
    else if (segments[1] === 'party-quests' && segments[3] === 'resolve') {
      const quest = state.partyQuests.find((item) => item.id === segments[2]);
      if (!quest || quest.status !== 'ACCEPTED') result = rejected('No active demo Party Quest.');
      else {
        const submitted = input.results as Array<{ userId: number; outcome: string; attemptId: string | null }>;
        const active = submitted.filter((member) => member.outcome === 'ACTIVE' && member.attemptId);
        if (active.length < 2) result = rejected('At least two qualifying members are required.');
        else { const total = Math.round(quest.exp_bounty * 1.25); const passive = (quest.members?.length ?? 0) - active.length; const activePool = total - passive * Math.floor(total * .05); const activeShare = Math.floor(activePool / active.length); const remainder = activePool - activeShare * active.length; quest.status = 'COMPLETED'; quest.members = quest.members?.map((member) => ({ ...member, outcome: active.some((candidate) => candidate.userId === member.user_id) ? 'ACTIVE' : 'LEECH', exp_awarded: active.some((candidate) => candidate.userId === member.user_id) ? activeShare + (active.findIndex((candidate) => candidate.userId === member.user_id) < remainder ? 1 : 0) : Math.floor(total * .05) })); identity.guild_exp += quest.members?.find((member) => member.user_id === demoUserId)?.exp_awarded ?? 0; result = success({ status: 'COMPLETED', simulated: true }); }
      }
    }
    else if (segments[1] === 'war') {
      if (!state.participant) result = rejected('Spectators cannot submit war scores.');
      else if (segments[3] === 'summons') { state.summoned = true; result = success({ costDzp: 0, durationHours: 0 }); }
      else if (segments[3] === 'trump' && state.warPhase === 'TRUMP') result = success({ ok: true, simulated: true });
      else if (segments[3] === 'quests' && ['import', 'load'].includes(segments[5])) {
        if (state.warPhase !== 'MASCARA' || (!state.summoned && identity.kingdom !== 'SORCERER_KINGDOM')) result = rejected('Use the War Summons before entering a Throne Quest.');
        else { state.warAttempts = state.warAttempts.filter((attempt) => attempt.quest_id !== segments[4]); state.warAttempts.push({ id: crypto.randomUUID(), quest_id: segments[4], user_id: demoUserId, username: identity.adventurer_name, score: 990000, accuracy: 99.2, max_combo: 1500, misses: 0, mods: 'NM', category: 'QUALIFIED', placement: 1, war_score: 10500 }); result = success({ ok: true, simulated: true }); }
      }
    }
  } else if (segments[0] === 'beatmap-hunts') {
    if (pathname === '/beatmap-hunts' && method === 'POST') {
      const bounty = Number(input.bountyDzp);
      if (!Number.isFinite(bounty) || bounty < 100 || bounty > state.balance) result = rejected('Bounty must be at least 100 and within your demo balance.');
      else { const hunt = poster(Date.now(), 'BEGINNER', `New contract #${input.difficultyId}`, bounty, true); hunt.huntType = input.huntType as ApiHunt['huntType']; hunt.requirements = input.requirements as Record<string, unknown>; hunt.description = String(input.description ?? ''); hunt.beatmap.difficultyId = Number(input.difficultyId); state.hunts.unshift(hunt); record(state, -bounty, 'Hunt bounty escrow'); result = success(hunt); }
    } else if (segments[1] === 'attempts' && segments[3] === 'report') result = success({ ok: true });
    else {
      const hunt = state.hunts.find((item) => item.id === segments[1]);
      if (!hunt) result = rejected('Demo contract not found.');
      else if (!['ACTIVE', 'PENDING_UPGRADE'].includes(hunt.status)) result = rejected('Completed demo contracts are immutable.');
      else if (segments[2] === 'cancel') { if (hunt.poster.userId !== demoUserId) result = rejected('Only the poster can cancel.'); else { hunt.status = 'CANCELLED'; record(state, hunt.escrowedDzp, 'Escrow refunded'); hunt.escrowedDzp = 0; result = success({ ok: true }); } }
      else if (segments[2] === 'upgrade') {
        if (hunt.poster.userId !== demoUserId || hunt.status !== 'PENDING_UPGRADE') result = rejected('No upgrade is available.');
        else if (segments[3] === 'pay' && state.balance < hunt.upgradeRequiredDzp) result = rejected('Not enough demo DZP.');
        else { if (segments[3] === 'loan') state.profile.loan = { id: 'demo-loan', remainingDzp: hunt.upgradeRequiredDzp, dueAt: future(24 * 30), installmentPercent: 25 }; else record(state, -hunt.upgradeRequiredDzp, 'Tier upgrade'); hunt.status = 'ACTIVE'; hunt.upgradeRequiredDzp = 0; result = success({ ok: true }); }
      } else if (segments[2] === 'upgrade-target') {
        if (hunt.status !== 'ACTIVE' || new Date(hunt.expiresAt).getTime() <= Date.now() || hunt.targetScore?.userId !== demoUserId || hunt.huntType === 'BEATMAP_CHALLENGE') result = rejected('Only the target of an active Hunt can reinforce it.');
        else {
          hunt.targetScore.score += 10000; hunt.targetScore.id = Date.now(); hunt.reinforceCount = (hunt.reinforceCount ?? 0) + 1;
          const recipients = new Set([hunt.poster.userId, ...(state.attempts[hunt.id] ?? []).filter((entry) => !entry.deleted_at).map((entry) => entry.user_id)]);
          recipients.delete(demoUserId);
          state.counterNotifications ??= [];
          for (const recipient of recipients) state.counterNotifications.push({ id: Date.now() + recipient, userId: recipient, kind: 'HUNT_TARGET_REINFORCED', title: 'The Target Has Reinforced Their Defenses!', body: `Moonwarden raised the target to ${hunt.targetScore.score.toLocaleString()}.`, payload: { huntId: hunt.id, reinforceCount: hunt.reinforceCount }, created_at: stamp(), read_at: null });
          result = success(hunt);
        }
      } else if (segments[2] === 'import' && hunt.huntType !== 'BEATMAP_CHALLENGE' && hunt.targetScore?.userId === demoUserId) result = rejected('You cannot claim your own bounty. Reinforce the target instead.');
      else if (segments[2] === 'import') {
        const attempt: ApiHuntAttempt = { id: crypto.randomUUID(), hunt_id: hunt.id, user_id: demoUserId, username: identity.adventurer_name ?? 'Moonwarden', avatar_url: null, osu_score_id: Date.now(), score: 990000, accuracy: 99.1, max_combo: 1500, misses: 0, mods: Array.isArray(hunt.requirements.requiredMods) ? hunt.requirements.requiredMods.join('') : 'NM', pp: 250, passed: true, qualifies: true, failure_reason: null, penalty_reason: null, guild_exp_delta: 200, final_placement: null, deleted_at: null, submitted_at: stamp() };
        state.attempts[hunt.id] = [attempt, ...(state.attempts[hunt.id] ?? [])]; identity.guild_exp += 200;
        if (hunt.huntType !== 'BEATMAP_CHALLENGE') { hunt.status = 'CLAIMED'; hunt.winner = { userId: demoUserId, username: attempt.username }; hunt.completedAt = stamp(); state.questRewards.push({ huntId: hunt.id, title: hunt.beatmap.title, coverUrl: hunt.beatmap.coverUrl, kingdom: identity.kingdom ?? 'RE_ESTIZE', bountyDzp: hunt.bountyDzp, earnedAt: stamp(), claimedAt: null, creditedDzp: null }); hunt.escrowedDzp = 0; identity.successful_hunts++; }
        identity.attempted_hunts++;
        result = success({ ok: true, simulated: true });
      } else if (method === 'DELETE' && segments[2] === 'attempts') { const attempt = state.attempts[hunt.id]?.find((item) => item.id === segments[3] && item.user_id === demoUserId); if (attempt) { attempt.deleted_at = stamp(); result = success({ ok: true }); } }
    }
  }
  if (result.ok && method !== 'GET') saveGuildDemo(state);
  if (result.ok && pathname === '/guild/gate-test/import') window.dispatchEvent(new CustomEvent(guildDemoEvent));
  return structuredClone(result);
}

function demoExam(): ApiGuildExam {
  return { id: 'demo-exam', user_id: demoUserId, current_test_number: 1, highest_cleared_test: 0, started_at: stamp(), expires_at: future(24), status: 'IN_PROGRESS', assigned_rank: null, reward_dzp: 0, currentTemplate: { test_number: 1, difficulty_id: 123001, requirements: { minAccuracy: 98, requiredMods: ['NM'] }, reward_rank: 'COPPER', reward_dzp: 100 } };
}
function sampleAttempt(hunt: ApiHunt, index: number, username: string, qualifies: boolean): ApiHuntAttempt {
  return { id: `demo-attempt-${hunt.id}-${index}`, hunt_id: hunt.id, user_id: 900002 + index, username, avatar_url: null, osu_score_id: 123450 + index, score: qualifies ? 980000 : 750000, accuracy: qualifies ? 99.2 : 95.4, max_combo: qualifies ? 1500 : 1100, misses: qualifies ? 0 : 6, mods: Array.isArray(hunt.requirements.requiredMods) ? hunt.requirements.requiredMods.join('') : 'NM', pp: qualifies ? 250 : 180, passed: true, qualifies, failure_reason: qualifies ? null : 'Below the contract accuracy requirement', penalty_reason: null, guild_exp_delta: qualifies ? 200 : 0, final_placement: null, deleted_at: null, submitted_at: stamp() };
}
function demoWar(state: DemoState) {
  const names = ['Moonwarden', 'Aster', 'Vesper', 'Momon', 'Ashen', 'Cinder', 'Rook', 'Seraph', 'Nero', 'Iris', 'Thorn', 'Vale'];
  const participants = names.map((username, index) => ({ user_id: index === 0 ? demoUserId : 900002 + index, username, kingdom: demoKingdoms[Math.floor(index / 3)].kingdom, roster_rank: index % 3 + 1, guild_rank: index === 0 ? state.profile.profile.guild_rank : demoRanks[7 - index % 4] }));
  const leaderboard = participants.map((player, index) => ({ ...player, quests_played: index === 0 ? state.warAttempts.length : 10 - index % 5, quests_qualified: index === 0 ? state.warAttempts.length : 9 - index % 5, total_war_score: index === 0 ? state.warAttempts.length * 10500 : 62500 - index * 3700 })).sort((first, second) => second.total_war_score - first.total_war_score);
  return { cycle: { id: 'demo-war', phase: state.warPhase, starts_at: stamp(), ends_at: future(9 * 24), supporter_months: 1 }, participants, leaderboard, viewerIsParticipant: state.participant, viewerSummonsActive: state.summoned, attempts: state.warAttempts, quests: Array.from({ length: 10 }, (_, index) => ({ id: `demo-war-quest-${index + 1}`, quest_number: index + 1, difficulty_id: 123001 + index, mod_requirement: 'NM', challenge_requirement: { minAccuracy: 98 }, source: index < 8 ? 'TRUMP_CARD' : 'VIP', kingdom: index < 8 ? demoKingdoms[Math.floor(index / 2)].kingdom : null })) };
}
