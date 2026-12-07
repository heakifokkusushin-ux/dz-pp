import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Crown, Music2, RefreshCw, Search, Snowflake } from 'lucide-react';
import { api } from '../../../api/client';
import type { ApiWinterDashboard, ApiWinterDay } from '../../../api/types';
import type { AuthUser } from '../NavHeader';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { WinterChat } from './WinterChat';
import { WinterScoreSubmission } from './WinterScoreSubmission';

interface Props { user: AuthUser | null; onLogin: () => void; }

const dateTime = (value: string | null) => value ? new Date(value).toLocaleString('en-GB', { timeZone: 'Africa/Algiers', dateStyle: 'medium', timeStyle: 'short' }) : 'Not published';

function countdown(value: string, now: number) {
  const remaining = new Date(value).getTime() - now;
  if (remaining <= 0) return 'Due';
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function DayCard({ day, active, onSelect }: { day: ApiWinterDay; active: boolean; onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect} aria-pressed={active}
      className={`group relative flex min-h-[112px] flex-col justify-between overflow-hidden rounded-xl border p-3 text-left transition duration-200 ${active ? 'border-cyan-300/70 bg-cyan-300/[.10] shadow-[0_0_24px_rgba(34,211,238,.08)]' : 'border-slate-800 bg-[#101d31] hover:border-slate-600 hover:bg-[#14243a]'}`}>
      {day.coverUrl && <img src={day.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-[.12] transition group-hover:opacity-[.18]" />}
      <div className="relative flex items-center justify-between gap-2">
        <span className={`font-mono text-[10px] font-bold tracking-[.18em] ${active ? 'text-cyan-100' : 'text-slate-500'}`}>MISSION {String(day.dayNumber).padStart(2, '0')}</span>
        <span className={`rounded-md px-1.5 py-1 text-[9px] font-bold uppercase tracking-wider ${day.status === 'locked' ? 'bg-slate-800 text-slate-400' : day.status === 'published' ? 'bg-emerald-300/10 text-emerald-300' : 'bg-amber-300/10 text-amber-300'}`}>{day.status === 'published' ? 'Live' : day.status}</span>
      </div>
      <div className="relative mt-4">
        <span className={`block font-mono text-3xl font-black leading-none tracking-tight ${active ? 'text-cyan-100' : 'text-slate-300'}`}>{String(day.dayNumber).padStart(2, '0')}</span>
        <p className="mt-2 truncate text-xs font-bold text-white">{day.status === 'draft' ? 'Not yet published' : day.title ?? 'Beatmap not configured'}</p>
        <p className="mt-1 truncate text-[10px] text-slate-500">{day.status === 'draft' ? 'Revealed at release' : day.artist ?? 'Awaiting release'}</p>
      </div>
    </button>
  );
}

function RequirementLine({ day }: { day: ApiWinterDay }) {
  const r = day.requirements;
  const labels = [
    day.modRequirement && `Mods ${day.modRequirement}`,
    r.challengeRequirement && r.challengeRequirement,
    r.minAccuracy !== undefined && `≥ ${r.minAccuracy}% accuracy`,
    r.maxMisses !== undefined && `≤ ${r.maxMisses} misses`,
    r.minCombo !== undefined && `≥ ${r.minCombo} combo`,
    r.fullCombo && 'Full Combo',
    ...(r.requiredMods ?? []).map((mod) => `Required ${mod}`),
    ...(r.forbiddenMods ?? []).map((mod) => `No ${mod}`),
  ].filter(Boolean);
  return <div className="mt-5 flex flex-wrap items-center gap-2">{labels.map((label) => <span key={String(label)} className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-slate-950/75 px-3 py-1.5 text-xs font-black text-amber-300 backdrop-blur-sm">{label === 'Full Combo' && <span className="text-[10px] font-black text-yellow-300">FC</span>}{label}</span>)}</div>;
}

function WinterChallengeHero({ day, closesAt, now }: { day: ApiWinterDay; closesAt: string | null; now: number }) {
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  useEffect(() => { setPreviewPlaying(false); }, [day.id]);
  const togglePreview = () => {
    if (!day.previewUrl || !audioRef.current) return;
    if (audioRef.current.paused) { void audioRef.current.play(); setPreviewPlaying(true); }
    else { audioRef.current.pause(); setPreviewPlaying(false); }
  };
  const mapUrl = day.beatmapId ? `https://osu.ppy.sh/beatmaps/${day.beatmapId}` : null;
  return <div className="overflow-hidden rounded-3xl border border-cyan-400/20 bg-[#09111f] shadow-[0_24px_80px_rgba(0,0,0,0.28)]">
    <div className="relative min-h-[300px] overflow-hidden">
      {day.coverUrl && <img src={day.coverUrl} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full scale-[1.03] object-cover" />}
      <div className="absolute inset-0 bg-[linear-gradient(100deg,#060d18_20%,#07101fe8_48%,#07101f95_72%,#07101f45_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_84%_16%,rgba(34,211,238,0.16),transparent_30%),linear-gradient(180deg,transparent_45%,#060d18_100%)]" />
      <div className="relative flex min-h-[300px] flex-col justify-start gap-8 px-5 py-5 sm:px-8 sm:py-6">
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-[0.18em]"><span className={day.status === 'locked' ? 'font-black text-slate-400' : 'font-black text-emerald-400'}>{day.status === 'locked' ? 'Challenge locked' : day.status === 'published' ? 'Challenge live' : 'Challenge upcoming'}</span><span className="text-slate-500">osu!Winter · Day {day.dayNumber}</span>{closesAt && day.status !== 'locked' && <span className="text-slate-500">· Ends in {countdown(closesAt, now)}</span>}</div>
        <div className="min-w-0">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.22em] text-yellow-300">Challenge map {day.dayNumber}</p>
          <h2 className="max-w-3xl text-2xl font-black leading-tight tracking-tight text-white drop-shadow-2xl sm:text-4xl">{day.title ?? (day.status === 'draft' ? 'Not yet published' : 'Beatmap not configured')}</h2>
          <p className="mt-2 text-base font-semibold text-slate-200">{day.artist ?? ''}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            {day.mapper && <span>mapped by <span className="font-semibold text-slate-200">{day.mapper}</span></span>}{day.difficultyName && <><span className="text-slate-700">·</span><span className="font-semibold text-slate-300">[{day.difficultyName}]</span></>}{day.stars !== null && <><span className="text-slate-700">·</span><span className="font-mono text-amber-300">☆ {day.stars.toFixed(2)}</span></>}
          </div>
          <RequirementLine day={day} />
          <div className="mt-8 flex flex-wrap items-center gap-2">
            {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 transition-colors hover:bg-amber-300"><img src="/assets/osu/Icons-Logo.png" alt="" className="h-4 w-4 object-contain" />osu! page</a>}
            <audio ref={audioRef} src={day.previewUrl || undefined} preload="none" onEnded={() => setPreviewPlaying(false)} />
            <button type="button" onClick={togglePreview} disabled={!day.previewUrl} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2.5 text-xs font-black text-white transition-colors hover:border-amber-400/30 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-40"><Music2 className="h-4 w-4" />{previewPlaying ? 'Pause preview' : 'Preview'}</button>
          </div>
        </div>
      </div>
    </div>
  </div>;
}

function DailyLeaderboard({ day, myUserId }: { day: ApiWinterDay; myUserId: number | null }) {
  const [filterMode, setFilterMode] = useState<'all' | 'qualified'>('all');
  const [query, setQuery] = useState('');
  const qualifiedCount = useMemo(() => day.leaderboard.filter((entry) => entry.qualified).length, [day.leaderboard]);
  const filteredEntries = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return day.leaderboard.filter((entry) => {
      if (filterMode === 'qualified' && !entry.qualified) return false;
      return !normalizedQuery || entry.username.toLowerCase().includes(normalizedQuery);
    });
  }, [day.leaderboard, filterMode, query]);
  const isFiltering = filterMode !== 'all' || query.trim().length > 0;
  const tableEntries = filteredEntries;

  if (day.status === 'draft') return <p className="py-10 text-center text-sm text-slate-500">This challenge has not been published yet.</p>;
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0d1526]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/60 px-5 py-4">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-400/65 font-mono">Live standings</p>
          <h3 className="mt-1 text-sm font-black text-white">Challenge leaderboard</h3>
          <p className="mt-1 text-[10px] text-slate-500">Ordered by {day.requirements.challengeRequirement ?? 'Top #1 Score'}</p>
        </div>
        <div className="text-right">
          <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">Day {day.dayNumber}</span>
          <span className="mt-1 block text-[9px] font-mono uppercase tracking-wider text-slate-700">{day.status === 'locked' ? 'Final results' : 'Provisional'}</span>
        </div>
      </div>

      {day.leaderboard.length > 0 ? <>
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800/60 bg-slate-950/40 px-4 py-3 sm:px-5">
          <div role="group" aria-label="Filter Winter leaderboard" className="inline-flex rounded-lg border border-slate-800 bg-slate-900/70 p-0.5">
            <button type="button" aria-pressed={filterMode === 'all'} onClick={() => setFilterMode('all')} className={`rounded-md px-3 py-1 text-[10px] font-black uppercase tracking-wider transition-colors ${filterMode === 'all' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'}`}>All ({day.leaderboard.length})</button>
            <button type="button" aria-pressed={filterMode === 'qualified'} onClick={() => setFilterMode('qualified')} className={`rounded-md px-3 py-1 text-[10px] font-black uppercase tracking-wider transition-colors ${filterMode === 'qualified' ? 'bg-emerald-400 text-slate-950' : 'text-slate-400 hover:text-white'}`}>Qualified ({qualifiedCount})</button>
          </div>
          <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-400 focus-within:border-amber-400/40 sm:max-w-xs">
            <Search className="h-3.5 w-3.5 flex-shrink-0 text-slate-500" />
            <input type="search" aria-label="Search Winter leaderboard players" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter player…" className="w-full bg-transparent text-xs text-white outline-none placeholder:text-slate-600" />
          </label>
        </div>

        {filteredEntries.length === 0 ? <div className="px-5 py-10 text-center"><p className="text-sm font-bold text-slate-400">{day.leaderboard.length === 0 ? 'No scores yet. Play the challenge map and import your score to be the first.' : 'No scores match your filter.'}</p>{day.leaderboard.length > 0 && <button type="button" onClick={() => { setFilterMode('all'); setQuery(''); }} className="mt-2 text-xs font-bold text-amber-400 hover:underline">Show all scores</button>}</div> : <>
          <div className="w-full min-w-0">
            <div className="w-full min-w-0">
              <div className="grid w-full grid-cols-[5%_16%_20%_11%_7%_11%_8%_8%_14%] items-center border-b border-slate-800/50 bg-slate-950/35 px-3 py-2.5 text-[8px] font-bold uppercase tracking-[0.08em] text-slate-600 sm:px-4 sm:text-[9px] sm:tracking-[0.12em]">
                <span className="text-center">Rank</span><span className="text-center">Player</span><span className="text-center">Score</span><span className="text-center">Accuracy</span><span className="text-center">Misses</span><span className="text-center">Combo</span><span className="text-center">Mods</span><span className="text-center">PP</span><span className="text-center">Status</span>
              </div>
              <div className="divide-y divide-slate-800/50">
                {tableEntries.map((entry) => {
                  const isMe = myUserId !== null && entry.userId === myUserId;
                  return <div key={entry.userId} className={`grid min-h-[54px] w-full grid-cols-[5%_16%_20%_11%_7%_11%_8%_8%_14%] items-center px-3 transition-colors sm:px-4 ${isMe ? 'bg-amber-400/[0.055]' : 'hover:bg-white/[0.025]'}`}>
                    <span className={`text-center font-mono text-xs font-black tabular-nums sm:text-sm ${entry.position === 1 ? 'text-amber-300' : 'text-slate-400'}`}>{String(entry.position).padStart(2, '0')}</span>
                    <div className="flex min-w-0 items-center gap-1.5 py-2 sm:gap-2">
                      <span aria-hidden="true" className="h-8 w-[3px] shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.35)]" />
                      <PlayerAvatar userId={entry.userId} username={entry.username} avatarUrl={entry.avatarUrl} size={35} />
                      <div className="min-w-0">
                        <p className={`truncate text-[10px] font-bold sm:text-xs ${isMe ? 'text-amber-300' : 'text-slate-100'}`}>{entry.username}{isMe && <span className="ml-1 text-[9px] font-normal text-amber-400/70">(you)</span>}{entry.winner && <Crown className="ml-1 inline h-3 w-3 text-amber-400" />}</p>
                      </div>
                    </div>
                    <span className="truncate text-center font-mono text-[10px] font-bold tabular-nums text-slate-100 sm:text-xs">{entry.score.toLocaleString()}</span>
                    <span className="text-center font-mono text-[10px] tabular-nums text-emerald-300 sm:text-xs">{entry.accuracy.toFixed(1)}%</span>
                    <span className={`text-center font-mono text-[10px] tabular-nums sm:text-xs ${entry.misses === 0 ? 'text-emerald-300' : 'text-slate-300'}`}>{entry.misses}</span>
                    <span className="text-center font-mono text-[10px] tabular-nums text-slate-300 sm:text-xs">{entry.maxCombo.toLocaleString()}x</span>
                    <span className="flex justify-center"><span className="inline-flex max-w-full justify-center rounded border border-slate-700/80 bg-slate-900/80 px-1 py-1 font-mono text-[9px] font-bold text-slate-300 sm:px-1.5 sm:text-[10px]">{entry.mods || 'NM'}</span></span>
                    <span className="text-center font-mono text-[10px] tabular-nums text-cyan-200 sm:text-xs">{entry.pp === null ? '—' : entry.pp.toFixed(2)}</span>
                    <span className="flex justify-center"><span className={`inline-flex max-w-full items-center justify-center gap-0.5 rounded-full border px-1 py-1 text-[7px] font-black uppercase tracking-normal sm:gap-1 sm:px-1.5 sm:text-[9px] sm:tracking-[0.04em] ${entry.qualified ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/20 bg-rose-500/10 text-rose-300'}`}>{entry.qualified ? <CheckCircle2 className="h-2.5 w-2.5 shrink-0" /> : <AlertCircle className="h-2.5 w-2.5 shrink-0" />}{entry.qualified ? 'Qualified' : 'Not qualified'}</span></span>
                  </div>;
                })}
              </div>
            </div>
          </div>
        </>}
      </> : <p className="px-5 py-10 text-center text-sm text-slate-500">{day.status === 'locked' ? 'No eligible scores were synchronized before the event closed.' : 'No scores have been synchronized yet. Visit this page while signed in to check your osu! scores.'}</p>}
      {day.status === 'locked' && <p className="border-t border-slate-800/40 px-5 py-3 font-mono text-[10px] text-slate-600">This daily challenge is locked. Final scores remain visible.</p>}
    </div>
  );
}

export function OsuWinterPage({ user, onLogin }: Props) {
  const [data, setData] = useState<ApiWinterDashboard | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [clock, setClock] = useState(() => Date.now());

  // A local display clock only. It never polls the API or triggers score sync.
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    void api.winter.dashboard().then((result) => {
      if (!live) return;
      if (result.ok) { setData(result.data); setError(''); }
      else setError(result.error);
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user?.id, reload]);

  // Keep release state current while the page stays open. This endpoint does
  // not trigger player score synchronization.
  useEffect(() => {
    const timer = window.setInterval(() => {
      void api.winter.status().then((result) => {
        if (result.ok) setData(result.data);
      });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const selected = useMemo(() => data?.days.find((day) => day.id === selectedId) ?? data?.days.find((day) => day.status !== 'draft') ?? data?.days[0] ?? null, [data, selectedId]);
  const edition = data?.edition;
  const eventHasStarted = data?.days.some((day) => day.status !== 'draft') ?? false;
  const nextDay = data?.days.find((day) => day.status === 'draft') ?? null;
  const countdownTarget = nextDay?.publishMode === 'automatic' ? nextDay.scheduledAt : !nextDay ? edition?.closesAt : null;

  return (
    <main className="mx-auto max-w-7xl space-y-7 px-5 py-8 text-slate-100 sm:px-7">
      <header className="relative overflow-hidden rounded-3xl border border-slate-800 bg-[radial-gradient(ellipse_at_top_right,rgba(34,211,238,.10),transparent_42%),linear-gradient(120deg,#101d31,#091321_68%)] p-7 sm:p-9">
        <div className="flex items-center gap-3 text-cyan-200"><Snowflake size={21} /><span className="text-[10px] font-black uppercase tracking-[.3em]">20 days · 20 beatmaps</span></div>
        <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">osu!Winter</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">A daily beatmap challenge. Play each published map after its release, qualify under its requirements, and compete for the overall Winter ranking.</p>
        {edition && <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-slate-300"><span className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">{edition.name}</span><span>{edition.status === 'completed' ? (edition.standingsFinal ? 'Event completed · final standings' : 'Event completed · winner resolutions pending') : eventHasStarted ? 'Event live' : 'Event scheduled'}</span>{edition.status === 'completed' && edition.closesAt && <span>Closed {dateTime(edition.closesAt)}</span>}{nextDay?.publishMode === 'manual' && <span>Day {nextDay.dayNumber} · awaiting manual release</span>}{countdownTarget && edition.status === 'live' && <span className="rounded-lg border border-cyan-200/15 bg-cyan-200/5 px-3 py-2">{nextDay ? `Day ${nextDay.dayNumber} release` : 'Event closes'} · {countdown(countdownTarget, clock)}</span>}</div>}
      </header>

      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-400/20 bg-rose-400/5 p-4 text-sm text-rose-200"><AlertCircle size={16} />{error}<button onClick={() => setReload((n) => n + 1)} className="ml-auto underline">Retry</button></div>}
      {loading && <div className="flex items-center gap-2 py-10 text-sm text-slate-400"><RefreshCw size={16} className="animate-spin" />Loading Winter event…</div>}
      {!loading && !edition && <div className="rounded-2xl border border-slate-800 bg-slate-950/50 p-10 text-center"><Snowflake className="mx-auto text-cyan-200" size={28} /><h2 className="mt-4 text-xl font-bold">No Winter edition is available</h2><p className="mt-2 text-sm text-slate-500">An administrator has not created an edition yet.</p></div>}

      {data && edition && <>
        <section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,356px)]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.25em] text-cyan-200/70">Concept 03 / Mission Control</p><h2 className="mt-1 text-xl font-black">20 daily missions</h2><p className="mt-1 text-[11px] text-slate-500">Select a numbered mission to open its challenge.</p></div><button onClick={() => setReload((n) => n + 1)} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white"><RefreshCw size={13} />Refresh scores</button></div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">{data.days.map((day) => <DayCard key={day.id} day={day} active={selected?.id === day.id} onSelect={() => setSelectedId(day.id)} />)}</div>
          </div>
          <aside className="rounded-2xl border border-slate-800 bg-[#101d31] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.2em] text-slate-400">Event ranking</p><h2 className="mt-1 text-lg font-black text-white">Winter standings</h2></div><span className="rounded-md bg-emerald-300/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-emerald-300">{edition.status === 'live' ? (eventHasStarted ? 'Live' : 'Scheduled') : 'Final'}</span></div>
            <p className="mt-2 text-[10px] leading-5 text-slate-500">Overall player placement across the 20 daily missions.</p>
            <div className="mt-3 space-y-1.5">{data.standings.slice(0,5).map((row,index) => <div key={row.userId} className={`flex items-center gap-2.5 rounded-lg px-2.5 py-3 ${index === 0 ? 'bg-cyan-300/[.08]' : 'bg-slate-950/25'}`}><span className={`w-5 font-mono text-xs font-black ${index === 0 ? 'text-amber-200' : 'text-slate-500'}`}>{String(index+1).padStart(2,'0')}</span><PlayerAvatar userId={row.userId} username={row.username} avatarUrl={row.avatarUrl} size={27} /><span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-slate-200">{row.username}</span><span className="shrink-0 text-right font-mono text-[10px] text-cyan-100">{row.wins}W · {row.seconds}S · {row.thirds}T</span></div>)}{data.standings.length === 0 && <p className="py-5 text-xs text-slate-500">No eligible scores yet.</p>}</div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3"><span className="text-[9px] text-slate-500">W / 2nd / 3rd · provisional</span><span className="text-[9px] font-bold uppercase tracking-wider text-cyan-200">Top 5</span></div>
          </aside>
        </section>

        {selected && <section className="space-y-5">
          <WinterChallengeHero day={selected} closesAt={edition.closesAt} now={clock} />
          {selected.status === 'locked' && <div className="flex items-center gap-2 rounded-xl border border-amber-300/15 bg-amber-300/5 px-5 py-3 text-xs font-semibold text-amber-100"><CheckCircle2 size={14} />Submissions are closed. This leaderboard is locked.</div>}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
            <WinterScoreSubmission
              key={selected.id}
              dayId={selected.id}
              dayNumber={selected.dayNumber}
              user={user}
              onLogin={onLogin}
              onImported={() => setReload((n) => n + 1)}
              currentScore={selected.leaderboard.find((entry) => entry.userId === user?.id) ?? null}
            />
            <DailyLeaderboard day={selected} myUserId={user?.id ?? null} />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500"><Clock3 size={12} />{selected.status === 'draft' ? `Scheduled ${dateTime(selected.scheduledAt)}` : `Published ${dateTime(selected.publishedAt)}`}</div>
        </section>}

        <WinterChat user={user} onLogin={onLogin} />

        <section className="rounded-2xl border border-slate-800 bg-slate-950/45 p-5"><div className="flex items-center gap-2"><Snowflake size={15} className="text-cyan-200" /><h2 className="text-sm font-black">Winter updates</h2></div><div className="mt-4 space-y-3">{data.updates.map((update) => <article key={update.id} className="border-l-2 border-cyan-300/30 pl-3"><p className="whitespace-pre-wrap text-xs leading-5 text-slate-300">{update.content}</p><time className="mt-1 block text-[10px] text-slate-600">{dateTime(update.createdAt)}</time></article>)}{data.updates.length === 0 && <p className="text-xs text-slate-500">No updates have been posted yet.</p>}</div></section>
      </>}
      {!user && edition && <p className="text-center text-xs text-slate-500">Sign in to import your eligible osu! scores for published Winter challenges. <button onClick={onLogin} className="text-cyan-200 underline">Sign in with osu!</button></p>}
    </main>
  );
}

