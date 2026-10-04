import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../api/client';
import type { ApiHunt, HuntType } from '../../../api/beatmapHunts';

export function GuildCreateHunt({ onClose, onCreated }: { onClose: () => void; onCreated: (hunt: ApiHunt) => void }) {
  const [huntType, setHuntType] = useState<HuntType>('BEATMAP_CHALLENGE');
  const [difficultyId, setDifficultyId] = useState('');
  const [bounty, setBounty] = useState('100');
  const [target, setTarget] = useState('');
  const [myScores, setMyScores] = useState<Array<{ osuScoreId: number; score: number; accuracy: number; mods: string; pp: number | null }>>([]);
  const [loadingScores, setLoadingScores] = useState(false);
  const [description, setDescription] = useState('');
  const [challenge, setChallenge] = useState('minAccuracy');
  const [challengeValue, setChallengeValue] = useState('98');
  const [mods, setMods] = useState('NM');
  const [exactMods, setExactMods] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const normalizedMods = mods.trim().toUpperCase().replace(/[\s/+]/g, '');
    const recognizedMods = normalizedMods.match(/NM|FM|NC|PF|HD|HR|DT|HT|EZ|FL|SD|NF|SO|DA|FI|MR/g) ?? [];
    if (!recognizedMods.length || recognizedMods.join('') !== normalizedMods || (recognizedMods.length > 1 && recognizedMods.some((mod) => mod === 'NM' || mod === 'FM'))) { setError('Choose NM (No Mods), FM (Free Mods), or a valid mod combination such as HDHR.'); return; }
    const requirementNumber = Number(challengeValue);
    if (challenge !== 'fullCombo' && (!challengeValue.trim() || !Number.isFinite(requirementNumber) || requirementNumber < 0 || (challenge === 'minAccuracy' && requirementNumber > 100))) { setError('Enter a valid challenge requirement. Accuracy must be between 0 and 100.'); return; }
    setBusy(true);
    setError(null);
    const requirements: Record<string, unknown> = {};
    requirements[challenge] = challenge === 'fullCombo' ? true : requirementNumber;
    requirements.requiredMods = recognizedMods;
    requirements.exactMods = normalizedMods === 'NM' || exactMods;
    const result = await api.beatmapHunts.create({
      huntType,
      difficultyId: Number(difficultyId),
      bountyDzp: Number(bounty),
      requirements,
      description,
      targetScoreInput: huntType === 'BEATMAP_CHALLENGE' ? undefined : target,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onCreated(result.data);
  };

  const loadMyScores = async () => {
    const id = Number(difficultyId);
    if (!Number.isInteger(id) || id <= 0) return;
    setLoadingScores(true);
    const result = await api.beatmapHunts.targetScores(id);
    setLoadingScores(false);
    if (result.ok) setMyScores(result.data);
    else setError(result.error);
  };

  return (
    <div className="guild-modal-overlay fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="guild-modal-shell guild-modal-shell--compact" role="dialog" aria-modal="true" aria-label="Post a quest hunt">
        <div className="guild-modal-paper p-6 text-[#3b2b1a]">
          <div className="flex items-center justify-between"><div><div className="font-[Cinzel,Georgia,serif] text-2xl font-semibold">POST A QUEST HUNT</div><div className="text-[9px] font-black uppercase tracking-[.25em] opacity-55">The Guild classifies the poster automatically</div></div><button aria-label="Close hunt form" onClick={onClose}><X /></button></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {([
              ['BEATMAP_CHALLENGE', 'Beatmap Hunt'],
              ['BEAT_MY_SCORE', 'Beat My Score'],
              ['SNIPE_SCORE', 'Snipe This Score'],
            ] as Array<[HuntType, string]>).map(([value, label]) => (
              <button key={value} onClick={() => setHuntType(value)} className={'border p-3 text-left ' + (huntType === value ? 'border-[#3b2b1a] bg-[#b99c77]/35' : 'border-[#6e4a2d]/20 bg-transparent')}>
                <div className="text-[10px] font-black">{label}</div>
                <div className="mt-1 text-[8px] opacity-55">{value === 'BEATMAP_CHALLENGE' ? 'Highest qualifying score wins at expiry.' : 'First qualifying score takes the bounty.'}</div>
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-[9px] font-black uppercase tracking-wider">Beatmap difficulty ID<input value={difficultyId} onChange={(e) => setDifficultyId(e.target.value)} placeholder="e.g. 5606522" className="mt-1 w-full border border-[#6e4a2d]/30 bg-white/40 px-3 py-2 text-sm outline-none" /></label>
            <label className="text-[9px] font-black uppercase tracking-wider">Bounty (minimum 100 DZP)<input value={bounty} onChange={(e) => setBounty(e.target.value)} type="number" min="100" className="mt-1 w-full border border-[#6e4a2d]/30 bg-white/40 px-3 py-2 text-sm outline-none" /></label>
          </div>
          {huntType !== 'BEATMAP_CHALLENGE' && <div className="mt-3 border border-[#6e4a2d]/20 bg-[#b99c77]/15 p-3"><div className="flex items-end justify-between gap-2"><label className="min-w-0 flex-1 text-[9px] font-black uppercase tracking-wider">Target score URL / ID<input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="https://osu.ppy.sh/scores/3818843414" className="mt-1 w-full border border-[#6e4a2d]/30 bg-white/40 px-3 py-2 text-sm outline-none" /></label><button type="button" onClick={() => void loadMyScores()} disabled={loadingScores || !difficultyId} className="border border-[#6e4a2d]/30 px-3 py-2 text-[9px] font-black disabled:opacity-40">{loadingScores ? 'LOADING' : 'LOAD MY SCORES'}</button></div>{myScores.length > 0 && <label className="mt-3 block text-[9px] font-black uppercase tracking-wider">Verified scores from your osu! account<select defaultValue="" onChange={(e) => { if (e.target.value) setTarget(e.target.value); }} className="mt-1 w-full border border-[#6e4a2d]/30 bg-white/40 px-3 py-2 text-sm outline-none"><option value="">Choose a score…</option>{myScores.map((score) => <option key={score.osuScoreId} value={String(score.osuScoreId)}>{score.score.toLocaleString()} · {score.accuracy.toFixed(2)}% · {score.mods || 'NM'} · {score.pp ?? 0}pp</option>)}</select></label>}</div>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-[9px] font-black uppercase tracking-wider">One Challenge Requirement<select value={challenge} onChange={(event) => { setChallenge(event.target.value); setChallengeValue(event.target.value === 'minAccuracy' ? '98' : '0'); }} className="mt-1 w-full border border-[#6e4a2d]/30 bg-white/40 px-3 py-2 text-sm outline-none"><option value="minAccuracy">Minimum accuracy</option><option value="maxMisses">Maximum misses</option><option value="minCombo">Minimum combo</option><option value="minScore">Minimum score</option><option value="minPp">Minimum PP</option><option value="fullCombo">Full Combo</option></select></label>
            {challenge !== 'fullCombo' && <label className="text-[9px] font-black uppercase tracking-wider">Requirement value<input value={challengeValue} onChange={(event) => setChallengeValue(event.target.value)} type="number" min="0" max={challenge === 'minAccuracy' ? 100 : undefined} step={challenge === 'minAccuracy' || challenge === 'minPp' ? '0.01' : '1'} className="mt-1 w-full border border-[#6e4a2d]/30 bg-white/40 px-3 py-2 text-sm outline-none" /></label>}
            <label className="text-[9px] font-black uppercase tracking-wider">One Mod Requirement<input value={mods} onChange={(e) => setMods(e.target.value)} placeholder="NM, FM, or HDHR" className="mt-1 w-full border border-[#6e4a2d]/30 bg-white/40 px-3 py-2 text-sm uppercase outline-none" /><span className="mt-1 block text-[9px] font-normal normal-case">NM = No Mods · FM = Free Mods</span></label>
          </div>
          <div className="mt-3 text-[10px] font-black uppercase"><label className="flex items-center gap-2"><input type="checkbox" checked={exactMods || mods.trim().toUpperCase() === 'NM'} disabled={['NM', 'FM'].includes(mods.trim().toUpperCase())} onChange={(e) => setExactMods(e.target.checked)} /> Exact mods</label></div>
          <label className="mt-3 block text-[9px] font-black uppercase tracking-wider">Poster notes<textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3} className="mt-1 w-full resize-none border border-[#6e4a2d]/30 bg-white/40 px-3 py-2 text-sm outline-none" /></label>
          {error && <div className="mt-3 border border-red-900/20 bg-red-900/5 p-2 text-xs font-bold text-red-900">{error}</div>}
          <button disabled={busy || !Number.isInteger(Number(difficultyId)) || Number(difficultyId) <= 0 || Number(bounty) < 100 || !mods.trim() || (huntType !== 'BEATMAP_CHALLENGE' && !target.trim())} onClick={() => void submit()} className="mt-5 w-full bg-[#3b2b1a] py-3 text-xs font-black uppercase tracking-[.2em] text-[#f0dfbf] disabled:opacity-40">{busy ? 'Guild is sealing the poster…' : 'Publish Quest Poster'}</button>
        </div>
      </div>
    </div>
  );
}
