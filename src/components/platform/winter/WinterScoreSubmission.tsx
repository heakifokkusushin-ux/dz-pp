import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react';
import { api } from '../../../api/client';
import type { ApiWinterAvailableScore } from '../../../api/types';
import type { AuthUser } from '../NavHeader';
import type { ApiWinterLeaderboardEntry } from '../../../api/types';

interface Props {
  dayId: number;
  dayNumber: number;
  user: AuthUser | null;
  onLogin: () => void;
  onImported: () => void;
  currentScore: ApiWinterLeaderboardEntry | null;
}

export function WinterScoreSubmission({ dayId, dayNumber, user, onLogin, onImported, currentScore }: Props) {
  const [scores, setScores] = useState<ApiWinterAvailableScore[]>([]);
  const [scoreId, setScoreId] = useState('');
  const [loadingScores, setLoadingScores] = useState(false);
  const [importingId, setImportingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadScores = async () => {
    setLoadingScores(true);
    setError('');
    setSuccess('');
    const result = await api.winter.availableScores(dayId);
    if (!result) setError('Could not retrieve your osu! scores.');
    else if (result.ok) {
      setScores(result.data.scores);
      if (result.data.scores.length === 0) setError('No eligible plays were found. Play this beatmap after its Winter release, then try again.');
    } else setError(result.error);
    setLoadingScores(false);
  };

  const importScore = async (id: number) => {
    setImportingId(id);
    setError('');
    setSuccess('');
    const result = await api.winter.importScore(dayId, id);
    if (!result) setError('Could not import this score.');
    else if (result.ok) {
      setSuccess(`Score #${result.data.osuScoreId.toLocaleString()} imported${result.data.qualified ? ' · Qualified' : ' · Does not meet all requirements'}.`);
      setScoreId('');
      onImported();
    } else setError(result.error);
    setImportingId(null);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-amber-400/20 bg-[#0d1526]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/70 px-5 py-4">
        <div><p className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-400/70 font-mono">Your run</p><h3 className="mt-1 text-sm font-black text-white">Your Day {dayNumber} score</h3></div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/15 bg-emerald-400/5 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.14em] text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />Live</span>
      </div>
      <div className="p-5">
        <div className="mb-5 rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-3"><p className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-600">The challenge</p><p className="mt-2 text-xs font-black text-white">Day {dayNumber} · osu!Winter</p><p className="mt-1 text-[10px] text-slate-500">Your eligible play appears here after importing it.</p></div>
        {currentScore ? <><div className="mb-5 flex items-start justify-between gap-4"><div><p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-600">Current placement</p><div className="mt-1 flex items-end gap-3"><span className="font-mono text-4xl font-black tracking-tight text-white">#{currentScore.position}</span><div className="pb-1"><p className="text-sm font-bold text-slate-200">{currentScore.username}</p><span className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-black ${currentScore.qualified ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : 'border-rose-400/20 bg-rose-400/10 text-rose-300'}`}>{currentScore.qualified ? 'Qualified' : 'Not qualified'}</span></div></div></div><div className="text-right"><p className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-600">Score</p><p className="mt-1 font-mono text-xl font-black tabular-nums text-amber-400">{currentScore.score.toLocaleString()}</p></div></div><div className="grid grid-cols-2 gap-2">{[{label:'Accuracy',value:`${currentScore.accuracy.toFixed(2)}%`},{label:'Misses',value:String(currentScore.misses)},{label:'Max combo',value:`${currentScore.maxCombo.toLocaleString()}×`},{label:'Mods',value:currentScore.mods || 'NM'}].map(({label,value})=><div key={label} className="rounded-xl border border-slate-800/60 bg-slate-900/60 p-3"><div className="mb-1 text-[10px] uppercase tracking-wider text-slate-600">{label}</div><div className="font-mono text-sm font-black text-white">{value}</div></div>)}</div></> : <div className="mb-4 rounded-xl border border-cyan-400/15 bg-cyan-400/[.035] px-4 py-3"><p className="text-xs font-bold text-white">Play it. Import it. See where you stand.</p><p className="mt-1 text-[11px] leading-relaxed text-slate-500">Your osu! profile is the source of truth. Import your eligible play or submit its score ID.</p></div>}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Score import</p><p className="mt-1 text-[11px] text-slate-500">Refresh eligible plays from osu! or enter a score ID.</p></div>
        {user ? (
          <button type="button" onClick={() => void loadScores()} disabled={loadingScores || importingId !== null}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50">
            <RefreshCw size={13} className={loadingScores ? 'animate-spin' : ''} />
            {loadingScores ? 'Checking osu!…' : 'Import my score'}
          </button>
        ) : (
          <button type="button" onClick={onLogin} className="rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950">Sign in with osu!</button>
        )}
      </div>

      {user && <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); const id = Number(scoreId.trim()); if (Number.isSafeInteger(id) && id > 0) void importScore(id); else setError('Enter a valid positive osu! score ID.'); }}>
        <input type="text" inputMode="numeric" pattern="[0-9]*" value={scoreId} onChange={(event) => setScoreId(event.target.value)}
          placeholder="Enter osu! score ID" aria-label="osu! score ID"
          className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white outline-none placeholder:text-slate-600 focus:border-amber-400/40" />
        <button type="submit" disabled={!scoreId.trim() || importingId !== null || loadingScores}
          className="rounded-xl border border-amber-400/25 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-300/10 disabled:cursor-not-allowed disabled:opacity-40">
          {importingId !== null ? 'Importing…' : 'Submit score ID'}
        </button>
      </form>}

      {error && <p role="alert" className="mt-3 flex items-start gap-2 text-xs text-rose-300"><AlertCircle size={14} className="mt-px shrink-0" />{error}</p>}
      {success && <p role="status" className="mt-3 flex items-start gap-2 text-xs text-emerald-300"><CheckCircle2 size={14} className="mt-px shrink-0" />{success}</p>}

      {scores.length > 0 && <div className="mt-4 space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Your available plays · select one</p>
        {scores.map((score) => <div key={score.osuScoreId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-3">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold text-white">{score.score.toLocaleString()} <span className="font-normal text-slate-400">· {score.accuracy.toFixed(2)}% · {score.misses} miss · {score.maxCombo.toLocaleString()}x · {score.mods || 'NM'}</span></p>
            <p className="mt-1 text-[10px] text-slate-600">Score ID: {score.osuScoreId.toLocaleString()}{score.endedAt ? ` · ${new Date(score.endedAt).toLocaleString()}` : ''}</p>
          </div>
          <button type="button" onClick={() => void importScore(score.osuScoreId)} disabled={importingId !== null || loadingScores}
            className="rounded-lg bg-amber-400 px-3 py-1.5 text-[10px] font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40">
            {importingId === score.osuScoreId ? <LoaderCircle size={13} className="animate-spin" /> : 'Import'}
          </button>
        </div>)}
      </div>}
      </div>
    </section>
  );
}
