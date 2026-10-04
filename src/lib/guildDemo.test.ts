import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeGuildDemo, freshGuildDemo, handleGuildDemo, isGuildDemoActive, readGuildDemo, saveGuildDemo } from './guildDemo';
import { get, send } from '../api/clientCore';

describe('isolated Guild sandbox', () => {
  it('reinforces the marked target without awarding a bounty or EXP', async () => {
    changeGuildDemo('marked');
    const before = readGuildDemo();
    expect((await handleGuildDemo('POST', '/beatmap-hunts/demo-hunt-2/import', { score: '123' })).ok).toBe(false);
    expect(await handleGuildDemo('POST', '/beatmap-hunts/demo-hunt-2/upgrade-target')).toMatchObject({ ok: true, data: { reinforceCount: 1, targetScore: { score: 860000 } } });
    const after = readGuildDemo();
    expect(after.balance).toBe(before.balance);
    expect(after.profile.profile.guild_exp).toBe(before.profile.profile.guild_exp);
    expect(after.hunts.find((hunt) => hunt.id === 'demo-hunt-2')?.status).toBe('ACTIVE');
    expect(after.counterNotifications).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'HUNT_TARGET_REINFORCED', userId: 900012 })]));
    expect(after.counterNotifications?.some((item) => item.userId === 900001)).toBe(false);
  });
  it('opens all Courier seals without writing to the live server', async () => {
    changeGuildDemo('courier');
    expect(readGuildDemo().notifications).toHaveLength(5);
    expect((await handleGuildDemo('POST', '/guild/notifications/read-all')).ok).toBe(true);
    expect(readGuildDemo().notifications.every((item) => item.read_at)).toBe(true);
  });
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) });
    vi.stubGlobal('window', { location: { search: '?guildDemo=1' }, dispatchEvent: vi.fn() });
    saveGuildDemo(freshGuildDemo());
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('provides a non-admin Algerian mock account without platform write privileges', async () => {
    const result = await handleGuildDemo('GET', '/auth/me');
    expect(result).toMatchObject({ ok: true, data: { username: 'Mocker', country: 'DZ', isAdmin: false, canVote: false, canSubmit: false } });
  });
  it('persists activation while state navigation removes the query string', () => {
    expect(isGuildDemoActive()).toBe(true);
    window.location.search = '';
    expect(isGuildDemoActive()).toBe(true);
  });
  it('never sends demo reads or unrelated writes to the live API', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect((await get('/guild/profile')).ok).toBe(true);
    expect(await send('POST', '/votes', { submissionId: 1 })).toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('allows isolated Gate administration without making Mocker a real admin', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect((await get('/admin/guild/gate-tests')).ok).toBe(true);
    expect((await send('PUT', '/admin/guild/gate-tests/MITHRIL', { difficultyId: 54321, enabled: true, requirements: { minAccuracy: 99, requiredMods: ['HD', 'HR'] } })).ok).toBe(true);
    expect(readGuildDemo().gateTests.find((gate) => gate.target_rank === 'MITHRIL')).toMatchObject({ difficulty_id: 54321, revision: 2 });
    expect(await handleGuildDemo('GET', '/auth/me')).toMatchObject({ ok: true, data: { isAdmin: false } });
    expect((await send('POST', '/admin/users/1/ban')).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('promotes one adjacent rank through a Gate Test without awarding EXP or currency', async () => {
    const before = readGuildDemo();
    expect(await handleGuildDemo('POST', '/guild/gate-test/import', { score: '123' })).toMatchObject({ ok: true, data: { rank: 'MITHRIL', reviewPending: false } });
    expect(readGuildDemo().profile.profile.guild_exp).toBe(before.profile.profile.guild_exp);
    expect(readGuildDemo().balance).toBe(before.balance);
    expect(readGuildDemo().profile.profile.guild_rank).toBe('MITHRIL');
    expect((await handleGuildDemo('POST', '/guild/gate-test/import', { score: '124' })).ok).toBe(false);
    expect(readGuildDemo().notifications).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'GUILD_RANK_ADJUSTED' })]));
  });
  it('blocks unpublished tests and travel-time test imports', async () => {
    const state = readGuildDemo(); state.gateTests.find((gate) => gate.target_rank === 'MITHRIL')!.enabled = false; saveGuildDemo(state);
    expect((await handleGuildDemo('POST', '/guild/gate-test/import', { score: '123' })).ok).toBe(false);
    state.gateTests.find((gate) => gate.target_rank === 'MITHRIL')!.enabled = true; saveGuildDemo(state); changeGuildDemo('travel');
    expect((await handleGuildDemo('POST', '/guild/gate-test/import', { score: '123' })).ok).toBe(false);
  });
  it('keeps Adamantite behind the Tribunal after its Gate Test', async () => {
    changeGuildDemo('gate', 'ORICHALCUM');
    const state = readGuildDemo(); state.profile.profile.guild_exp = 50000; saveGuildDemo(state);
    expect(await handleGuildDemo('POST', '/guild/gate-test/import', { score: '123' })).toMatchObject({ ok: true, data: { rank: 'ORICHALCUM', reviewPending: true } });
    expect(readGuildDemo().profile.rankReview?.status).toBe('PENDING_REVIEW');
    expect((await handleGuildDemo('POST', '/guild/gate-test/import', { score: '124' })).ok).toBe(false);
  });
  it('loads pending owned posters and sealed archives separately', async () => {
    const owned = await handleGuildDemo('GET', '/beatmap-hunts/mine');
    expect(owned).toMatchObject({ ok: true });
    if (owned.ok) expect(owned.data).toEqual(expect.arrayContaining([expect.objectContaining({ status: 'PENDING_UPGRADE' })]));
    const archive = await handleGuildDemo('GET', '/beatmap-hunts/claimed');
    if (archive.ok) expect(archive.data).toEqual(expect.arrayContaining([expect.objectContaining({ status: 'CLAIMED' })]));
  });
  it('refuses all mutations of a completed demo contract', async () => {
    const before = readGuildDemo();
    expect((await handleGuildDemo('POST', '/beatmap-hunts/demo-hunt-9/import', { score: '123' })).ok).toBe(false);
    expect((await handleGuildDemo('POST', '/beatmap-hunts/demo-hunt-9/cancel')).ok).toBe(false);
    expect(readGuildDemo()).toEqual(before);
  });
  it('renders enough beginner posters for multiple board rows', async () => {
    expect(readGuildDemo().hunts.filter((hunt) => hunt.tier === 'BEGINNER' && hunt.status === 'ACTIVE')).toHaveLength(6);
  });
  it('claims a sealed bounty once without modifying the completed archive', async () => {
    const before = readGuildDemo();
    expect(await handleGuildDemo('POST', '/guild/quests/demo-hunt-11/claim')).toMatchObject({ ok: true, data: { creditedDzp: 1100 } });
    expect(readGuildDemo().balance).toBe(13100);
    expect(readGuildDemo().hunts).toEqual(before.hunts);
    expect((await handleGuildDemo('POST', '/guild/quests/demo-hunt-11/claim')).ok).toBe(false);
    expect((await handleGuildDemo('POST', '/guild/quests/demo-hunt-9/claim')).ok).toBe(false);
    expect(readGuildDemo().balance).toBe(13100);
  });
  it('defers simulated target payouts until the adventurer visits the desk', async () => {
    await handleGuildDemo('POST', '/beatmap-hunts/demo-hunt-2/import', { score: '123' });
    expect(readGuildDemo().balance).toBe(12000);
    expect(readGuildDemo().questRewards).toEqual(expect.arrayContaining([expect.objectContaining({ huntId: 'demo-hunt-2', claimedAt: null })]));
    await handleGuildDemo('POST', '/guild/quests/demo-hunt-2/claim');
    expect(readGuildDemo().balance).toBe(12700);
  });
  it('repays a due loan once and exposes net quest income in the kingdom standings', async () => {
    const state = readGuildDemo();
    state.profile.loan = { id: 'loan', remainingDzp: 500, installmentPercent: 25, dueAt: new Date(0).toISOString() };
    saveGuildDemo(state);
    expect(await handleGuildDemo('POST', '/guild/quests/demo-hunt-11/claim')).toMatchObject({ ok: true, data: { creditedDzp: 825, repaymentDzp: 275 } });
    expect(readGuildDemo().balance).toBe(12825);
    expect(readGuildDemo().profile.loan?.remainingDzp).toBe(225);
    const standings = await handleGuildDemo('GET', '/guild/leaderboard');
    if (!standings.ok) throw new Error(standings.error);
    expect(standings.data).toEqual(expect.arrayContaining([expect.objectContaining({ username: 'Mocker', dzpGained: 1575, successRate: 75 })]));
  });
  it('escrows a bounty and refunds a cancellation exactly once', async () => {
    const created = await handleGuildDemo('POST', '/beatmap-hunts', { difficultyId: 123, huntType: 'BEATMAP_CHALLENGE', bountyDzp: 100, requirements: { minAccuracy: 98, requiredMods: ['NM'] } });
    if (!created.ok) throw new Error(created.error);
    const hunt = created.data as { id: string };
    expect(readGuildDemo().balance).toBe(11900);
    expect((await handleGuildDemo('POST', `/beatmap-hunts/${hunt.id}/cancel`)).ok).toBe(true);
    expect(readGuildDemo().balance).toBe(12000);
    expect((await handleGuildDemo('POST', `/beatmap-hunts/${hunt.id}/cancel`)).ok).toBe(false);
    expect(readGuildDemo().balance).toBe(12000);
  });
  it('applies travel cost once, then locks the board', async () => {
    expect((await handleGuildDemo('POST', '/guild/travel', { kingdom: 'BAHARUTH' })).ok).toBe(true);
    expect(readGuildDemo().balance).toBe(11500);
    expect((await handleGuildDemo('GET', '/beatmap-hunts')).ok).toBe(false);
    expect((await handleGuildDemo('POST', '/guild/travel', { kingdom: 'SORCERER_KINGDOM' })).ok).toBe(false);
  });
  it('keeps spectator scores read-only and requires a summons for participants', async () => {
    changeGuildDemo('kingdom-RE_ESTIZE');
    changeGuildDemo('spectator');
    expect((await handleGuildDemo('POST', '/guild/war/demo-war/quests/demo-war-quest-1/import', { score: '123' })).ok).toBe(false);
    changeGuildDemo('war');
    expect((await handleGuildDemo('POST', '/guild/war/demo-war/quests/demo-war-quest-1/load')).ok).toBe(false);
    await handleGuildDemo('POST', '/guild/war/demo-war/summons');
    expect((await handleGuildDemo('POST', '/guild/war/demo-war/quests/demo-war-quest-1/load')).ok).toBe(true);
    expect(readGuildDemo().warAttempts).toHaveLength(1);
    expect(readGuildDemo().balance).toBe(12000);
  });
  it('will not overwrite a permanent identity without resetting the onboarding scenario', async () => {
    expect((await handleGuildDemo('POST', '/guild/onboarding', { adventurerName: 'NewName', kingdom: 'BAHARUTH', path: 'IRON' })).ok).toBe(false);
    changeGuildDemo('onboarding');
    expect((await handleGuildDemo('POST', '/guild/onboarding', { adventurerName: 'NewName', kingdom: 'BAHARUTH', path: 'IRON' })).ok).toBe(true);
    expect(readGuildDemo().profile.profile).toMatchObject({ adventurer_name: 'NewName', guild_rank: 'IRON', kingdom: 'BAHARUTH' });
  });
  it('preserves the full party bonus after rounding and marks passive shares', async () => {
    await handleGuildDemo('POST', '/guild/parties/demo-party/quests', { templateId: 'demo-party-template' });
    await handleGuildDemo('POST', '/guild/party-quests/demo-party-quest/resolve', { results: [{ userId: 900001, outcome: 'ACTIVE', attemptId: 'demo-1' }, { userId: 900002, outcome: 'ACTIVE', attemptId: 'demo-2' }, { userId: 900003, outcome: 'LEECH', attemptId: null }] });
    const quest = readGuildDemo().partyQuests[0];
    expect(quest.status).toBe('COMPLETED');
    expect(quest.members?.reduce((total, member) => total + member.exp_awarded, 0)).toBe(2500);
    expect(quest.members?.find((member) => member.user_id === 900003)).toMatchObject({ outcome: 'LEECH', exp_awarded: 125 });
  });
});
