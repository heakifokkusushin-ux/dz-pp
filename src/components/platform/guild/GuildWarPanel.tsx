import { useCallback, useEffect, useRef, useState } from 'react';
import { Crown, MapPinned, RefreshCw, ScrollText, Shield, X } from 'lucide-react';
import { api } from '../../../api/client';
import { guildDemoEvent, isGuildDemoActive } from '../../../lib/guildDemo';

type WarQuest = { id: string; quest_number: number; difficulty_id: number; mod_requirement: string; source: string; kingdom: string | null; challenge_requirement?: Record<string, unknown> };
type WarAttempt = { id: string; quest_id: string; user_id: number; username: string; score: number; accuracy: number; max_combo: number; misses: number; mods: string; category: string; placement: number; war_score: number };
type WarBoard = {
  cycle: { id: string; phase: string; starts_at: string; ends_at: string; supporter_months?: number };
  quests: WarQuest[]; attempts: WarAttempt[];
  leaderboard: Array<{ user_id: number; username: string; kingdom: string; guild_rank: string; quests_played: number; quests_qualified: number; quests_attempted: number; total_war_score: number }>;
  viewerIsParticipant: boolean; viewerSummonsActive: boolean;
};
const button = 'inline-flex items-center justify-center gap-2 border border-amber-200/25 bg-amber-200 px-4 py-2.5 text-xs font-semibold text-stone-950 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40';
const inputClass = 'w-full border border-amber-200/20 bg-black/25 px-3 py-3 text-xs text-stone-200 outline-amber-200';

export function GuildWarPanel({ userId, kingdom, inTransit = false, onOpenSummons }: { userId: number; kingdom?: string | null; inTransit?: boolean; onOpenSummons: () => void }) {
  const [war, setWar] = useState<WarBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<WarQuest | null>(null);
  const [score, setScore] = useState('');
  const [trump, setTrump] = useState({ beatmapId: '', difficultyId: '', modRequirement: 'NM', notes: '' });
  const requestId = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const refresh = useCallback(async () => {
    const current = ++requestId.current;
    const result = await api.guild.war();
    if (current !== requestId.current) return;
    setLoading(false);
    if (result.ok) { setWar(result.data); setError(null); } else setError(result.error);
  }, [userId]);

  useEffect(() => {
    void refresh();
    const update = () => { setSelected(null); setNotice(null); void refresh(); };
    window.addEventListener(guildDemoEvent, update);
    const interval = window.setInterval(() => { if (!document.hidden && !isGuildDemoActive()) void refresh(); }, 30000);
    return () => { requestId.current++; window.clearInterval(interval); window.removeEventListener(guildDemoEvent, update); };
  }, [refresh]);
  useEffect(() => {
    if (!selected) return;
    trigger.current = document.activeElement as HTMLElement;
    dialog.current?.showModal();
    return () => { dialog.current?.close(); trigger.current?.focus(); };
  }, [selected]);

  const action = async (run: () => Promise<{ ok: boolean; error?: string }>, success: string) => {
    if (busy) return;
    setBusy(true); setError(null); setNotice(null);
    try { const result = await run(); if (result.ok) { setNotice(success); setScore(''); await refresh(); } else setError(result.error ?? 'The Guild could not complete this request.'); }
    catch { setError('The throne records could not be reached. Please try again.'); }
    finally { setBusy(false); }
  };
  if (!war) return <div role="status" className="mt-6 border border-amber-200/15 bg-white/[.02] p-6 text-sm leading-7 text-stone-400">{loading ? 'Consulting the throne records…' : error ?? 'The throne is quiet. No Kingdoms War is currently active.'}{error && <button onClick={() => void refresh()} className={`${button} ml-3`}>Retry</button>}</div>;
  const canSubmit = war.cycle.phase === 'MASCARA' && war.viewerIsParticipant && (war.viewerSummonsActive || kingdom === 'SORCERER_KINGDOM' && !inTransit);
  const selectedAttempts = (war.attempts ?? []).filter((attempt) => attempt.quest_id === selected?.id).sort((first, second) => Number(second.category === 'QUALIFIED') - Number(first.category === 'QUALIFIED') || Number(second.score) - Number(first.score));
  const totalMaps = war.quests.length || 10;

  return <section className="mt-7 text-stone-200">
    <div className="flex flex-wrap items-center justify-between gap-3 border-y border-amber-200/15 py-4"><span className="text-[10px] uppercase tracking-[.15em] text-amber-100">Phase · {war.cycle.phase}</span><span className="flex items-center gap-2 text-xs text-stone-400"><Crown size={14} className="text-amber-200" />{war.cycle.supporter_months ?? 1}-month osu!supporter reward</span><button onClick={() => void refresh()} disabled={busy} className="flex items-center gap-2 text-xs text-amber-100"><RefreshCw size={13} /> Refresh records</button></div>
    {war.cycle.phase === 'MASCARA' && war.viewerIsParticipant && <div className="my-5 flex flex-wrap items-center justify-between gap-4 border border-purple-200/20 bg-purple-200/[.04] p-5"><div><h3 className="font-[Cinzel,Georgia,serif] text-xl text-purple-100">The War Summons</h3><p className="mt-2 text-xs leading-6 text-stone-400">Open the War Summons chamber, then answer the call to E-Rantel. 0 DZP · 0 hours · no migration cooldown.</p></div><button disabled={busy} onClick={onOpenSummons} className={button}><MapPinned size={14} />{war.viewerSummonsActive ? 'Visit the summons gate' : 'Go to War Summons'}</button></div>}
    {war.cycle.phase === 'TRUMP' && war.viewerIsParticipant && <form onSubmit={(event) => { event.preventDefault(); void action(() => api.guild.submitTrump(war.cycle.id, { beatmapId: Number(trump.beatmapId), difficultyId: Number(trump.difficultyId), modRequirement: trump.modRequirement, notes: trump.notes }), 'Your Trump Card has been submitted for Guild review.'); }} className="my-6 space-y-4 border border-amber-200/20 p-6"><h3 className="font-[Cinzel,Georgia,serif] text-xl">Your Trump Card</h3><p className="text-xs leading-6 text-stone-400">Two approved player maps represent each kingdom. Submit your map to the Guild review desk.</p><div className="grid gap-4 sm:grid-cols-2"><label className="text-xs">Beatmap ID<input required type="number" min={1} value={trump.beatmapId} onChange={(event) => setTrump({ ...trump, beatmapId: event.target.value })} className={`${inputClass} mt-2`} /></label><label className="text-xs">Difficulty ID<input required type="number" min={1} value={trump.difficultyId} onChange={(event) => setTrump({ ...trump, difficultyId: event.target.value })} className={`${inputClass} mt-2`} /></label></div><label className="block text-xs">Mod Requirement · NM / No Mods, FM, or exact combination<input required value={trump.modRequirement} onChange={(event) => setTrump({ ...trump, modRequirement: event.target.value.toUpperCase() })} className={`${inputClass} mt-2`} /></label><label className="block text-xs">Notes for the Guild<textarea rows={3} maxLength={1000} value={trump.notes} onChange={(event) => setTrump({ ...trump, notes: event.target.value })} className={`${inputClass} mt-2`} /></label><button disabled={busy} className={button}>Submit Trump Card</button></form>}
    {error && <p role="alert" className="my-4 border border-red-300/20 bg-red-950/25 p-3 text-xs text-red-200">{error}</p>}{notice && <p role="status" className="my-4 border border-emerald-300/20 bg-emerald-950/20 p-3 text-xs text-emerald-200">{notice}</p>}
    <div className="mb-5 mt-8 flex flex-wrap items-end justify-between gap-3"><div><div className="text-[9px] uppercase tracking-[.25em] text-amber-200/60">Eight Trump Cards · two Guild selections</div><h3 className="mt-2 font-[Cinzel,Georgia,serif] text-2xl">The Throne Board</h3></div><span className="flex items-center gap-2 text-[10px] text-stone-400"><Shield size={13} /> No terrible-attempt penalties</span></div>
    {!war.viewerIsParticipant && <p className="mb-5 text-xs leading-6 text-stone-400">Spectator access: all quest leaderboards are visible. Only registered war participants may import or load scores.</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{war.quests.map((quest) => <button key={quest.id} onClick={() => { setSelected(quest); setScore(''); }} className="group relative min-h-44 border border-amber-200/20 bg-gradient-to-b from-[#292218] to-[#181914] p-4 text-left transition hover:-translate-y-1 hover:border-amber-200/50"><div className="text-[9px] uppercase tracking-[.2em] text-stone-400">{quest.source === 'VIP' ? 'Guild selection' : 'Kingdom Trump Card'}</div><ScrollText size={23} className="my-5 text-amber-200/70" /><h4 className="font-[Cinzel,Georgia,serif] text-base text-amber-50">Throne Quest {quest.quest_number}</h4><div className="mt-2 text-[10px] text-stone-400">#{quest.difficulty_id} · {quest.mod_requirement === 'NM' ? 'NM · No Mods' : quest.mod_requirement}</div><span className="mt-4 block text-[10px] text-amber-200/80">Open contract & standings →</span></button>)}</div>
    {!war.quests.length && <p className="border border-dashed border-white/15 p-8 text-center text-xs text-stone-400">The Throne Quests will be revealed after Guild review.</p>}
    <h3 className="mb-4 mt-9 font-[Cinzel,Georgia,serif] text-2xl">Live Kingdom Leaderboard</h3><div className="overflow-x-auto border border-white/10"><table className="w-full min-w-[680px] text-left text-xs"><thead className="bg-white/[.03] text-[9px] uppercase tracking-wider text-stone-400"><tr><th className="p-4">Rank & badge</th><th className="p-4">Adventurer</th><th className="p-4">Played / {totalMaps}</th><th className="p-4">Qualified</th><th className="p-4">Attempt</th><th className="p-4">War score</th></tr></thead><tbody>{war.leaderboard.map((row, index) => <tr key={row.user_id} className={`border-t border-white/10 ${index < 3 ? 'bg-amber-200/[.055] text-amber-100' : 'text-stone-300'}`}><td className="p-4"><div className="flex items-center gap-3"><span className="font-mono">{index + 1}</span><img src={`/guild/badges/${row.guild_rank.toLowerCase()}.png`} alt={`${row.guild_rank} badge`} className="h-8 w-8 object-contain" /></div></td><td className="p-4"><div>{row.username}{row.user_id === userId && <span className="ml-2 text-[9px] text-amber-200">YOU</span>}</div><div className="mt-1 text-[9px] text-stone-400">{row.kingdom.replace(/_/g, ' ')}</div></td><td className="p-4">{row.quests_played} / {totalMaps}</td><td className="p-4 text-emerald-200">{row.quests_qualified}</td><td className="p-4 text-stone-400">{row.quests_attempted}</td><td className="p-4 font-mono">{Number(row.total_war_score).toLocaleString()}</td></tr>)}</tbody></table></div>
    {selected && <dialog ref={dialog} onCancel={() => setSelected(null)} onClose={() => setSelected(null)} aria-labelledby="throne-contract-title" className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-24px)] max-w-5xl overflow-auto border border-amber-200/30 bg-[#151813] p-6 text-stone-200 shadow-2xl backdrop:bg-black/85 sm:p-9"><button onClick={() => setSelected(null)} aria-label="Close Throne Quest" className="absolute right-4 top-4 p-2"><X size={18} /></button><div className="grid gap-8 lg:grid-cols-2"><div><div className="text-[9px] uppercase tracking-[.25em] text-amber-200/70">Kingdom contract · no penalties</div><h3 id="throne-contract-title" className="mt-4 font-[Cinzel,Georgia,serif] text-2xl">Throne Quest {selected.quest_number}</h3><a href={`https://osu.ppy.sh/beatmaps/${selected.difficulty_id}`} target="_blank" rel="noreferrer" className="mt-4 inline-block text-xs text-amber-200 underline">Open beatmap #{selected.difficulty_id} ↗</a><div className="my-5 flex flex-wrap gap-2 text-[10px]"><span className="border border-amber-200/20 px-2 py-1">{selected.mod_requirement === 'NM' ? 'NM · No Mods' : selected.mod_requirement}</span>{Object.entries(selected.challenge_requirement ?? {}).map(([key, value]) => <span key={key} className="border border-white/15 px-2 py-1">{({ minAccuracy: 'Min accuracy', maxMisses: 'Max misses', fullCombo: 'Full Combo', minCombo: 'Min combo', minScore: 'Min score', minPp: 'Min PP' } as Record<string, string>)[key] ?? key}: {String(value)}</span>)}</div>{canSubmit ? <form onSubmit={(event) => { event.preventDefault(); void action(() => api.guild.importWarScore(war.cycle.id, selected.id, score.trim()), isGuildDemoActive() ? 'Demo score simulated. No osu! validation or real reward was performed.' : 'Verified score processed; your best qualified record is retained.'); }}><label className="text-xs">osu! score URL or ID<input autoFocus required value={score} onChange={(event) => setScore(event.target.value)} placeholder="https://osu.ppy.sh/scores/123456" className={`${inputClass} mt-2`} /></label><div className="mt-3 flex flex-wrap gap-2"><button disabled={busy || !score.trim()} className={button}>Import score</button><button type="button" disabled={busy} onClick={() => void action(() => api.guild.loadWarScore(war.cycle.id, selected.id), isGuildDemoActive() ? 'Demo recent score simulated.' : 'Matching recent osu! score processed.')} className={button}>Load My Score</button></div></form> : <p className="border border-white/15 p-4 text-xs leading-6 text-stone-400">{!war.viewerIsParticipant ? 'Spectator view. Only registered contenders may submit.' : war.cycle.phase !== 'MASCARA' ? 'Import opens during the Mascara Phase.' : 'Activate your War Summons or arrive in the Sorcerer Kingdom to unlock score imports.'}</p>}<p className="mt-5 text-[10px] leading-6 text-stone-400">Qualified attempts rank above unqualified attempts. Best records are retained. War points never alter your Duel balance.</p>{notice && <p role="status" className="mt-4 text-xs leading-6 text-emerald-200">{notice}</p>}{error && <p role="alert" className="mt-4 text-xs text-red-200">{error}</p>}</div><div><h4 className="border-b border-white/15 pb-3 font-[Cinzel,Georgia,serif] text-xl">Hunters before the throne</h4>{selectedAttempts.length ? selectedAttempts.map((attempt, index) => <div key={attempt.id} className="flex items-start justify-between gap-3 border-b border-white/10 py-4 text-xs"><div><span className="mr-2 font-mono text-stone-500">{index + 1}</span>{attempt.username}<div className="mt-2 text-[10px] text-stone-400">{Number(attempt.accuracy).toFixed(2)}% · {attempt.mods || 'NM'}</div></div><div className="text-right"><div className="font-mono">{Number(attempt.score).toLocaleString()}</div><div className={`mt-2 text-[9px] ${attempt.category === 'QUALIFIED' ? 'text-emerald-200' : 'text-stone-400'}`}>{attempt.category}</div></div></div>) : <p className="mt-7 text-xs leading-6 text-stone-400">No verified attempts on this contract yet.</p>}</div></div></dialog>}
  </section>;
}
