import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Beatmap, Phase, PlatformPage } from '../../../types';
import { ApiChallengeBeatmap, ApiChallengeScore, ApiSubmission } from '../../../api/client';
import type { ApiWinterUpdate } from '../../../api/types';
import { api } from '../../../api/client';
import { CurrentRound, formatDeadline, isBallotOpen, roundLabel, useCountdown } from '../../../lib/round';
import { BeatmapCardPlatform } from '../BeatmapCardPlatform';
import { AuthUser } from '../NavHeader';
import { ChallengeChat } from '../ChallengeChat';
import { ChallengeLeaderboard, MyChallengeScore } from './DashboardChallengePanels';
import {
  FavoriteBeatmapsSection,
  SubmissionRequirements,
  SubmissionStatusBand,
  YourSubmission,
} from './DashboardSubmissionPanels';
import { DashboardChallengeHero } from './DashboardChallengeHero';
import {
  Trophy, Crown, Upload, ChevronRight,
  CheckCircle2, AlertCircle, Clock, LogIn, X, Ban, Search, SlidersHorizontal, Scale, Archive, BarChart3,
} from 'lucide-react';

// ── INLINE LOGIN NUDGE ────────────────────────────────────────────────────────

function LoginNudge({ message, onLogin }: { message: string; onLogin?: () => void }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <div className="flex items-center gap-3 bg-amber-400/8 border border-amber-400/20 rounded-xl px-4 py-3 mb-6">
      <LogIn className="w-4 h-4 text-amber-400 flex-shrink-0" />
      <p className="text-xs text-amber-400/80 flex-1">{message}</p>
      <button
        type="button"
        onClick={onLogin}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black rounded-lg transition-all flex-shrink-0"
      >
        Login with osu!
      </button>
      <button type="button" onClick={() => setDismissed(true)} className="text-slate-600 hover:text-slate-400 transition-colors flex-shrink-0">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function WinterUpdatesPanel({ updates, onOpen }: { updates: ApiWinterUpdate[]; onOpen: () => void }) {
  return (
    <section className="mb-6 rounded-2xl border border-cyan-300/15 bg-[#091522]/90 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.24em] text-cyan-200/70">Separate event updates</p><h2 className="mt-1 text-sm font-black text-white">osu!Winter updates</h2></div><button type="button" onClick={onOpen} className="rounded-lg border border-cyan-200/20 px-3 py-2 text-[10px] font-bold text-cyan-100 hover:bg-cyan-200/5">Open osu!Winter</button></div>
      <div className="mt-3 space-y-2">{updates.slice(0,3).map((update) => <article key={update.id} className="border-l border-cyan-200/30 pl-3"><p className="whitespace-pre-wrap text-[11px] leading-5 text-slate-300">{update.content}</p><time className="mt-0.5 block text-[9px] text-slate-600">{new Date(update.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Algiers', dateStyle: 'medium', timeStyle: 'short' })}</time></article>)}{updates.length === 0 && <p className="text-[11px] text-slate-500">No Winter updates have been posted yet.</p>}</div>
    </section>
  );
}

// ── ROUND HEADER ─────────────────────────────────────────────────────────────

const PHASE_ORDER: readonly Phase[] = ['submission', 'voting', 'challenge'];

const roundMeta: Record<Phase, { label: string; stepTitle: string; color: string; border: string; badgeBg: string; bar: string; desc: string }> = {
  submission: {
    label: 'SUBMISSION PHASE',
    stepTitle: '1. Submissions',
    color: 'text-amber-400',
    border: 'border-amber-400/30',
    badgeBg: 'bg-amber-400/10',
    bar: 'bg-amber-400',
    desc: 'Submit the beatmap you want as this month\'s community challenge. The community votes to decide the winner.',
  },
  voting: {
    label: 'VOTING PHASE',
    stepTitle: '2. Community Vote',
    color: 'text-blue-400',
    border: 'border-blue-400/30',
    badgeBg: 'bg-blue-400/10',
    bar: 'bg-blue-500',
    desc: 'Cast your vote for the beatmap you want as the monthly challenge. Eligible players get one vote each.',
  },
  challenge: {
    label: 'CHALLENGE PHASE',
    stepTitle: '3. Monthly Challenge',
    color: 'text-cyan-300',
    border: 'border-cyan-400/30',
    badgeBg: 'bg-cyan-400/10',
    bar: 'bg-cyan-400',
    desc: 'Submit your best score to qualify and compete for the monthly bounty.',
  },
};

function RoundHeader({
  round,
  countdown,
  approvedCount,
  challengeMapCount,
  hasSubmitted,
  hasVoted,
  myRank,
}: {
  round: CurrentRound;
  countdown: string;
  approvedCount: number;
  challengeMapCount: number;
  hasSubmitted: boolean;
  hasVoted: boolean;
  myRank: number | null;
}) {
  const cfg = roundMeta[round.phase];
  // Same rule as the nav badge and the vote page: a closed ballot has nothing left to
  // count down to, and the phase alone cannot tell you the ballot is closed.
  const frozen = round.phase === 'voting' && !isBallotOpen(round);
  const activeIdx = PHASE_ORDER.indexOf(round.phase);

  const stepDetail = (step: Phase): string => {
    if (step === 'submission') {
      return hasSubmitted
        ? `Your entry is in · ${approvedCount} approved`
        : `${approvedCount} approved for voting`;
    }
    if (step === 'voting') {
      if (hasVoted) return 'Your vote is recorded';
      if (round.phase === 'voting' && frozen) return 'Ballot closed';
      return `${approvedCount} contender${approvedCount === 1 ? '' : 's'}`;
    }
    if (myRank && myRank > 0) return `Placed #${myRank} on current map`;
    return challengeMapCount > 0
      ? `${challengeMapCount} challenge map${challengeMapCount === 1 ? '' : 's'}`
      : 'Winner becomes the challenge';
  };

  return (
    <section
      aria-label="Round lifecycle"
      className="mb-8 overflow-hidden rounded-2xl border border-slate-800/90 bg-[#09111f] shadow-[0_18px_50px_rgba(0,0,0,0.22)]"
    >
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-5 flex-wrap">
        <div>
          <div className="flex items-center gap-3 mb-2 flex-wrap">
            <span className={`inline-flex items-center gap-1.5 rounded-full border ${cfg.border} ${cfg.badgeBg} px-3 py-1 text-[10px] font-black tracking-widest uppercase font-mono ${cfg.color}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${cfg.bar}`} />
              {cfg.label}
            </span>
            <span className="text-xs font-bold text-slate-300 font-mono">{roundLabel(round)}</span>
            {/* The bounty is the challenge prize, so it belongs where the round is
                introduced rather than only on the challenge hero — a player deciding
                whether to enter is the one who wants to know it. */}
            {round.reward && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                  <Trophy className="w-3 h-3" />
                  {round.reward}
                </span>
              </>
            )}
          </div>
          <p className="text-sm text-slate-400 max-w-2xl leading-relaxed">{cfg.desc}</p>
        </div>
        <div className="flex-shrink-0 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2.5 text-right min-w-[8.5rem]">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1 text-right font-mono">
            {frozen ? 'Ballot' : 'Ends in'}
          </div>
          <div className={`text-2xl font-black font-mono tabular-nums ${frozen ? 'text-slate-400' : cfg.color}`}>
            {frozen ? 'closed' : countdown}
          </div>
        </div>
      </div>

        {/* 3-Phase Round Lifecycle Stepper */}
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {PHASE_ORDER.map((step, index) => {
            const meta = roundMeta[step];
            const isCurrent = index === activeIdx;
            const isDone = index < activeIdx;
            const stateLabel = isCurrent ? 'Active' : isDone ? 'Completed' : 'Upcoming';
            return (
              <div
                key={step}
                data-phase-step={step}
                data-step-state={stateLabel.toLowerCase()}
                className={`rounded-xl border px-3 py-2.5 transition-colors ${
                  isCurrent
                    ? `${meta.border} bg-slate-900/90`
                    : isDone
                      ? 'border-emerald-500/20 bg-slate-950/50'
                      : 'border-slate-800/70 bg-slate-950/35 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-black ${isCurrent ? 'text-white' : 'text-slate-300'}`}>
                    {meta.stepTitle}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-black uppercase tracking-wider ${
                      isCurrent
                        ? `${meta.badgeBg} ${meta.color}`
                        : isDone
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-slate-900 text-slate-500'
                    }`}
                  >
                    {stateLabel}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] font-medium text-slate-400">{stepDetail(step)}</p>
                <p className="mt-1 font-mono text-[10px] text-slate-500">
                  {isDone ? 'Closed' : 'Deadline'} · {formatDeadline(round.schedule[step])}
                </p>
              </div>
            );
          })}
        </div>
      </div>
      <div className={`h-1 w-full ${cfg.bar} opacity-60`} />
    </section>
  );
}

// ── MY CHALLENGE SCORE ───────────────────────────────────────────────────────
//
// Replaces a card that was entirely fabricated — an invented username, rank, score
// and a hardcoded "you need 0 misses to qualify" line that had nothing to do with the
// round's actual requirement.
//
// The score is read from osu! rather than typed in: the player's play on a public
// beatmap is public data, so there is nothing for them to assert and nothing to
// dispute. Importing again picks up a better play.

interface DashboardPageProps {
  round: CurrentRound | null;
  /** Approved submissions in the open round. Empty until an admin approves one. */
  maps: Beatmap[];
  /** The caller's favorites, both sources, server-held (A4). Empty when signed out. */
  favorites: Beatmap[];
  /** Takes the map, not its id: favoriting addresses the osu! beatmap (A4). */
  onFavorite: (map: Beatmap) => void;
  /** Imports the osu! profile favourites (A5). Resolves to an error message, or null. */
  onImportFavorites: () => Promise<string | null>;
  /**
   * "Submit" on a favorite card. Carries the beatmap, where this used to be onNavigate('submit')
   * and carried nothing — so the player landed on an empty URL box and had to find it again.
   */
  onSubmitBeatmap: (map: Beatmap) => void;
  /** The signed-in user's own entry, whatever its review status. */
  mySubmission: ApiSubmission | null;
  /** Resolves to an error message, or null once the entry is withdrawn. */
  onWithdraw: (submissionId: number) => Promise<string | null>;
  /** Submission id the caller voted for in the open round, or null. Server-held. */
  myVote: number | null;
  /** Beatmap id whose cast or retract is in flight. */
  voteBusy: string | null;
  voteError: string | null;
  onVote: (id: string) => void;
  onDismissVoteError: () => void;
  /** All challenge beatmaps for the open round, in vote-rank order. */
  challengeBeatmaps: ApiChallengeBeatmap[];
  /** The submission id of the currently selected challenge beatmap. */
  selectedChallengeId: number | null;
  onSelectChallenge: (id: number) => void;
  /** Imports the caller's osu! score for a specific challenge beatmap. */
  onImportScore: (osuScoreId: number, submissionId: number) => Promise<string | null>;
  onNavigate: (page: PlatformPage) => void;
  user: AuthUser | null;
  onLogin?: () => void;
}

function NoActiveRound({ onNavigate }: { onNavigate: (page: PlatformPage) => void }) {
  return (
    <div className="bg-[#0d1526] border border-slate-800 rounded-2xl px-6 py-14 sm:px-10 text-center shadow-[0_18px_50px_rgba(0,0,0,0.2)]">
      <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-5">
        <Clock className="w-7 h-7 text-amber-400/80" />
      </div>
      <p className="text-lg text-white font-black mb-1.5">No round is running</p>
      <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
        The next monthly round has not been opened yet. Submissions, voting, and the challenge
        leaderboard all appear here once it starts.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('archive')}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2.5 text-xs font-black text-slate-950 transition-colors"
        >
          <Archive className="w-4 h-4" />
          Past Rounds Archive
        </button>
        <button
          type="button"
          onClick={() => onNavigate('rankings')}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-200 hover:text-white transition-colors"
        >
          <BarChart3 className="w-4 h-4 text-amber-400" />
          DZPP Rankings
        </button>
        <button
          type="button"
          onClick={() => onNavigate('search')}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-200 hover:text-white transition-colors"
        >
          <Search className="w-4 h-4 text-sky-400" />
          Beatmap Search
        </button>
      </div>
    </div>
  );
}

type VotingFilterMode = 'all' | 'voted' | 'ranked' | 'loved';
type VotingSortKey = 'votes' | 'stars-desc' | 'stars-asc' | 'title';

export function DashboardPage({
  round,
  maps,
  favorites,
  onFavorite,
  onImportFavorites,
  onSubmitBeatmap,
  mySubmission,
  onWithdraw,
  myVote,
  voteBusy,
  voteError,
  onVote,
  onDismissVoteError,
  challengeBeatmaps,
  selectedChallengeId,
  onSelectChallenge,
  onImportScore,
  onNavigate,
  user,
  onLogin,
}: DashboardPageProps) {
  // One ticking countdown for the page, called before the early return below so
  // Challenge leaderboard state belongs to the selected challenge beatmap.
  const [challengeScores, setChallengeScores] = useState<ApiChallengeScore[]>([]);
  const [challengeLoaded, setChallengeLoaded] = useState(false);
  const [myScore, setMyScore] = useState<ApiChallengeScore | null>(null);
  const [winterUpdates, setWinterUpdates] = useState<ApiWinterUpdate[]>([]);
  const loadScoresRequestRef = useRef(0);

  const loadScores = useCallback(async (submissionId: number) => {
    const requestId = ++loadScoresRequestRef.current;
    setChallengeLoaded(false);

    const [scores, mine] = await Promise.all([
      api.challenge.scores(submissionId),
      api.challenge.my(submissionId),
    ]);

    // A player can move between challenge beatmaps before the previous requests
    // finish. Only the latest selection is allowed to update the dashboard.
    if (requestId !== loadScoresRequestRef.current) return;

    setChallengeScores(scores.ok ? scores.data : []);
    setChallengeLoaded(true);
    setMyScore(mine.ok ? mine.data : null);
  }, []);

  useEffect(() => {
    if (selectedChallengeId !== null && round?.phase === 'challenge') {
      void loadScores(selectedChallengeId);
    } else {
      setChallengeScores([]);
      setChallengeLoaded(false);
      setMyScore(null);
    }
  }, [selectedChallengeId, round?.phase, loadScores]);

  useEffect(() => {
    let live = true;
    void api.winter.updates().then((result) => {
      if (live && result.ok) setWinterUpdates(result.data.updates);
    });
    return () => { live = false; };
  }, []);

  /**
   * Wraps onImportScore so the leaderboard reloads immediately after a successful
   * import without waiting for a full App refresh. The global refresh still runs
   * (via App.handleImportScore) to keep vote counts and other state in sync.
   */
  const handleImportScore = useCallback(
    async (osuScoreId: number, submissionId: number): Promise<string | null> => {
      const error = await onImportScore(osuScoreId, submissionId);
      if (error === null) {
        // Reload the leaderboard for the beatmap the score was just imported for.
        await loadScores(submissionId);
      }
      return error;
    },
    [onImportScore, loadScores]
  );
  // the hook order never changes. Both the header and the challenge hero use it.
  const countdown = useCountdown(round?.endsAt);

  // The vote lives on the server. This page used to keep its own useState for it,
  // which reset on every mount and never agreed with the vote page.
  const canVote = user?.canVote ?? false;
  // The ballot closes on winnerStatus while the phase is still 'voting', so every
  // vote surface below asks this rather than reading the phase.
  const ballotOpen = isBallotOpen(round);
  const myMapId = myVote === null ? null : String(myVote);
  const votedMap = myMapId === null ? null : maps.find((b) => b.id === myMapId) ?? null;
  const ownMapId = mySubmission === null ? null : String(mySubmission.id);

  /**
   * Why this entry cannot be voted for, or undefined when it can. The closed ballot
   * comes first: it is the one refusal that applies to everybody, including the
   * retraction of a vote already cast.
   */
  const refusal = (id: string): string | undefined => {
    if (!ballotOpen) return 'Voting has closed for this round';
    if (!canVote) return 'Your account is not eligible to vote in this round';
    if (id === ownMapId) return 'You cannot vote for your own submission';
    return undefined;
  };

  // Null whenever nothing is approved yet, so every use below is guarded.
  const leadingMap: Beatmap | null = maps.length
    ? maps.reduce((best, m) => ((m.voteCount ?? 0) > (best.voteCount ?? 0) ? m : best))
    : null;

  /**
   * The entry the server recorded, not the one leading a live count. Once the ballot
   * closes the two can differ — a vote retracted before the freeze, an entry rejected
   * after winning — and the recorded one is the fact. Null while a tie is unresolved,
   * or when the winner is no longer among the approved entries this page was given.
   */
  const recordedWinner: Beatmap | null =
    round?.winningSubmissionId == null
      ? null
      : maps.find((m) => m.id === String(round.winningSubmissionId)) ?? null;

  /**
   * The panel beside "Your Vote": the live leader while the ballot is open, the
   * recorded winner and its frozen count once it is closed, and an honest line while
   * a tie is unresolved. One derivation so the heading, the count and the card cannot
   * disagree about which of those three the round is in.
   */
  const standing: { label: string; map: Beatmap | null; votes: number | null; empty: string } =
    ballotOpen
      ? {
          label: 'Currently Leading',
          map: leadingMap,
          votes: leadingMap?.voteCount ?? null,
          empty: 'Nothing has been approved for voting yet.',
        }
      : round?.winnerStatus === 'tiebreak'
        ? {
            label: 'Tied at the top',
            map: null,
            votes: round.winnerVoteCount,
            empty: 'Voting ended level. An administrator picks the winner.',
          }
        : {
            label: 'Winner pending approval',
            map: recordedWinner,
            votes: round?.winnerVoteCount ?? null,
            empty: 'Voting is closed. No winning entry is on record for this round.',
          };
  // Aliased so the vote callback below closes over a narrowed const rather than
  // re-reading standing.map, which narrowing does not follow into a closure.
  const topEntry = standing.map;

  /**
   * The caller's own score. Preferred from the leaderboard, because that copy carries
   * the rank the server computed; GET /challenge/my has no rank to give, since a rank
   * only exists relative to the other plays.
   */
  const myRow =
    (user === null ? null : challengeScores.find((s) => s.userId === user.id) ?? null) ?? myScore;

  const selectedBeatmap =
    challengeBeatmaps.find((b) => b.submissionId === selectedChallengeId) ?? null;

  const [voteQuery, setVoteQuery] = useState('');
  const [voteFilter, setVoteFilter] = useState<VotingFilterMode>('all');
  const [voteSort, setVoteSort] = useState<VotingSortKey>('votes');

  const maxVotes = useMemo(
    () => Math.max(1, ...maps.map((m) => m.voteCount ?? 0)),
    [maps],
  );

  const totalCastVotes = useMemo(
    () => round?.totalVotes ?? maps.reduce((sum, m) => sum + (m.voteCount ?? 0), 0),
    [round?.totalVotes, maps],
  );

  const filteredVotingMaps = useMemo(() => {
    const q = voteQuery.trim().toLowerCase();
    const list = maps.filter((m) => {
      const st = m.status.toLowerCase();
      if (voteFilter === 'voted' && m.id !== myMapId) return false;
      if (voteFilter === 'ranked' && st !== 'ranked' && st !== 'approved') return false;
      if (voteFilter === 'loved' && st !== 'loved') return false;
      if (q) {
        const hay = `${m.title} ${m.artist} ${m.mapper} ${m.submittedByName ?? ''} ${m.difficultyName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (voteSort === 'title') return a.title.localeCompare(b.title);
      const starsA = a.starRating ?? a.stars;
      const starsB = b.starRating ?? b.stars;
      if (voteSort === 'stars-desc') return starsB - starsA;
      if (voteSort === 'stars-asc') return starsA - starsB;
      return (b.voteCount ?? 0) - (a.voteCount ?? 0) || a.title.localeCompare(b.title);
    });
  }, [maps, voteQuery, voteFilter, voteSort, myMapId]);

  if (!round) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-8 pb-16">
        <NoActiveRound onNavigate={onNavigate} />
        <WinterUpdatesPanel updates={winterUpdates} onOpen={() => onNavigate('winter')} />
      </div>
    );
  }

  const phase = round.phase;

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 pb-16">
      <RoundHeader
        round={round}
        countdown={countdown}
        approvedCount={maps.length}
        challengeMapCount={challengeBeatmaps.length}
        hasSubmitted={mySubmission !== null}
        hasVoted={myVote !== null}
        myRank={myRow?.rank ?? null}
      />
      <WinterUpdatesPanel updates={winterUpdates} onOpen={() => onNavigate('winter')} />

      {/* ── SUBMISSION PHASE ──────────────────────────────────────────── */}
      {phase === 'submission' && (
        <div className="space-y-8">
          {!user && (
            <LoginNudge
              message="Login with your osu! account to submit a beatmap for this round."
              onLogin={onLogin}
            />
          )}

          <SubmissionStatusBand round={round} approvedCount={maps.length} countdown={countdown} />

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)] gap-6 items-stretch">
            {user ? (
              <YourSubmission
                submission={mySubmission}
                onWithdraw={onWithdraw}
                onNavigate={onNavigate}
              />
            ) : (
              <div className="relative overflow-hidden bg-gradient-to-br from-amber-400/10 via-[#0d1526] to-[#0d1526] border border-amber-400/20 rounded-2xl p-6 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-[10px] uppercase tracking-widest font-mono text-amber-400/80 mb-1">This month&apos;s challenge</p>
                  <h2 className="text-xl font-black text-white mb-2">Have a beatmap to propose?</h2>
                  <p className="text-sm text-slate-400 max-w-lg leading-relaxed">
                    Submit a Ranked, Loved, or Approved beatmap. Players vote for their favourite — the winner becomes the monthly challenge.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={onLogin}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm rounded-xl transition-all"
                  >
                    <LogIn className="w-4 h-4" />
                    Login to Submit
                  </button>
                </div>
              </div>
            )}

            <SubmissionRequirements onNavigate={onNavigate} />
          </div>

          {/* Favorites */}
          <FavoriteBeatmapsSection
            favorites={favorites}
            hasUser={Boolean(user)}
            onFavorite={onFavorite}
            onSubmitBeatmap={onSubmitBeatmap}
            onImportFavorites={onImportFavorites}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {/* ── VOTING PHASE ──────────────────────────────────────────────── */}
      {phase === 'voting' && (
        <div className="space-y-8">
          {!user && (
            <LoginNudge
              message="Login with your osu! account to cast your vote for this round."
              onLogin={onLogin}
            />
          )}

          {voteError && (
            <div className="flex items-start gap-2.5 bg-rose-500/10 border border-rose-500/25 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-px" />
              <p className="text-xs text-rose-300 flex-1">{voteError}</p>
              <button
                type="button"
                onClick={onDismissVoteError}
                className="opacity-60 hover:opacity-100 transition-opacity flex-shrink-0"
              >
                <X className="w-3.5 h-3.5 text-rose-300" />
              </button>
            </div>
          )}

          {/* My vote + leading */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* My vote */}
            <div className="bg-[#0d1526] border border-slate-800/80 rounded-2xl p-5">
              <p className="text-[10px] uppercase tracking-widest text-slate-600 font-mono mb-4">My Vote</p>
              {!user ? (
                <div className="text-center py-8">
                  <div className="w-16 h-16 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-4">
                    <LogIn className="w-7 h-7 text-slate-700" />
                  </div>
                  <p className="text-white font-bold mb-1">Login to vote</p>
                  <p className="text-sm text-slate-500 mb-5">
                    Eligible players get one vote per round.
                  </p>
                  <button
                    type="button"
                    onClick={onLogin}
                    className="px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm rounded-xl transition-all"
                  >
                    Login with osu!
                  </button>
                </div>
              ) : !canVote ? (
                <div className="text-center py-8">
                  <div className="w-16 h-16 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-4">
                    <Ban className="w-7 h-7 text-slate-700" />
                  </div>
                  <p className="text-white font-bold mb-1">Your account cannot vote in this round.</p>
                  <p className="text-sm text-slate-500">
                    Eligibility comes from your osu! profile country, read when you log in, and can
                    be granted or withdrawn per player by an administrator.
                  </p>
                </div>
              ) : votedMap ? (
                <>
                  <p className="text-xs text-emerald-400 font-bold mb-4 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    {ballotOpen ? 'You have voted' : 'Your vote is locked in'}
                  </p>
                  {/* Retracting is a write too, so it goes through the same refusal —
                      the server stops honouring it the moment the ballot closes. */}
                  <BeatmapCardPlatform
                    beatmap={votedMap}
                    voted
                    showVoteButton
                    onVote={() => onVote(votedMap.id)}
                    voteBusy={voteBusy === votedMap.id}
                    voteDisabled={refusal(votedMap.id) !== undefined}
                    voteDisabledReason={refusal(votedMap.id)}
                  />
                </>
              ) : !ballotOpen ? (
                <div className="text-center py-8">
                  <div className="w-16 h-16 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-4">
                    <Trophy className="w-7 h-7 text-slate-700" />
                  </div>
                  <p className="text-white font-bold mb-1">Voting has closed</p>
                  <p className="text-sm text-slate-500">
                    You did not vote in this round. The result is with the administrators now.
                  </p>
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="w-16 h-16 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-4">
                    <Trophy className="w-7 h-7 text-slate-700" />
                  </div>
                  <p className="text-white font-bold mb-1">Your vote is waiting</p>
                  <p className="text-sm text-slate-500 mb-5">
                    Pick the beatmap you want as this month's challenge.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('vote')}
                    className="px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm rounded-xl transition-all"
                  >
                    Vote Now
                  </button>
                </div>
              )}
            </div>

            {/* Currently leading */}
            <div className="bg-[#0d1526] border border-amber-400/25 rounded-2xl p-5 relative overflow-hidden">
              <div className="absolute top-3 right-3 opacity-5">
                <Crown className="w-20 h-20 text-amber-400" />
              </div>
              <div className="flex items-center gap-2 mb-4">
                <Crown className="w-4 h-4 text-amber-400" />
                <p className="text-[10px] uppercase tracking-widest text-amber-400/80 font-mono font-bold">{standing.label}</p>
                {standing.votes !== null && (
                  <span className="ml-auto text-[10px] font-mono text-slate-600">{standing.votes} votes</span>
                )}
              </div>
              {topEntry ? (
                <BeatmapCardPlatform
                  beatmap={topEntry}
                  maxVotes={maxVotes}
                  showVoteButton={Boolean(user)}
                  voted={myMapId === topEntry.id}
                  onVote={() => onVote(topEntry.id)}
                  voteBusy={voteBusy === topEntry.id}
                  voteDisabled={refusal(topEntry.id) !== undefined}
                  voteDisabledReason={refusal(topEntry.id)}
                />
              ) : (
                <p className="text-sm text-slate-500 py-8 text-center">{standing.empty}</p>
              )}
            </div>
          </div>

          {/* All submissions */}
          <section className="bg-[#0d1526] border border-slate-800/90 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-blue-400/80 font-mono mb-1">
                  {roundLabel(round)} · {totalCastVotes.toLocaleString()} total votes
                </p>
                <h2 className="text-xl font-black text-white">All Submitted Beatmaps</h2>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs text-slate-400 font-mono">{maps.length} beatmaps</span>
                <button
                  type="button"
                  onClick={() => onNavigate('vote')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-blue-400/40 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white transition-colors"
                >
                  <Scale className="w-3.5 h-3.5 text-blue-400" />
                  Open full Vote page
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {maps.length > 0 && (
              <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
                <label className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-400 focus-within:border-blue-400/40">
                  <Search className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                  <input
                    type="search"
                    aria-label="Search submitted beatmaps"
                    value={voteQuery}
                    onChange={(e) => setVoteQuery(e.target.value)}
                    placeholder="Search title, artist, mapper, or submitter…"
                    className="w-full bg-transparent text-xs text-white outline-none placeholder:text-slate-600"
                  />
                </label>

                <div role="group" aria-label="Filter contenders" className="inline-flex rounded-lg border border-slate-800 bg-slate-900/70 p-0.5">
                  {(
                    [
                      ['all', `All (${maps.length})`],
                      ['voted', 'My Vote'],
                      ['ranked', 'Ranked'],
                      ['loved', 'Loved'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={voteFilter === val}
                      onClick={() => setVoteFilter(val)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors ${
                        voteFilter === val
                          ? 'bg-blue-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div role="group" aria-label="Sort contenders" className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-0.5">
                  <SlidersHorizontal className="w-3 h-3 text-slate-500 ml-2 mr-0.5" />
                  {(
                    [
                      ['votes', 'Most Votes'],
                      ['stars-desc', 'Stars ↓'],
                      ['stars-asc', 'Stars ↑'],
                      ['title', 'Title'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={voteSort === val}
                      onClick={() => setVoteSort(val)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors ${
                        voteSort === val
                          ? 'bg-slate-800 text-blue-300 border border-blue-400/30'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {filteredVotingMaps.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-800 rounded-2xl bg-slate-950/30">
                <p className="text-sm font-bold text-slate-300">No submitted beatmaps match your filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setVoteQuery('');
                    setVoteFilter('all');
                  }}
                  className="mt-3 text-xs font-bold text-blue-400 hover:underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredVotingMaps.map((b) => (
                  <BeatmapCardPlatform
                    key={b.id}
                    beatmap={b}
                    maxVotes={maxVotes}
                    showVoteButton={Boolean(user)}
                    voted={myMapId === b.id}
                    onVote={() => onVote(b.id)}
                    voteBusy={voteBusy === b.id}
                    voteDisabled={refusal(b.id) !== undefined}
                    voteDisabledReason={refusal(b.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── CHALLENGE PHASE ───────────────────────────────────────────── */}
      {phase === 'challenge' && (
        <div className="space-y-6">

          <DashboardChallengeHero
            round={round}
            selectedBeatmap={selectedBeatmap}
            challengeBeatmaps={challengeBeatmaps}
            selectedChallengeId={selectedChallengeId}
            onSelectChallenge={onSelectChallenge}
            countdown={countdown}
          />

          {/* ── SCORE + LEADERBOARD ── */}
          <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
            <MyChallengeScore
              // Each challenge beatmap owns its score-import state. Remounting on
              // selection change prevents available scores from the previous map
              // from remaining selectable for the new submissionId.
              key={selectedChallengeId ?? 'none'}
              score={myRow}
              requirement={selectedBeatmap?.challengeRequirement ?? null}
              modRequirement={selectedBeatmap?.modRequirement ?? null}
              submissionId={selectedChallengeId}
              onImportScore={handleImportScore}
              user={user}
              onLogin={onLogin}
            />

            <ChallengeLeaderboard
              roundNumber={round.roundNumber}
              scores={challengeScores}
              loaded={challengeLoaded}
              myUserId={user?.id ?? null}
              requirement={selectedBeatmap?.challengeRequirement ?? null}
            />
          </div>

          {/* ── LIVE CHAT ── */}
          <div>
            <section>
              <div className="mb-4 flex items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400/80 font-mono">Live room</p>
                  </div>
                  <h2 className="text-xl font-black text-white">Challenge chat</h2>
                  <p className="text-xs text-slate-500 mt-1">Talk through the current map with the community. Messages are not archived.</p>
                </div>
              </div>
              <ChallengeChat user={user} onLogin={onLogin} />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

export default DashboardPage;

