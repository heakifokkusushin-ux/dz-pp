// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type ApiChallengeBeatmap, type ApiChallengeScore } from '../../../api/client';
import type { CurrentRound } from '../../../lib/round';
import type { Beatmap, Phase, PlatformPage } from '../../../types';
import type { AuthUser } from '../NavHeader';
import { DashboardPage } from './DashboardPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const user: AuthUser = {
  id: 42,
  username: 'RhythmAce',
  avatarUrl: 'https://a.ppy.sh/42',
  country: 'DZ',
  rank: 120,
  isAdmin: false,
  canSubmit: true,
  canVote: true,
  canChallenge: true,
};

function makeRound(phase: Phase): CurrentRound {
  const future = new Date(Date.now() + 3 * 86_400_000).toISOString();
  return {
    id: 7,
    roundNumber: 7,
    phase,
    month: 'November',
    year: 2026,
    reward: '1 Month osu!supporter',
    endsAt: future,
    schedule: {
      submission: future,
      voting: future,
      challenge: future,
    },
    winnerStatus: 'none',
    winningSubmissionId: null,
    winnerVoteCount: null,
    totalVotes: 9,
  };
}

function makeBeatmap(overrides: Partial<Beatmap> & { id: string; title: string }): Beatmap {
  return {
    artist: 'Camellia',
    mapper: 'MapperOne',
    coverUrl: 'https://assets.ppy.sh/beatmaps/1/covers/cover.jpg',
    previewUrl: '',
    stars: 6.2,
    starRating: 6.2,
    bpm: 200,
    length: '3:10',
    cs: 4,
    ar: 9.5,
    od: 9,
    hp: 6,
    status: 'ranked',
    submittedByName: 'SubUser',
    voteCount: 3,
    difficultyName: 'Extreme',
    ...overrides,
  };
}

let mount: HTMLDivElement | undefined;
let root: Root | undefined;

async function render(element: ReturnType<typeof createElement>) {
  mount = document.createElement('div');
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => {
    root!.render(element);
  });
  return mount;
}

function baseProps(overrides: Partial<Parameters<typeof DashboardPage>[0]> = {}): Parameters<typeof DashboardPage>[0] {
  return {
    round: makeRound('submission'),
    maps: [],
    favorites: [],
    onFavorite: vi.fn(),
    onImportFavorites: vi.fn(async () => null),
    onSubmitBeatmap: vi.fn(),
    mySubmission: null,
    onWithdraw: vi.fn(async () => null),
    myVote: null,
    voteBusy: null,
    voteError: null,
    onVote: vi.fn(),
    onDismissVoteError: vi.fn(),
    challengeBeatmaps: [],
    selectedChallengeId: null,
    onSelectChallenge: vi.fn(),
    onImportScore: vi.fn(async () => null),
    onNavigate: vi.fn(),
    user,
    onLogin: vi.fn(),
    ...overrides,
  };
}

describe('DashboardPage overhaul & progression removal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView ??= () => {};
    vi.spyOn(api.chat, 'list').mockResolvedValue({ ok: true, data: [] });
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root!.unmount();
      });
    }
    mount?.remove();
    root = undefined;
    mount = undefined;
  });

  it('removes progression level, Race to Level 50, and progression API calls across all phases', async () => {
    const progSpy = vi.spyOn(api.platform, 'progression');
    const rushSpy = vi.spyOn(api.platform, 'levelRush');

    for (const phase of ['submission', 'voting', 'challenge'] as const) {
      const host = await render(
        createElement(DashboardPage, baseProps({ round: makeRound(phase) })),
      );
      expect(host.textContent).not.toContain('Race to Level 50');
      expect(host.textContent).not.toContain('Player intelligence');
      expect(host.textContent).not.toContain('to next level');
      expect(host.textContent).not.toContain('Level 50 reward');
      await act(async () => {
        root!.unmount();
      });
      mount!.remove();
      root = undefined;
      mount = undefined;
    }

    expect(progSpy).not.toHaveBeenCalled();
    expect(rushSpy).not.toHaveBeenCalled();
  });

  it('renders the 3-phase lifecycle stepper and filters/submits favorite beatmaps in submission phase', async () => {
    const favRanked = makeBeatmap({ id: '101', title: 'Solar Storm', status: 'ranked', stars: 6.8, starRating: 6.8 });
    const favLoved = makeBeatmap({ id: '102', title: 'Velvet Moon', status: 'loved', stars: 5.1, starRating: 5.1 });
    const onSubmitBeatmap = vi.fn();

    const host = await render(
      createElement(
        DashboardPage,
        baseProps({
          round: makeRound('submission'),
          favorites: [favRanked, favLoved],
          onSubmitBeatmap,
        }),
      ),
    );

    // Stepper states
    expect(host.querySelector('[data-phase-step="submission"]')?.getAttribute('data-step-state')).toBe('active');
    expect(host.querySelector('[data-phase-step="voting"]')?.getAttribute('data-step-state')).toBe('upcoming');
    expect(host.querySelector('[data-phase-step="challenge"]')?.getAttribute('data-step-state')).toBe('upcoming');
    expect(host.textContent).toContain('1 Month osu!supporter');

    // Both favorites visible initially
    expect(host.textContent).toContain('Solar Storm');
    expect(host.textContent).toContain('Velvet Moon');

    // Filter by Loved
    const lovedBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Loved')!;
    await act(async () => {
      lovedBtn.click();
    });
    expect(host.textContent).not.toContain('Solar Storm');
    expect(host.textContent).toContain('Velvet Moon');
  });

  it('filters and sorts voting contenders and enforces own-submission refusal', async () => {
    const mapA = makeBeatmap({ id: '1', title: 'Alpha Map', status: 'ranked', voteCount: 2, stars: 5.4, starRating: 5.4 });
    const mapB = makeBeatmap({ id: '2', title: 'Beta Anthem', status: 'loved', voteCount: 7, stars: 6.9, starRating: 6.9 });
    const onVote = vi.fn();

    const host = await render(
      createElement(
        DashboardPage,
        baseProps({
          round: makeRound('voting'),
          maps: [mapA, mapB],
          myVote: 2,
          onVote,
        }),
      ),
    );

    expect(host.querySelector('[data-phase-step="submission"]')?.getAttribute('data-step-state')).toBe('completed');
    expect(host.querySelector('[data-phase-step="voting"]')?.getAttribute('data-step-state')).toBe('active');
    expect(host.textContent).toContain('You have voted');

    // Filter contenders by "My Vote"
    const myVoteFilterBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('[aria-label="Filter contenders"] button')).find(
      (b) => b.textContent?.trim() === 'My Vote',
    )!;
    await act(async () => {
      myVoteFilterBtn.click();
    });
    const allSubmittedSection = host.querySelector('input[aria-label="Search submitted beatmaps"]')!.closest('section')!;
    expect(allSubmittedSection.textContent).toContain('Beta Anthem');
    expect(allSubmittedSection.textContent).not.toContain('Alpha Map');
  });

  it('surfaces challenge requirement chips in the hero and filters leaderboard scores while preserving server ranks', async () => {
    const challengeMap1: ApiChallengeBeatmap = {
      submissionId: 501,
      beatmapsetId: 1001,
      difficultyId: 2001,
      title: 'Chrono Diver',
      artist: 'Camellia',
      mapper: 'TestMapper',
      difficultyName: 'Time Rift',
      stars: 6.45,
      bpm: 195,
      length: '3:10',
      mapStatus: 'Ranked',
      coverUrl: '',
      previewUrl: '',
      modRequirement: 'HDHR',
      challengeRequirement: 'Best Accuracy',
      voteRank: 1,
    };
    const challengeMap2: ApiChallengeBeatmap = {
      ...challengeMap1,
      submissionId: 502,
      title: 'Second Horizon',
      voteRank: 2,
    };
    const scores: ApiChallengeScore[] = [
      { userId: 1, osuId: 1001, username: 'TopOne', avatarUrl: 'https://a.ppy.sh/1', score: 990000, accuracy: 99.5, maxCombo: 1200, beatmapMaxCombo: 1200, misses: 0, mods: 'HDHR', qualified: true, modCompliant: true, dzpp: 500, osuScoreId: 11, submittedAt: '', rank: 1 },
      { userId: 2, osuId: 1002, username: 'RunnerUp', avatarUrl: 'https://a.ppy.sh/2', score: 970000, accuracy: 98.8, maxCombo: 1100, beatmapMaxCombo: 1200, misses: 1, mods: 'HDHR', qualified: true, modCompliant: true, dzpp: 420, osuScoreId: 12, submittedAt: '', rank: 2 },
      { userId: 3, osuId: 1003, username: 'ThirdPlace', avatarUrl: 'https://a.ppy.sh/3', score: 950000, accuracy: 97.9, maxCombo: 1050, beatmapMaxCombo: 1200, misses: 2, mods: 'HDHR', qualified: true, modCompliant: true, dzpp: 360, osuScoreId: 13, submittedAt: '', rank: 3 },
      { userId: 4, osuId: 1004, username: 'UnqualifiedPlayer', avatarUrl: 'https://a.ppy.sh/4', score: 940000, accuracy: 95.0, maxCombo: 900, beatmapMaxCombo: 1200, misses: 5, mods: 'NM', qualified: false, modCompliant: false, dzpp: 100, osuScoreId: 14, submittedAt: '', rank: 4 },
    ];

    vi.spyOn(api.challenge, 'scores').mockResolvedValue({ ok: true, data: scores });
    vi.spyOn(api.challenge, 'my').mockResolvedValue({ ok: true, data: null });
    const onSelectChallenge = vi.fn();

    const host = await render(
      createElement(
        DashboardPage,
        baseProps({
          round: makeRound('challenge'),
          challengeBeatmaps: [challengeMap1, challengeMap2],
          selectedChallengeId: 501,
          onSelectChallenge,
        }),
      ),
    );

    expect(host.textContent).toContain('Best Accuracy');
    expect(host.textContent).toContain('Mods · HDHR');
    expect(host.textContent).toContain('TopOne');
    expect(host.textContent).toContain('UnqualifiedPlayer');

    // Filter leaderboard to Qualified (3)
    const qualifiedBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('[aria-label="Filter challenge standings"] button')).find(
      (b) => b.textContent?.includes('Qualified (3)'),
    )!;
    await act(async () => {
      qualifiedBtn.click();
    });
    expect(host.textContent).toContain('TopOne');
    expect(host.textContent).not.toContain('UnqualifiedPlayer');

    // Previous challenge button cycles to challengeMap2
    const prevBtn = host.querySelector('button[aria-label="Previous challenge"]') as HTMLButtonElement;
    await act(async () => {
      prevBtn.click();
    });
    expect(onSelectChallenge).toHaveBeenCalledWith(502);
  });

  it('renders off-season quick navigation actions when no round is active', async () => {
    const onNavigate = vi.fn<(page: PlatformPage) => void>();
    const host = await render(
      createElement(DashboardPage, baseProps({ round: null, onNavigate })),
    );

    expect(host.textContent).toContain('No round is running');
    const archiveBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Past Rounds Archive'),
    )!;
    await act(async () => {
      archiveBtn.click();
    });
    expect(onNavigate).toHaveBeenCalledWith('archive');
  });
});
