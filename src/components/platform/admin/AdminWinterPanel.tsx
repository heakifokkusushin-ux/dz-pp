import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Clock3, Eye, Megaphone, RefreshCw, Save, Send, Snowflake } from 'lucide-react';
import { api } from '../../../api/client';
import type { ApiWinterAdminData, ApiWinterDay, ApiWinterRequirements } from '../../../api/types';

const inputClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/50';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-200 px-4 py-2.5 text-xs font-black text-slate-950 transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-40';
const localParts = (iso: string) => {
  const date = new Date(iso);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return { time };
};
const mods = (value: string) => value.split(',').map((item) => item.trim().toUpperCase()).filter(Boolean);
const optionalNumber = (value: string) => value.trim() === '' ? undefined : Number(value);
const editionDayDate = (startDate: string, dayNumber: number) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 20) return '';
  const date = new Date(`${startDate}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== startDate) return '';
  date.setUTCDate(date.getUTCDate() + dayNumber - 1);
  return date.toISOString().slice(0, 10);
};

export function AdminWinterPanel() {
  const [data, setData] = useState<ApiWinterAdminData | null>(null);
  const [editionId, setEditionId] = useState<number | null>(null);
  const [dayId, setDayId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);

  const [newName, setNewName] = useState('osu!Winter');
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('18:00');
  const [editionName, setEditionName] = useState('');
  const [editionDate, setEditionDate] = useState('');
  const [editionTime, setEditionTime] = useState('18:00');

  const [beatmapId, setBeatmapId] = useState('');
  const [modRequirement, setModRequirement] = useState('NM');
  const [ordering, setOrdering] = useState<ApiWinterRequirements['challengeRequirement']>('Top #1 Score');
  const [minAccuracy, setMinAccuracy] = useState('');
  const [maxMisses, setMaxMisses] = useState('');
  const [minCombo, setMinCombo] = useState('');
  const [fullCombo, setFullCombo] = useState(false);
  const [requiredMods, setRequiredMods] = useState('');
  const [forbiddenMods, setForbiddenMods] = useState('');
  const [publishMode, setPublishMode] = useState<'automatic' | 'manual'>('automatic');
  const [scheduleOverridden, setScheduleOverridden] = useState(false);
  const [publishTime, setPublishTime] = useState('18:00');

  const [webhookUrl, setWebhookUrl] = useState('');
  const [clearWebhook, setClearWebhook] = useState(false);
  const [dailyEnabled, setDailyEnabled] = useState(true);
  const [standingsEnabled, setStandingsEnabled] = useState(true);
  const [leaderEnabled, setLeaderEnabled] = useState(true);
  const [previewKind, setPreviewKind] = useState<'daily' | 'standings' | 'leader'>('daily');
  const [previewText, setPreviewText] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [announcementPreview, setAnnouncementPreview] = useState('');

  const selectedEdition = data?.editions.find((edition) => edition.id === editionId) ?? data?.editions[0] ?? null;
  const selectedDay = selectedEdition?.days.find((day) => day.id === dayId) ?? selectedEdition?.days[0] ?? null;
  const editable = selectedDay?.status === 'draft';
  const canEditEdition = selectedEdition !== null && selectedEdition.status !== 'completed';
  const startDateLocked = selectedEdition?.days.some((day) => day.status !== 'draft') ?? false;

  const load = async () => {
    setLoading(true);
    const result = await api.winter.admin();
    if (result.ok) {
      setData(result.data);
      setEditionId((current) => current && result.data.editions.some((edition) => edition.id === current) ? current : result.data.editions[0]?.id ?? null);
      setDailyEnabled(result.data.discord.dailyReleaseEnabled);
      setStandingsEnabled(result.data.discord.provisionalStandingsEnabled);
      setLeaderEnabled(result.data.discord.firstPlaceChangesEnabled);
      setError('');
    } else setError(result.error);
    setLoading(false);
  };

  useEffect(() => { void load(); }, [reload]);

  useEffect(() => {
    if (!selectedEdition) return;
    setEditionName(selectedEdition.name);
    setEditionDate(selectedEdition.startDate);
    setEditionTime(selectedEdition.publishTime);
    setDayId((current) => current && selectedEdition.days.some((day) => day.id === current) ? current : selectedEdition.days[0]?.id ?? null);
  }, [selectedEdition?.id]);

  useEffect(() => {
    if (!selectedDay) return;
    const local = localParts(selectedDay.scheduledAt);
    const requirements = selectedDay.requirements ?? {};
    setBeatmapId(selectedDay.beatmapId ? String(selectedDay.beatmapId) : '');
    setModRequirement(selectedDay.modRequirement || 'NM');
    setOrdering(requirements.challengeRequirement ?? 'Top #1 Score');
    setMinAccuracy(requirements.minAccuracy === undefined ? '' : String(requirements.minAccuracy));
    setMaxMisses(requirements.maxMisses === undefined ? '' : String(requirements.maxMisses));
    setMinCombo(requirements.minCombo === undefined ? '' : String(requirements.minCombo));
    setFullCombo(requirements.fullCombo === true);
    setRequiredMods((requirements.requiredMods ?? []).join(', '));
    setForbiddenMods((requirements.forbiddenMods ?? []).join(', '));
    setPublishMode(selectedDay.publishMode);
    setScheduleOverridden(selectedDay.scheduleOverridden);
    setPublishTime(local.time);
  }, [selectedDay?.id]);

  const act = async (work: () => Promise<{ ok: boolean; error?: string }>, success: string) => {
    setBusy(true); setError(''); setNotice('');
    const result = await work();
    if (result.ok) { setNotice(success); await load(); }
    else setError(result.error ?? 'The request failed.');
    setBusy(false);
  };

  const createEdition = () => act(async () => {
    const result = await api.winter.createEdition({ name: newName, startDate: newDate, publishTime: newTime });
    if (result.ok) setEditionId(result.data.id);
    return result;
  }, 'Winter edition created. Configure all 20 beatmaps before activating it.');

  const saveEdition = () => selectedEdition && act(
    () => api.winter.updateEdition(selectedEdition.id, { name: editionName, startDate: editionDate, publishTime: editionTime }),
    'Edition schedule saved. Non-overridden days now use the edition-wide publish time.',
  );

  const saveDay = () => selectedDay && act(async () => {
    const requirements: ApiWinterRequirements = {
      challengeRequirement: ordering,
      ...(optionalNumber(minAccuracy) === undefined ? {} : { minAccuracy: optionalNumber(minAccuracy) }),
      ...(optionalNumber(maxMisses) === undefined ? {} : { maxMisses: optionalNumber(maxMisses) }),
      ...(optionalNumber(minCombo) === undefined ? {} : { minCombo: optionalNumber(minCombo) }),
      fullCombo,
      requiredMods: mods(requiredMods),
      forbiddenMods: mods(forbiddenMods),
    };
    // Day dates are fixed by the edition's consecutive 20-day calendar.
    // Per-day overrides change only the local publish time.
    const dayDate = editionDayDate(selectedEdition!.startDate, selectedDay.dayNumber);
    if (!dayDate) return { ok: false, error: 'This edition has an invalid Day 1 date. Refresh the panel; if the problem remains, correct the edition date before saving.' };
    const dayTime = scheduleOverridden ? publishTime : selectedEdition!.publishTime;
    const scheduledAt = new Date(`${dayDate}T${dayTime}:00+01:00`).toISOString();
    return await api.winter.updateDay(selectedDay.id, { beatmapId: Number(beatmapId), modRequirement, requirements, publishMode, scheduledAt, scheduleOverridden });
  }, `Day ${selectedDay.dayNumber} saved. Published challenges cannot be edited.`);

  const activate = () => selectedEdition && act(() => api.winter.activate(selectedEdition.id), 'Edition activated. Automatic days will publish at their scheduled times.');
  const publish = () => selectedDay && act(() => api.winter.publishDay(selectedDay.id), `Day ${selectedDay.dayNumber} published.`);

  const saveDiscord = () => act(async () => {
    const result = await api.winter.saveDiscord({ webhookUrl, clearWebhook, dailyReleaseEnabled: dailyEnabled, provisionalStandingsEnabled: standingsEnabled, firstPlaceChangesEnabled: leaderEnabled });
    if (result.ok) { setWebhookUrl(''); setClearWebhook(false); }
    return result;
  }, 'Discord settings saved. The webhook URL is never displayed again.');
  const testDiscord = () => act(() => api.winter.testDiscord(), 'Test message sent to Discord.');
  const loadPreview = async () => {
    if (!selectedDay && previewKind !== 'standings') return;
    const result = await api.winter.preview(previewKind, previewKind === 'standings' ? undefined : selectedDay?.id);
    if (result.ok) { setPreviewText(result.data.content); setError(''); }
    else setError(result.error);
  };
  const sendAnnouncement = () => selectedEdition && act(() => api.winter.announcement(selectedEdition.id, announcement), 'Announcement posted to Winter updates.');

  return (
    <div className="space-y-6">
      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-xs text-rose-200"><AlertCircle size={15} className="mt-0.5 shrink-0" />{error}</div>}
      {notice && <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-300/20 bg-emerald-300/5 p-3 text-xs text-emerald-200"><Check size={15} />{notice}</div>}
      <div className="flex items-center justify-between"><div><div className="flex items-center gap-2 text-cyan-200"><Snowflake size={17} /><span className="text-[10px] font-black uppercase tracking-[.25em]">Event management</span></div><h2 className="mt-1 text-xl font-black text-white">osu!Winter</h2></div><button onClick={() => setReload((n) => n + 1)} className="rounded-lg border border-slate-700 p-2 text-slate-400 hover:text-white" aria-label="Refresh Winter data"><RefreshCw size={15} /></button></div>

      <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
        <h3 className="text-sm font-black text-white">Create a reusable edition</h3>
        <div className="mt-4 grid gap-3 md:grid-cols-3"><label className="text-[11px] text-slate-400">Edition name<input className={inputClass} value={newName} onChange={(event) => setNewName(event.target.value)} /></label><label className="text-[11px] text-slate-400">Day 1 date<input type="date" className={inputClass} value={newDate} onChange={(event) => setNewDate(event.target.value)} />{newDate && <span className="mt-1 block text-[10px] text-slate-500">20-day event ends {editionDayDate(newDate, 20)}</span>}</label><label className="text-[11px] text-slate-400">Default daily publish time · Algeria<input type="time" className={inputClass} value={newTime} onChange={(event) => setNewTime(event.target.value)} /></label></div>
        <button disabled={busy || !newDate || newName.trim().length < 3} onClick={() => void createEdition()} className={`${buttonClass} mt-4`}><Snowflake size={14} />Create 20-day edition</button>
      </section>

      {loading && <p className="py-6 text-sm text-slate-500">Loading Winter configuration…</p>}
      {!loading && data && selectedEdition && <>
        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-black text-white">Edition settings</h3><select className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white" value={selectedEdition.id} onChange={(event) => setEditionId(Number(event.target.value))}>{data.editions.map((edition) => <option key={edition.id} value={edition.id}>{edition.name} · {edition.status}</option>)}</select></div>
        <div className="mt-4 grid gap-3 md:grid-cols-3"><label className="text-[11px] text-slate-400">Edition name<input disabled={!canEditEdition} className={inputClass} value={editionName} onChange={(event) => setEditionName(event.target.value)} /></label><label className="text-[11px] text-slate-400">Start date · Day 1<input disabled={!canEditEdition || startDateLocked} type="date" className={inputClass} value={editionDate} onChange={(event) => setEditionDate(event.target.value)} /><span className="mt-1 block text-[10px] text-slate-500">Day 20 · {editionDayDate(editionDate, 20) || 'Invalid or unavailable start date'}</span></label><label className="text-[11px] text-slate-400">Default publish time · Africa/Algiers<input disabled={!canEditEdition} type="time" className={inputClass} value={editionTime} onChange={(event) => setEditionTime(event.target.value)} /></label></div>
          <div className="mt-4 flex flex-wrap gap-2"><button disabled={busy || !canEditEdition} onClick={() => void saveEdition()} className={buttonClass}><Save size={14} />Save edition schedule</button>{selectedEdition.status === 'draft' && <button disabled={busy || selectedEdition.days.some((day) => !day.beatmapId)} onClick={() => void activate()} className="rounded-lg border border-emerald-300/30 px-4 py-2.5 text-xs font-bold text-emerald-200 disabled:opacity-40">Activate edition</button>}<span className="self-center text-[10px] text-slate-500">{selectedEdition.days.filter((day) => day.beatmapId).length}/20 maps configured · {selectedEdition.status}</span></div>
        </section>

        {selectedEdition.status === 'completed' && selectedEdition.standingsFinal && <StandingTieResolver
          editionId={selectedEdition.id}
          standings={selectedEdition.standings}
          busy={busy}
          onResolve={(userIds) => void act(() => api.winter.resolveStandingTie(selectedEdition.id, userIds), 'Overall Winter standings tie resolved.')}
        />}

        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-black text-white">Daily challenges</h3><select className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white" value={selectedDay?.id ?? ''} onChange={(event) => setDayId(Number(event.target.value))}>{selectedEdition.days.map((day) => <option key={day.id} value={day.id}>Day {day.dayNumber} · {day.status}</option>)}</select></div>
          {selectedDay && <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-400">{selectedDay.title ?? 'No beatmap configured'} {selectedDay.publishedAt ? `· Published ${new Date(selectedDay.publishedAt).toLocaleString()}` : ''}</p><span className="rounded-md border border-slate-700 px-2 py-1 text-[10px] uppercase text-slate-400">{selectedDay.status}</span></div>
            <fieldset disabled={selectedDay.status !== 'draft'} className="mt-4 space-y-4 disabled:opacity-60">
              <div className="grid gap-3 md:grid-cols-3"><label className="text-[11px] text-slate-400">osu! beatmap difficulty ID<input type="number" min="1" className={inputClass} value={beatmapId} onChange={(event) => setBeatmapId(event.target.value)} placeholder="e.g. 123456" /></label><label className="text-[11px] text-slate-400">Exact mod requirement<input className={inputClass} value={modRequirement} onChange={(event) => setModRequirement(event.target.value.toUpperCase())} placeholder="NM, HD, HDHR, FM" /></label><label className="text-[11px] text-slate-400">Publishing mode<select className={inputClass} value={publishMode} onChange={(event) => setPublishMode(event.target.value as 'automatic' | 'manual')}><option value="automatic">Automatic</option><option value="manual">Manual</option></select></label></div>
              <label className="flex items-center gap-2 text-xs text-slate-300"><input disabled={!editable} type="checkbox" checked={scheduleOverridden} onChange={(event) => setScheduleOverridden(event.target.checked)} className="accent-cyan-300" />Override the edition-wide publish time for this day</label>
              <div className="grid gap-3 md:grid-cols-3"><div className="text-[11px] text-slate-400">Publish date · Algeria<div className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-300">{editionDayDate(selectedEdition.startDate, selectedDay.dayNumber)}<p className="mt-1 text-[10px] text-slate-500">Fixed by the 20-day event calendar</p></div></div><label className="text-[11px] text-slate-400">Publish time · Algeria<input disabled={!editable || !scheduleOverridden} type="time" className={inputClass} value={publishTime} onChange={(event) => setPublishTime(event.target.value)} /><span className="mt-1 block text-[10px] text-slate-500">{scheduleOverridden ? 'Individual time override' : `Using edition default · ${selectedEdition.publishTime}`}</span></label><label className="text-[11px] text-slate-400">Leaderboard ordering<select disabled={!editable} className={inputClass} value={ordering} onChange={(event) => setOrdering(event.target.value as ApiWinterRequirements['challengeRequirement'])}><option>Top #1 Score</option><option>Best Accuracy</option><option>Lowest Miss Count</option><option>Full Combo</option></select></label></div>
              <div className="grid gap-3 md:grid-cols-3"><label className="text-[11px] text-slate-400">Minimum accuracy (%)<input type="number" min="0" max="100" step="0.01" className={inputClass} value={minAccuracy} onChange={(event) => setMinAccuracy(event.target.value)} placeholder="Optional" /></label><label className="text-[11px] text-slate-400">Maximum misses<input type="number" min="0" step="1" className={inputClass} value={maxMisses} onChange={(event) => setMaxMisses(event.target.value)} placeholder="Optional" /></label><label className="text-[11px] text-slate-400">Minimum combo<input type="number" min="0" step="1" className={inputClass} value={minCombo} onChange={(event) => setMinCombo(event.target.value)} placeholder="Optional" /></label></div>
              <div className="grid gap-3 md:grid-cols-2"><label className="text-[11px] text-slate-400">Additional required mods · comma separated<input className={inputClass} value={requiredMods} onChange={(event) => setRequiredMods(event.target.value)} placeholder="HD, HR" /></label><label className="text-[11px] text-slate-400">Forbidden mods · comma separated<input className={inputClass} value={forbiddenMods} onChange={(event) => setForbiddenMods(event.target.value)} placeholder="EZ, NF" /></label></div>
              <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={fullCombo} onChange={(event) => setFullCombo(event.target.checked)} className="accent-cyan-300" />Enforce Full Combo as an additional condition</label>
            </fieldset>
            <div className="mt-4 flex flex-wrap gap-2">{selectedDay.status === 'draft' && <button disabled={busy || !beatmapId || (scheduleOverridden && !publishTime)} onClick={() => void saveDay()} className={buttonClass}><Save size={14} />Save day configuration</button>}{selectedDay.status === 'draft' && selectedDay.beatmapId && <button disabled={busy} onClick={() => void publish()} className="rounded-lg border border-amber-300/30 px-4 py-2.5 text-xs font-bold text-amber-100">Publish now</button>}</div>
            {selectedDay.status !== 'draft' && <p className="mt-3 text-[10px] text-amber-200">This daily challenge is published and cannot be edited.</p>}
            {selectedDay.status === 'locked' && selectedDay.winnerStatus === 'needs_resolution' && <WinnerResolver day={selectedDay} onResolve={(userId) => void act(() => api.winter.resolveWinner(selectedDay.id, userId), 'Daily winner resolved.')} busy={busy} />}
          </>}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <div className="flex items-center gap-2"><Megaphone size={16} className="text-cyan-200" /><h3 className="text-sm font-black text-white">Announcements</h3></div>
          <textarea className={`${inputClass} min-h-24`} value={announcement} onChange={(event) => { setAnnouncement(event.target.value); setAnnouncementPreview(event.target.value); }} placeholder="Write an osu!Winter update for players…" />
          <div className="mt-2 rounded-lg border border-slate-800 bg-black/20 p-3"><p className="mb-2 text-[9px] font-bold uppercase tracking-wider text-slate-500">Message preview</p><p className="whitespace-pre-wrap text-xs leading-5 text-slate-300">{announcementPreview || 'Your announcement preview will appear here.'}</p></div>
          <button disabled={busy || announcement.trim().length < 3} onClick={() => void sendAnnouncement()} className={`${buttonClass} mt-3`}><Send size={13} />Post announcement</button>
        </section>
      </>}

      <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
        <h3 className="text-sm font-black text-white">Discord webhook configuration</h3>
        <p className="mt-1 text-[10px] text-slate-500">Webhook URLs are stored server-side and are never returned to the browser.</p>
        <label className="mt-4 block text-[11px] text-slate-400">Webhook URL<input type="password" autoComplete="new-password" className={inputClass} value={webhookUrl} onChange={(event) => setWebhookUrl(event.target.value)} placeholder={data?.discord.configured ? 'Configured — enter a new URL to replace it' : 'https://discord.com/api/webhooks/…'} /></label>
        <label className="mt-3 flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={clearWebhook} onChange={(event) => setClearWebhook(event.target.checked)} className="accent-cyan-300" />Remove the currently configured webhook</label>
        <div className="mt-4 grid gap-2 sm:grid-cols-3"><Toggle label="Daily release announcements" checked={dailyEnabled} onChange={setDailyEnabled} /><Toggle label="Provisional overall standings" checked={standingsEnabled} onChange={setStandingsEnabled} /><Toggle label="First-place changes" checked={leaderEnabled} onChange={setLeaderEnabled} /></div>
        <div className="mt-4 flex flex-wrap gap-2"><button disabled={busy} onClick={() => void saveDiscord()} className={buttonClass}><Save size={14} />Save Discord settings</button><button disabled={busy || !data?.discord.configured || Boolean(webhookUrl.trim()) || clearWebhook} onClick={() => void testDiscord()} className="rounded-lg border border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-300 disabled:opacity-40"><Send size={13} className="mr-1 inline" />Send test message</button><span className="self-center text-[10px] text-slate-500">{data?.discord.configured ? 'Webhook configured · save changes before testing' : 'Webhook not configured · save before testing'}</span></div>
        <div className="mt-5 border-t border-slate-800 pt-4"><div className="flex flex-wrap items-center gap-2"><select className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white" value={previewKind} onChange={(event) => { setPreviewKind(event.target.value as typeof previewKind); setPreviewText(''); }}><option value="daily">Daily release preview</option><option value="standings">Provisional standings preview</option><option value="leader">First-place change preview</option></select><button onClick={() => void loadPreview()} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:text-white"><Eye size={13} className="mr-1 inline" />Preview message</button></div><pre className="mt-3 min-h-20 whitespace-pre-wrap rounded-lg border border-slate-800 bg-black/20 p-3 text-xs leading-5 text-slate-300">{previewText || 'Select a message type and load its preview before sending.'}</pre></div>
      </section>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center gap-2 rounded-lg border border-slate-800 bg-black/15 p-3 text-[11px] text-slate-300"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="accent-cyan-300" />{label}</label>;
}

function StandingTieResolver({ editionId, standings, busy, onResolve }: { editionId: number; standings: ApiWinterAdminData['editions'][number]['standings']; busy: boolean; onResolve: (userIds: number[]) => void }) {
  const groups = useMemo(() => {
    const grouped = new Map<string, typeof standings>();
    for (const entry of standings) {
      const key = `${entry.wins}:${entry.seconds}:${entry.thirds}`;
      grouped.set(key, [...(grouped.get(key) ?? []), entry]);
    }
    return [...grouped.entries()].filter(([, players]) => players.length > 1).map(([key, players]) => ({ key, players }));
  }, [standings]);
  const [orders, setOrders] = useState<Record<string, number[]>>({});
  useEffect(() => {
    setOrders(Object.fromEntries(groups.map((group) => [group.key, [...group.players].sort((a,b) => (a.manualOrder ?? Number.MAX_SAFE_INTEGER) - (b.manualOrder ?? Number.MAX_SAFE_INTEGER) || a.username.localeCompare(b.username)).map((player) => player.userId)])));
  }, [editionId, groups]);
  const move = (key: string, index: number, delta: number) => setOrders((current) => {
    const next = [...(current[key] ?? [])];
    const target = index + delta;
    if (target < 0 || target >= next.length) return current;
    [next[index], next[target]] = [next[target], next[index]];
    return { ...current, [key]: next };
  });
  if (!groups.length) return null;
  return <section className="rounded-2xl border border-amber-300/20 bg-amber-300/[.03] p-5"><h3 className="text-sm font-black text-amber-100">Overall standings tie resolution</h3><p className="mt-1 text-[10px] text-slate-400">The event is completed. Reorder players who are tied on wins, second places, and third places. Save each tied group to set the final order.</p><div className="mt-4 space-y-4">{groups.map((group) => { const order = orders[group.key] ?? group.players.map((player) => player.userId); const byId = new Map(group.players.map((player) => [player.userId, player])); return <div key={group.key} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3"><div className="mb-3 text-[10px] font-bold text-slate-300">Tied record: {group.players[0].wins} wins · {group.players[0].seconds} second places · {group.players[0].thirds} third places</div><div className="space-y-2">{order.map((userId,index) => <div key={userId} className="flex items-center gap-3 rounded-lg bg-slate-900/70 px-3 py-2"><span className="w-5 font-mono text-xs text-slate-500">{index+1}</span><span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">{byId.get(userId)?.username ?? `Player ${userId}`}</span><button disabled={index===0} onClick={() => move(group.key,index,-1)} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 disabled:opacity-25">Up</button><button disabled={index===order.length-1} onClick={() => move(group.key,index,1)} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 disabled:opacity-25">Down</button></div>)}</div><button disabled={busy} onClick={() => onResolve(order)} className="mt-3 rounded-lg border border-amber-300/30 px-3 py-2 text-[10px] font-black text-amber-100 disabled:opacity-40">Save final order</button></div>; })}</div></section>;
}

function WinnerResolver({ day, onResolve, busy }: { day: ApiWinterDay; onResolve: (userId: number) => void; busy: boolean }) {
  const firstPosition = day.leaderboard.find((row) => row.qualified)?.position;
  const candidates = useMemo(() => day.leaderboard.filter((row) => row.qualified && row.position === firstPosition), [day.leaderboard, firstPosition]);
  const [selected, setSelected] = useState('');
  useEffect(() => setSelected(''), [day.id, candidates]);
  return <div className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/5 p-4"><p className="text-xs font-bold text-amber-100">Tied daily winner — administrator resolution required</p><p className="mt-1 text-[10px] text-slate-400">Select a player among the top eligible tied scores.</p><div className="mt-3 flex flex-wrap gap-2"><select className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">Select a player</option>{candidates.map((row) => <option key={row.userId} value={row.userId}>{row.username} · {Number(row.score).toLocaleString()}</option>)}</select><button disabled={busy || !selected} onClick={() => onResolve(Number(selected))} className="rounded-lg bg-amber-200 px-3 py-2 text-xs font-black text-slate-950 disabled:opacity-40">Resolve winner</button></div></div>;
}

