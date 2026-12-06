import React, { useMemo, useState } from 'react';
import { Beatmap, PlatformPage } from '../../../types';
import { ApiSubmission } from '../../../api/client';
import { CurrentRound, formatDeadline } from '../../../lib/round';
import { beatmapUrl, REVIEW_PRESENTATION, toBeatmap } from '../../../lib/submission';
import { BeatmapCardPlatform } from '../BeatmapCardPlatform';
import { WithdrawButton } from '../WithdrawButton';
import {
  ChevronRight,
  CheckCircle2,
  Heart,
  Link as LinkIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-4 py-2.5 text-right min-w-[7.5rem]">
      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-0.5 font-mono">{label}</div>
      <div className={`text-lg font-black font-mono tabular-nums ${tone}`}>{value}</div>
    </div>
  );
}

export function SubmissionStatusBand({ round, approvedCount, countdown }: { round: CurrentRound; approvedCount: number; countdown: string }) {
  return (
    <div className="bg-[#0d1526] border border-amber-400/20 rounded-2xl p-5 shadow-[0_12px_36px_rgba(0,0,0,0.2)]">
      <div className="flex items-start justify-between gap-6 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse flex-shrink-0" />
            <h2 className="text-lg font-black text-white">Round {round.roundNumber} — Submissions Open</h2>
          </div>
          <p className="text-xs text-slate-400">
            Submission window closes <span className="font-mono text-slate-300">{formatDeadline(round.schedule.submission)}</span>
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Stat label="Closes in" value={countdown} tone="text-amber-400" />
          <Stat label="Approved for voting" value={String(approvedCount)} tone="text-white" />
        </div>
      </div>
      <div className="mt-4 pt-3.5 border-t border-slate-800/70 flex items-center gap-2 text-[11px] text-slate-400 leading-relaxed">
        <ShieldCheck className="w-4 h-4 text-amber-400/80 flex-shrink-0" />
        <span>
          Entries stay private while submissions are open — only the number already approved is shown, so nobody&apos;s pick is swayed by what is in already.
        </span>
      </div>
    </div>
  );
}

export function YourSubmission({ submission, onWithdraw, onNavigate }: { submission: ApiSubmission | null; onWithdraw: (submissionId: number) => Promise<string | null>; onNavigate: (page: PlatformPage) => void }) {
  const copy = submission ? REVIEW_PRESENTATION[submission.reviewStatus] : null;
  return (
    <section className="bg-[#0d1526] border border-slate-800/90 rounded-2xl p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-amber-400/80 font-mono mb-1">This round</p>
          <h2 className="text-xl font-black text-white">Your Submission</h2>
        </div>
        {submission && copy && (
          <span className={`inline-block text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full border ${copy.tone}`}>
            {copy.label}
          </span>
        )}
      </div>
      {submission && copy ? (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,21rem)_1fr] gap-5 items-start">
          <BeatmapCardPlatform beatmap={toBeatmap(submission)} />
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-5 space-y-4">
            <p className="text-xs text-slate-400 leading-relaxed">{copy.blurb}</p>
            <div className="h-px bg-slate-800" />
            <div>
              <p className="text-[10px] uppercase tracking-widest text-slate-500 font-mono mb-2">Proposed challenge rules</p>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black font-mono bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-lg text-white">
                  {submission.modRequirement}
                </span>
                <span className="text-xs font-bold bg-amber-400/10 border border-amber-400/25 px-3 py-1.5 rounded-lg text-amber-300">
                  {submission.challengeRequirement}
                </span>
              </div>
            </div>
            <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
              <a
                href={beatmapUrl(submission)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-amber-400 transition-colors"
              >
                <LinkIcon className="w-3.5 h-3.5" />
                Open on osu!
              </a>
              <WithdrawButton submissionId={submission.id} onWithdraw={onWithdraw} />
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl px-6 py-9 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center mx-auto mb-4">
            <Upload className="w-6 h-6 text-amber-400" />
          </div>
          <p className="text-white font-bold mb-1">You haven&apos;t submitted a beatmap yet</p>
          <p className="text-sm text-slate-400 mb-5 max-w-md mx-auto leading-relaxed">
            One submission per player per round. Pick a Ranked, Loved or Approved difficulty and set the mod and challenge it should be played under.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('submit')}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm rounded-xl transition-all"
          >
            <Upload className="w-4 h-4" />
            Submit a Beatmap
          </button>
        </div>
      )}
    </section>
  );
}

export function SubmissionRequirements({ onNavigate }: { onNavigate: (page: PlatformPage) => void }) {
  const rules = ['Ranked, Loved or Approved beatmap', 'A specific difficulty, not just the beatmapset', 'One submission per player per round', 'An osu! account eligible to submit'];
  return (
    <div className="bg-[#0d1526] border border-slate-800/90 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-black text-white">Submission Requirements</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('submit')}
            className="flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-amber-400 transition-colors"
          >
            Full requirements
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="space-y-2.5">
          {rules.map((rule) => (
            <div
              key={rule}
              className="flex items-start gap-2.5 rounded-xl border border-slate-800/70 bg-slate-950/50 px-3.5 py-2.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400/80 flex-shrink-0 mt-0.5" />
              <span className="text-xs text-slate-300 leading-relaxed">{rule}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4 text-[11px] text-slate-500 leading-relaxed">
        Tip: You can submit directly from any map in your Favorite Beatmaps below or paste a beatmap URL on the Submit page.
      </p>
    </div>
  );
}

export function ImportFavoritesButton({ onImport, disabled }: { onImport: () => Promise<string | null>; disabled?: boolean }) {
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState<string | null>(null); const [failed, setFailed] = useState(false);
  const run = async () => { setBusy(true); setMessage(null); const error = await onImport(); setBusy(false); setFailed(error !== null); setMessage(error ?? 'Imported your osu! favourites.'); };
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy || disabled}
        title={disabled ? 'Log in to import your osu! favourites' : undefined}
        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-amber-400/30 disabled:opacity-40 disabled:cursor-not-allowed text-slate-300 hover:text-white text-xs font-bold transition-all"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
        {busy ? 'Importing…' : 'Load my osu! favorites'}
      </button>
      {message && <p className={`text-[10px] ${failed ? 'text-rose-400/90' : 'text-emerald-400/90'}`}>{message}</p>}
    </div>
  );
}

type FavoriteStatusFilter = 'all' | 'ranked' | 'loved';
type FavoriteSortKey = 'title' | 'stars-desc' | 'stars-asc';

export function FavoriteBeatmapsSection({
  favorites,
  hasUser,
  onFavorite,
  onSubmitBeatmap,
  onImportFavorites,
  onNavigate,
}: {
  favorites: Beatmap[];
  hasUser: boolean;
  onFavorite: (map: Beatmap) => void;
  onSubmitBeatmap: (map: Beatmap) => void;
  onImportFavorites: () => Promise<string | null>;
  onNavigate: (page: PlatformPage) => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FavoriteStatusFilter>('all');
  const [sortKey, setSortKey] = useState<FavoriteSortKey>('stars-desc');

  const filteredFavorites = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = favorites.filter((map) => {
      const st = map.status.toLowerCase();
      if (statusFilter === 'ranked' && st !== 'ranked' && st !== 'approved') return false;
      if (statusFilter === 'loved' && st !== 'loved') return false;
      if (q) {
        const hay = `${map.title} ${map.artist} ${map.mapper} ${map.difficultyName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortKey === 'title') return a.title.localeCompare(b.title);
      const starsA = a.starRating ?? a.stars;
      const starsB = b.starRating ?? b.stars;
      if (sortKey === 'stars-asc') return starsA - starsB;
      return starsB - starsA;
    });
  }, [favorites, query, statusFilter, sortKey]);

  return (
    <section className="bg-[#0d1526] border border-slate-800/90 rounded-2xl p-5 sm:p-6">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-slate-500 font-mono mb-1">
            My Collection · {favorites.length} saved
          </p>
          <h2 className="text-xl font-black text-white">Favorite Beatmaps</h2>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-950/60 hover:border-slate-700 text-xs font-bold text-slate-300 hover:text-white transition-colors"
          >
            Browse Search
          </button>
          <ImportFavoritesButton onImport={onImportFavorites} disabled={!hasUser} />
        </div>
      </div>

      {favorites.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
          <label className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-400 focus-within:border-amber-400/40">
            <Search className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
            <input
              type="search"
              aria-label="Search favorite beatmaps"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, artist, or mapper…"
              className="w-full bg-transparent text-xs text-white outline-none placeholder:text-slate-600"
            />
          </label>

          <div role="group" aria-label="Filter favorites by status" className="inline-flex rounded-lg border border-slate-800 bg-slate-900/70 p-0.5">
            {(
              [
                ['all', 'All'],
                ['ranked', 'Ranked'],
                ['loved', 'Loved'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={statusFilter === val}
                onClick={() => setStatusFilter(val)}
                className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors ${
                  statusFilter === val
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div role="group" aria-label="Sort favorite beatmaps" className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-0.5">
            <SlidersHorizontal className="w-3 h-3 text-slate-500 ml-2 mr-0.5" />
            {(
              [
                ['stars-desc', 'Stars ↓'],
                ['stars-asc', 'Stars ↑'],
                ['title', 'Title'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={sortKey === val}
                onClick={() => setSortKey(val)}
                className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-colors ${
                  sortKey === val
                    ? 'bg-slate-800 text-amber-300 border border-amber-400/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {favorites.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 border border-dashed border-slate-800 rounded-2xl bg-slate-950/30">
          <Heart className="w-9 h-9 text-slate-700" />
          <p className="text-slate-400 text-sm font-bold">No favorites yet.</p>
          <p className="text-xs text-slate-500 text-center max-w-md">
            {hasUser
              ? 'Favorite a beatmap from Search, or import the ones on your osu! profile.'
              : 'Log in to keep a list of beatmaps you like.'}
          </p>
        </div>
      ) : filteredFavorites.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-slate-800 rounded-2xl bg-slate-950/30">
          <p className="text-sm font-bold text-slate-300">No favorite beatmaps match your filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
            }}
            className="mt-3 text-xs font-bold text-amber-400 hover:underline"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredFavorites.map((b) => (
            <BeatmapCardPlatform
              key={b.id}
              beatmap={b}
              showSubmitButton
              onFavorite={() => onFavorite(b)}
              onSubmit={() => onSubmitBeatmap(b)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default FavoriteBeatmapsSection;
