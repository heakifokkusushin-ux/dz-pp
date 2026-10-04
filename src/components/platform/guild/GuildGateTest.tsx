import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, LockKeyhole, Shield, RefreshCw } from 'lucide-react';
import { api } from '../../../api/client';
import type { GuildGateStatus, GuildGateTemplate } from '../../../api/guild';
import { guildDemoEvent, isGuildDemoActive } from '../../../lib/guildDemo';

const ranks = ['IRON', 'COPPER', 'SILVER', 'GOLD', 'PLATINUM', 'MITHRIL', 'ORICHALCUM', 'ADAMANTITE'];
const display = 'font-[Cinzel,Georgia,serif]';
const input = 'w-full border border-[var(--guild-edge)] bg-black/20 px-3 py-3 text-xs text-[var(--guild-ink)] outline-amber-200';
const button = 'inline-flex items-center justify-center gap-2 border border-[var(--guild-edge)] bg-[var(--guild-accent)] px-4 py-3 text-xs font-semibold text-[var(--guild-button-ink)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40';
const challengeNames: Record<string, string> = { minAccuracy: 'Minimum accuracy (%)', maxMisses: 'Maximum misses', minCombo: 'Minimum combo', minScore: 'Minimum score', minPp: 'Minimum PP', fullCombo: 'Full Combo' };

export function GuildGateTest({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<GuildGateStatus | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [score, setScore] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const result = await api.guild.gateTest();
    if (result.ok) { setStatus(result.data); setError(''); } else setError(result.error);
  }, []);
  useEffect(() => {
    void refresh();
    window.addEventListener(guildDemoEvent, refresh);
    return () => window.removeEventListener(guildDemoEvent, refresh);
  }, [refresh]);
  const gate = status?.gates.find((test) => test.target_rank === status.nextRank);
  const expReady = status?.requiredExp != null && status.exp >= status.requiredExp;
  const ready = Boolean(gate?.enabled && expReady && status?.progressionSatisfied && !status.passed && !status.inTransit);
  async function submit() {
    if (!ready || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.guild.importGateTest(score.trim());
      if (result.ok) {
        setNotice(result.data.reviewPending ? 'Gate passed. Your Adamantite Tribunal review is now pending.' : `${isGuildDemoActive() ? 'Simulated gate passed' : 'Verified gate passed'}. Your ${result.data.rank} badge is ready.`);
        setScore(''); await refresh(); onChanged();
      } else setError(result.error);
    } catch { setError('The gate registrar could not be reached. Please retry.'); }
    finally { setBusy(false); }
  }
  return <section className="mt-7">
    <div className="flex items-center justify-between gap-4"><div><p className="text-[10px] uppercase tracking-[.22em] text-[var(--guild-accent)]/60">Seven thresholds · no shortcuts</p><h3 className={`${display} mt-3 text-2xl`}>The Gate Test</h3></div><button aria-label="Refresh Gate Test" onClick={() => void refresh()} className="border border-white/15 p-3"><RefreshCw size={15} /></button></div>
    <p className="mt-4 max-w-2xl text-xs leading-6 text-[var(--guild-muted)]">Every badge upgrade has its own beatmap trial, configured by Guild administration. Earn the required EXP, complete your Guild achievements, then pass the current test. This is not the one-time onboarding placement exam.</p>
    <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{ranks.slice(1).map((rank, index) => <div key={rank} className={`border p-3 text-center ${status?.nextRank === rank ? 'border-[var(--guild-edge)] bg-[var(--guild-accent)]/10' : 'border-white/10 bg-white/[.02]'}`}><img src={`/guild/badges/${rank.toLowerCase()}.png`} alt={rank} className="mx-auto h-12 w-12 object-contain" /><p className="mt-3 text-[9px] text-[var(--guild-muted)]">{ranks[index]} →</p><p className="mt-1 text-[10px] text-[var(--guild-accent)]">{rank}</p></div>)}</div>
    {status && <div className="mt-6 border border-[var(--guild-edge)] bg-white/[.025] p-5 sm:p-7"><div className="flex flex-wrap items-start justify-between gap-4"><div><span className="text-[9px] uppercase tracking-[.2em] text-[var(--guild-accent)]/60">{status.currentRank} {status.nextRank && `→ ${status.nextRank}`}</span><h4 className={`${display} mt-3 text-xl`}>{status.nextRank ? gate?.title ?? 'Awaiting an appointed trial' : 'You have reached Adamantite'}</h4></div><Shield className="text-[var(--guild-accent)]" size={28} /></div>
      {status.nextRank && <><div className="my-5 grid gap-3 sm:grid-cols-3">{[[expReady, `${status.exp.toLocaleString()} / ${status.requiredExp?.toLocaleString() ?? '—'} EXP`], [status.progressionSatisfied, 'Guild achievements'], [status.passed, 'Beatmap Gate Test']].map(([done, label]) => <div key={String(label)} className="flex items-center gap-2 border border-white/10 px-3 py-3 text-[10px]">{done ? <Check size={13} className="text-[var(--guild-positive)]" /> : <LockKeyhole size={13} className="text-[var(--guild-muted)]" />}{label}</div>)}</div><p className="text-[10px] leading-6 text-[var(--guild-muted)]">{status.progressionReason}</p>
        {gate?.enabled && gate.difficulty_id ? <><a href={`https://osu.ppy.sh/beatmaps/${gate.difficulty_id}`} target="_blank" rel="noreferrer" className="mt-4 inline-block text-xs text-[var(--guild-accent)] underline underline-offset-4">Open Gate beatmap #{gate.difficulty_id} ↗</a><div className="mt-4 flex flex-wrap gap-2">{Object.entries(gate.requirements).filter(([key]) => key !== 'exactMods').map(([key, value]) => <span key={key} className="border border-[var(--guild-edge)] px-3 py-2 text-[10px] text-[var(--guild-accent)]">{key === 'requiredMods' ? (Array.isArray(value) && value.includes('NM') ? 'NM · No Mods' : `Mods: ${Array.isArray(value) ? value.join(' / ') : value}`) : `${challengeNames[key] ?? key}: ${value}`}</span>)}</div><form className="mt-6" onSubmit={(event) => { event.preventDefault(); void submit(); }}><label className="text-xs">Gate Test score URL or ID<input value={score} onChange={(event) => setScore(event.target.value)} placeholder="https://osu.ppy.sh/scores/123456" required disabled={!ready || busy} className={`${input} mt-2`} /></label><button disabled={!ready || busy || !score.trim()} className={`${button} mt-3`}>{busy ? 'Verifying your trial…' : 'Submit Gate Test'} <ArrowRight size={14} /></button></form></> : <p className="mt-5 border border-white/10 p-4 text-xs leading-6 text-[var(--guild-muted)]">The Guild administration has not published this gate yet. Promotion waits until an official beatmap test is configured.</p>}
        {status.passed && <p className="mt-4 text-xs text-[var(--guild-positive)]">This gate has been passed. Awaiting final rank review.</p>}
        {status.inTransit && <p className="mt-4 text-xs text-[var(--guild-accent)]">Finish your journey before taking a Gate Test.</p>}
        <p className="mt-5 text-[10px] leading-6 text-[var(--guild-muted)]">Scores must belong to your account and be played after entering this rank and after the latest test configuration. Passing does not award DZP or change your Duel balance. Adamantite still requires Tribunal approval.</p>
      </>}
    </div>}
    {notice && <p role="status" className="mt-5 text-xs leading-6 text-[var(--guild-positive)]">{notice}</p>}{error && <p role="alert" className="mt-5 text-xs leading-6 text-red-200">{error}</p>}{!status && !error && <p role="status" className="mt-6 text-xs text-[var(--guild-muted)]">Opening the Gate register…</p>}
  </section>;
}

function GateEditor({ gate, onSaved }: { gate: GuildGateTemplate; onSaved: () => Promise<void> }) {
  const challenge = Object.keys(challengeNames).find((key) => gate.requirements[key] !== undefined) ?? 'minAccuracy';
  const [difficultyId, setDifficultyId] = useState(String(gate.difficulty_id ?? ''));
  const [requirement, setRequirement] = useState(challenge);
  const [value, setValue] = useState(String(gate.requirements[challenge] ?? 98));
  const [mods, setMods] = useState(Array.isArray(gate.requirements.requiredMods) ? gate.requirements.requiredMods.join(' ') : 'NM');
  const [enabled, setEnabled] = useState(gate.enabled);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await api.guildAdmin.updateGateTest(gate.target_rank, { difficultyId: Number(difficultyId), enabled, requirements: { [requirement]: requirement === 'fullCombo' ? true : Number(value), requiredMods: mods.split(' '), exactMods: true } });
      if (result.ok) { await onSaved(); setMessage('Gate configuration saved. A new revision is published.'); } else setMessage(result.error);
    } catch { setMessage('The configuration could not be saved. Please retry.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="mt-6 border border-[var(--guild-edge)] bg-[#141918] p-5 sm:p-7"><div className="flex items-start justify-between gap-4"><div><p className="text-[9px] uppercase tracking-widest text-[var(--guild-accent)]/60">Official rank transition · revision {gate.revision}</p><h4 className={`${display} mt-3 text-xl text-[var(--guild-ink)]`}>Configure the {gate.target_rank} Gate</h4></div><img src={`/guild/badges/${gate.target_rank.toLowerCase()}.png`} alt="" className="h-16 w-16 object-contain" /></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="text-xs text-[var(--guild-muted)]">Beatmap difficulty ID<input type="number" min={1} required value={difficultyId} onChange={(event) => setDifficultyId(event.target.value)} className={`${input} mt-2`} /></label><label className="text-xs text-[var(--guild-muted)]">Challenge Requirement<select value={requirement} onChange={(event) => { setRequirement(event.target.value); setValue(event.target.value === 'minAccuracy' ? '98' : '0'); }} className={`${input} mt-2`}>{Object.entries(challengeNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>{requirement !== 'fullCombo' && <label className="text-xs text-[var(--guild-muted)]">Requirement value<input type="number" min={0} max={requirement === 'minAccuracy' ? 100 : undefined} step={['minAccuracy', 'minPp'].includes(requirement) ? '0.01' : '1'} required value={value} onChange={(event) => setValue(event.target.value)} className={`${input} mt-2`} /></label>}<label className="text-xs text-[var(--guild-muted)]">Mod Requirement<select value={mods} onChange={(event) => setMods(event.target.value)} className={`${input} mt-2`}>{['NM', 'FM', 'HD', 'HR', 'HD HR', 'DT', 'HD DT', 'HD HR DT'].map((mod) => <option key={mod} value={mod}>{mod === 'NM' ? 'NM · No Mods' : mod}</option>)}</select></label></div><label className="mt-5 flex items-center gap-2 text-xs text-[var(--guild-muted)]"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Publish this Gate Test</label><p className="mt-4 text-[10px] leading-6 text-[var(--guild-muted)]">One challenge and one mod requirement per gate. Saving verifies the beatmap with osu! and invalidates unconsumed passes from older revisions. No rank or EXP is granted by configuration.</p><button disabled={busy} className={`${button} mt-5`}>{busy ? 'Saving…' : 'Save Gate Test'}</button>{message && <p role="status" className="mt-4 text-xs text-[var(--guild-accent)]">{message}</p>}</form>;
}

export function GuildGateAdministration() {
  const [gates, setGates] = useState<GuildGateTemplate[]>([]);
  const [selected, setSelected] = useState('COPPER');
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    const result = await api.guildAdmin.gateTests();
    if (result.ok) { setGates(result.data); setError(''); } else setError(result.error);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const gate = gates.find((test) => test.target_rank === selected);
  return <section className="my-7 [--guild-accent:#fde68a] [--guild-button-ink:#1c1917] [--guild-ink:#e9e3d5] [--guild-muted:#a8a29e] [--guild-edge:#fde68a33] [--guild-positive:#a7f3d0] border-y border-[var(--guild-edge)] py-6 text-[var(--guild-ink)]"><p className="text-[10px] uppercase tracking-[.2em] text-[var(--guild-accent)]/60">Guild administration · progression authority</p><h3 className={`${display} mt-3 text-2xl`}>The Seven Gate Tests</h3><p className="mt-3 text-xs leading-6 text-[var(--guild-muted)]">Appoint one official beatmap for each badge upgrade. Unpublished gates block promotion; existing EXP, hunt achievements and Adamantite review remain required.</p><div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{gates.map((test) => <button key={test.target_rank} onClick={() => setSelected(test.target_rank)} aria-pressed={test.target_rank === selected} className={`border p-3 text-center ${test.target_rank === selected ? 'border-amber-200 bg-[var(--guild-accent)]/10' : 'border-white/15'}`}><img src={`/guild/badges/${test.target_rank.toLowerCase()}.png`} alt="" className="mx-auto h-10 w-10 object-contain" /><span className="mt-3 block text-[9px]">{test.target_rank}</span><span className={`mt-2 block text-[9px] ${test.enabled ? 'text-[var(--guild-positive)]' : 'text-[var(--guild-muted)]'}`}>{test.enabled ? 'Published' : 'Not published'}</span></button>)}</div>{gate && <GateEditor key={gate.target_rank} gate={gate} onSaved={refresh} />}{error && <p role="alert" className="mt-5 text-xs text-red-200">{error}</p>}</section>;
}

export default GuildGateTest;
