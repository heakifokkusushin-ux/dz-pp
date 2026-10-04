import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Coins, Crown, RefreshCw, Sparkles, Swords, X } from 'lucide-react';
import { api } from '../../../api/client';
import type { GuildQuestReward, KingdomStanding } from '../../../api/guild';
import { guildDemoEvent } from '../../../lib/guildDemo';
import { getKingdomDesign } from './GuildKingdomDesign';

const display = 'font-[Cinzel,Georgia,serif]';
const button = 'inline-flex items-center justify-center gap-2 border border-amber-200/30 bg-amber-200 px-4 py-3 text-xs font-semibold text-stone-950 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40';
const secondary = 'inline-flex items-center justify-center gap-2 border border-white/20 bg-black/20 px-4 py-3 text-xs text-stone-200 transition hover:bg-white/10';
const greetings: Record<string, { name: string; voice: string; quote: string }> = {
  RE_ESTIZE: { name: 'Re-Estize', voice: 'The Royal Guild Registrar', quote: 'May your road be blessed, your blade be steady, and your name become a light within these ancient walls.' },
  BAHARUTH: { name: 'Baharuth Empire', voice: 'The Imperial Guild Marshal', quote: 'Walk with purpose, adventurer. May fortune bless your journey, and may every victory bring honour to the Empire.' },
  SORCERER_KINGDOM: { name: 'Sorcerer Kingdom', voice: 'The E-Rantel Guild Steward', quote: 'Beneath the gaze of the throne, a new journey begins. May you return from the darkness blessed with triumph.' },
  ROBLE_HOLY_KINGDOM: { name: 'Roble Holy Kingdom', voice: 'The Holy Guild Custodian', quote: 'May the light bless your journey, shelter your companions, and guide you home from every distant hunt.' },
};

export function KingdomWelcome({ kingdom, name, summoned, onEnter }: { kingdom: string; name: string; summoned: boolean; onEnter: (destination: 'board' | 'map' | 'war') => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const welcome = greetings[kingdom] ?? greetings.RE_ESTIZE;
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement;
    element?.showModal();
    return () => { element?.close(); previous?.focus(); };
  }, []);
  return <dialog ref={dialog} aria-labelledby="kingdom-welcome-title" onCancel={(event) => { event.preventDefault(); onEnter('board'); }} className="m-auto max-h-[92dvh] w-[min(840px,94vw)] overflow-y-auto border border-cyan-100/25 bg-[#111b1c] p-0 text-stone-100 shadow-2xl backdrop:bg-black/85">
    <div className="relative isolate overflow-hidden px-6 pb-8 pt-44 sm:px-12 sm:pt-56">
      <img src={summoned ? '/guild/scenes/kingdom-arrival.jpg' : getKingdomDesign(kingdom).image} alt={summoned ? 'A moonlit gate welcomes summoned adventurers to E-Rantel' : 'The welcoming hall of your kingdom guild'} className="absolute inset-0 -z-20 h-full w-full object-cover object-top" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#10191a] via-[#10191a]/90 to-transparent" />
      <button aria-label="Close kingdom welcome" onClick={() => onEnter('board')} className="absolute right-4 top-4 border border-white/20 bg-black/40 p-2 hover:bg-black/70"><X size={18} /></button>
      <span className="text-[10px] uppercase tracking-[.25em] text-cyan-100/80">{summoned ? 'War summons · arrival at E-Rantel' : 'A blessing from your kingdom'}</span>
      <h2 id="kingdom-welcome-title" className={`${display} mt-4 text-3xl leading-snug sm:text-4xl`}>Welcome to {welcome.name},<br /><span className="text-amber-100">{name}.</span></h2>
      <blockquote className={`${display} mt-6 max-w-xl text-lg leading-8 text-stone-200`}>“{welcome.quote}”</blockquote>
      <p className="mt-3 text-[10px] uppercase tracking-[.18em] text-stone-400">— {welcome.voice}</p>
      <p className="mt-6 max-w-xl text-xs leading-6 text-stone-300">Explore the kingdom and its guild, then check the Kingdoms War quests awaiting before the throne.{summoned && ' This summons is a temporary visit. Your home kingdom and migration cooldown remain unchanged.'}</p>
      <div className="mt-7 flex flex-wrap gap-3"><button autoFocus onClick={() => onEnter('map')} className={button}>Explore the kingdom <ArrowRight size={14} /></button><button onClick={() => onEnter('war')} className={secondary}><Swords size={14} /> Kingdom war quests</button><button onClick={() => onEnter(summoned ? 'war' : 'board')} className={secondary}>Enter the guild</button></div>
    </div>
  </dialog>;
}

type SummonsWar = { cycle: { id: string; phase: string; ends_at: string }; viewerIsParticipant: boolean; viewerSummonsActive: boolean };
export function GuildSummons({ onArrived, onQuests }: { onArrived: () => void; onQuests: () => void }) {
  const [war, setWar] = useState<SummonsWar | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const result = await api.guild.war();
    setLoading(false);
    if (result.ok) { setWar(result.data); setError(''); } else setError(result.error);
  }, []);
  useEffect(() => {
    void refresh();
    window.addEventListener(guildDemoEvent, refresh);
    return () => window.removeEventListener(guildDemoEvent, refresh);
  }, [refresh]);
  const active = war?.cycle.phase === 'MASCARA' && war.viewerIsParticipant;
  const summoned = Boolean(war?.viewerSummonsActive);
  async function summon() {
    if (!war || busy || !active) return;
    setBusy(true);
    try {
      const result = await api.guild.useWarSummons(war.cycle.id);
      if (result.ok) { await refresh(); onArrived(); } else setError(result.error);
    } catch { setError('The portal could not be reached. Please try again.'); }
    finally { setBusy(false); }
  }
  return <section>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[.25em] text-emerald-200/70">Within the guild · the crossing</p><h2 className={`${display} mt-3 text-3xl`}>War Summons</h2></div><button onClick={() => void refresh()} aria-label="Refresh war summons" className={secondary}><RefreshCw size={14} /></button></div>
    <div className="relative isolate grid min-h-[530px] overflow-hidden border border-emerald-200/20 lg:grid-cols-[.85fr_1.15fr]">
      <img src={summoned ? '/guild/scenes/kingdom-arrival.jpg' : '/guild/scenes/war-summons.jpg'} alt={summoned ? 'The moonlit gates of E-Rantel' : 'Ancient emerald portals beneath the guild'} className="absolute inset-0 -z-20 h-full w-full object-cover object-center lg:w-[43%]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071513] via-[#071513]/70 to-[#071513]/20 lg:bg-gradient-to-l lg:from-[#071513] lg:via-[#071513]/90 lg:to-transparent" />
      <div className="flex min-h-52 items-end p-7"><span className="border border-emerald-100/25 bg-black/50 px-4 py-2 text-[10px] uppercase tracking-[.22em] text-emerald-100">{summoned ? 'E-Rantel · the arrival gate' : 'The emerald passage'}</span></div>
      <div className="flex flex-col justify-center p-7 sm:p-10"><Sparkles size={26} className="mb-7 text-emerald-200" /><p className="text-[10px] uppercase tracking-[.24em] text-emerald-200/70">{summoned ? 'Your passage is open' : 'A call from the Sorcerer King'}</p><h3 className={`${display} mt-4 text-3xl leading-snug sm:text-4xl`}>{summoned ? 'You stand before a new kingdom.' : 'Twelve are called. Will you answer?'}</h3><p className="mt-5 text-sm leading-7 text-stone-300">Cross the threshold to E-Rantel. The Kingdoms War brings twelve adventurers before the throne, where ten contracts will decide their legacy.</p>
        <div className="my-7 grid grid-cols-3 divide-x divide-emerald-100/15 border-y border-emerald-100/15 py-4 text-center"><div><p className="font-mono text-xl text-emerald-100">0 DZP</p><p className="mt-2 text-[9px] uppercase tracking-widest text-stone-400">Passage cost</p></div><div><p className="font-mono text-xl text-emerald-100">0 hours</p><p className="mt-2 text-[9px] uppercase tracking-widest text-stone-400">Travel time</p></div><div><p className="font-mono text-xl text-emerald-100">10</p><p className="mt-2 text-[9px] uppercase tracking-widest text-stone-400">War quests</p></div></div>
        {loading ? <p role="status" className="text-xs text-stone-300">Reading the summons…</p> : summoned ? <button onClick={onQuests} className={button}>Enter the Throne Board <ArrowRight size={14} /></button> : <button disabled={!active || busy} onClick={() => void summon()} className={button}>{busy ? 'Opening the passage…' : 'Answer the war summons'} <ArrowRight size={14} /></button>}
        {!loading && !active && !summoned && <p className="mt-4 text-xs leading-6 text-stone-400">{!war ? 'No war is active. The passage rests until the next summons.' : !war.viewerIsParticipant ? 'Only the twelve registered contenders may cross. You can still view the war quests.' : `The passage opens during Mascara. Current phase: ${war.cycle.phase}.`}</p>}
        <button onClick={onQuests} className="mt-4 self-start text-xs text-emerald-200 underline underline-offset-4">View Kingdoms War quests</button><p className="mt-5 text-[10px] leading-5 text-stone-400">Temporary war access only. No migration fee, no new cooldown, no change to your home kingdom.</p>{error && <p role="alert" className="mt-4 text-xs text-red-200">{error}</p>}
      </div>
    </div>
  </section>;
}

export function KingdomLeaderboard({ kingdom, userId }: { kingdom: string; userId: number }) {
  const [rows, setRows] = useState<KingdomStanding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    const result = await api.guild.leaderboard();
    setLoading(false);
    if (result.ok) { setRows(result.data); setError(''); } else setError(result.error);
  }, [kingdom]);
  useEffect(() => {
    void refresh();
    window.addEventListener(guildDemoEvent, refresh);
    return () => window.removeEventListener(guildDemoEvent, refresh);
  }, [refresh]);
  return <section><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] uppercase tracking-[.25em] text-[var(--guild-accent)]/60">{greetings[kingdom]?.name ?? 'Your kingdom'} · guild records</p><h2 className={`${display} mt-3 text-3xl`}>Kingdom Leaderboard</h2></div><button onClick={() => void refresh()} className={secondary}><RefreshCw size={14} /> Refresh</button></div><p className="mt-4 max-w-2xl text-xs leading-6 text-[var(--guild-muted)]">The kingdom’s top 200 adventurers, ordered by current Guild EXP. Quest takedowns are won, completed contracts. Success rate is wins divided by distinct quests attempted; DZP gain is claimed bounty income after claim-time loan installments, across your journey.</p>
    {error && <p role="alert" className="mt-5 text-xs text-red-200">{error}</p>}
    <div className="mt-7 overflow-x-auto border border-[var(--guild-edge)]"><table className="w-full min-w-[760px] text-left"><thead className="border-b border-[var(--guild-edge)] bg-amber-200/[.06] text-[9px] uppercase tracking-[.12em] text-[var(--guild-accent)]/70"><tr>{['Adventurer badge', 'Username', 'Guild EXP', 'Quest DZP gain', 'Qualified takedowns', 'Success rate'].map((label) => <th key={label} scope="col" className="px-5 py-5 font-normal">{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={row.userId} className={`border-b border-white/5 text-xs ${row.userId === userId ? 'bg-amber-200/[.07]' : index < 3 ? 'bg-white/[.02]' : ''}`}><td className="px-5 py-4"><div className="flex items-center gap-3"><span className="w-5 font-mono text-[var(--guild-muted)]">{String(index + 1).padStart(2, '0')}</span><img src={row.badgeAsset} alt={row.rank} className="h-12 w-10 object-contain" /><span className="text-[9px] text-[var(--guild-muted)]">{row.rank}</span></div></td><th scope="row" className="px-5 py-4 font-normal"><div className="flex items-center gap-2 text-[var(--guild-ink)]">{row.username}{index === 0 && <Crown size={13} className="text-[var(--guild-accent)]" />}{row.userId === userId && <span className="text-[9px] text-[var(--guild-accent)]">YOU</span>}</div><div className="mt-1.5 text-[10px] text-[var(--guild-muted)]">{row.adventurerName}</div></th><td className="px-5 py-4 font-mono text-[var(--guild-accent)]">{row.exp.toLocaleString()}</td><td className="px-5 py-4 font-mono">{row.dzpGained.toLocaleString()}</td><td className="px-5 py-4 font-mono">{row.questsTakenDown}</td><td className="px-5 py-4 font-mono text-[var(--guild-positive)]">{row.successRate.toFixed(1)}%</td></tr>)}</tbody></table>{!rows.length && <p role="status" className="p-8 text-xs text-[var(--guild-muted)]">{loading ? 'Opening the kingdom register…' : error ? 'Records unavailable. Retry with Refresh.' : 'No adventurers have entered this register yet.'}</p>}</div>
  </section>;
}

export function GuildQuestDesk({ onClaimed }: { onClaimed: () => void }) {
  const [quests, setQuests] = useState<GuildQuestReward[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refresh = useCallback(async () => {
    const result = await api.guild.questRewards();
    setLoading(false);
    if (result.ok) { setQuests(result.data); setError(''); } else setError(result.error);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  async function claim(quest: GuildQuestReward) {
    if (busy) return;
    setBusy(quest.huntId); setError(''); setNotice('');
    try {
      const result = await api.guild.claimQuest(quest.huntId);
      if (result.ok) {
        setNotice(`${result.data.creditedDzp.toLocaleString()} DZP received.${result.data.repaymentDzp ? ` ${result.data.repaymentDzp} DZP repaid to your Guild loan.` : ''}`);
        await refresh(); onClaimed();
      } else { await refresh(); setError(result.error); }
    } catch { setError('The Guild clerk could not process your claim. Please try again.'); }
    finally { setBusy(null); }
  }
  const ready = quests.filter((quest) => !quest.claimedAt);
  return <section className="mt-7"><div className="flex flex-wrap items-center justify-between gap-4 border-y border-[var(--guild-edge)] py-5"><div><h3 className={`${display} text-xl`}>Your completed quests</h3><p className="mt-2 text-xs leading-6 text-[var(--guild-muted)]">A verified takedown earns a sealed reward. Present the contract here to claim its promised DZP once.</p></div><div className="flex items-center gap-3"><Coins size={21} className="text-[var(--guild-accent)]" /><div><p className="font-mono text-xl text-[var(--guild-accent)]">{ready.reduce((sum, quest) => sum + quest.bountyDzp, 0).toLocaleString()} DZP</p><p className="mt-1 text-[9px] uppercase tracking-widest text-[var(--guild-muted)]">{ready.length} rewards ready · before loan deductions</p></div></div><button aria-label="Refresh quest rewards" onClick={() => void refresh()} className={secondary}><RefreshCw size={14} /></button></div>
    {notice && <p role="status" className="mt-5 border border-emerald-200/20 bg-emerald-200/5 p-4 text-xs text-[var(--guild-positive)]">{notice}</p>}{error && <p role="alert" className="mt-5 text-xs text-red-200">{error}</p>}
    <div className="mt-5 space-y-3">{[...quests].sort((first, second) => Number(Boolean(first.claimedAt)) - Number(Boolean(second.claimedAt))).map((quest) => <article key={quest.huntId} className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-4 border border-[var(--guild-edge)] sm:flex sm:flex-wrap sm:gap-5 bg-white/[.025] p-4 sm:p-5"><img src={quest.coverUrl ?? '/guild/scenes/quest-board.jpg'} alt="" className="h-16 w-16 object-cover opacity-70 sm:w-24" /><div className="min-w-0 flex-1"><p className={`text-[9px] uppercase tracking-[.18em] ${quest.claimedAt ? 'text-[var(--guild-muted)]' : 'text-[var(--guild-positive)]'}`}>{quest.claimedAt ? 'Reward received' : 'Qualified takedown · ready to claim'}</p><h4 className={`${display} mt-2 text-base`}>{quest.title}</h4><p className="mt-2 text-[10px] text-[var(--guild-muted)]">{greetings[quest.kingdom]?.name ?? quest.kingdom} · {new Date(quest.earnedAt).toLocaleDateString()}</p></div><div className="col-span-2 text-left sm:text-right"><p className="font-mono text-lg text-[var(--guild-accent)]">{quest.bountyDzp.toLocaleString()} DZP</p>{quest.claimedAt && <p className="mt-1 text-[10px] text-[var(--guild-muted)]">{quest.creditedDzp?.toLocaleString()} DZP credited</p>}</div>{quest.claimedAt ? <span className="col-span-2 inline-flex items-center justify-center gap-2 text-xs text-[var(--guild-muted)] sm:w-32"><Check size={14} /> Claimed</span> : <button disabled={Boolean(busy)} onClick={() => void claim(quest)} className={`${button} col-span-2`}>{busy === quest.huntId ? 'Claiming…' : 'Claim DZP'} <ArrowRight size={14} /></button>}</article>)}</div>
    {!quests.length && <p role="status" className="py-10 text-sm text-[var(--guild-muted)]">{loading ? 'Checking your sealed contracts…' : error ? 'Reward records unavailable.' : 'No completed takedowns yet. Win a quest and return to the desk.'}</p>}<p className="mt-6 text-[10px] leading-6 text-[var(--guild-muted)]">Beatmap Challenge rewards become available after the contract closes and its winner is verified. Historical automatic payouts remain marked as claimed. Claiming never changes archived scores or your separate Duel balance.</p>
  </section>;
}

export default GuildSummons;
