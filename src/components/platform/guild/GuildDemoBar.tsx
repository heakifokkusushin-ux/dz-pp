import { useEffect, useState } from 'react';
import { FlaskConical, RotateCcw, LogOut } from 'lucide-react';
import { changeGuildDemo, demoRanks, isGuildDemoActive, leaveGuildDemo, readGuildDemo, guildDemoEvent } from '../../../lib/guildDemo';

export function GuildDemoBar() {
  const [rank, setRank] = useState(() => isGuildDemoActive() ? readGuildDemo().profile.profile.guild_rank : 'PLATINUM');
  const [scene, setScene] = useState('hall');
  useEffect(() => {
    const update = () => { if (isGuildDemoActive()) setRank(readGuildDemo().profile.profile.guild_rank); };
    window.addEventListener(guildDemoEvent, update);
    return () => window.removeEventListener(guildDemoEvent, update);
  }, []);
  if (!isGuildDemoActive()) return null;
  return <section aria-label="Guild demo controls" className="relative z-[40] flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/25 bg-[#282518] px-5 py-3 text-xs text-amber-100 sm:px-9">
    <div className="flex items-start gap-3"><FlaskConical size={18} className="mt-0.5 shrink-0" /><div><strong className="text-[10px] uppercase tracking-[.16em]">Guild Sandbox · Mocker / Moonwarden</strong><p className="mt-1 text-[10px] leading-5 text-amber-100/70">Local sample data only. No real scores, prizes, account balances or server writes.</p></div></div>
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={() => { changeGuildDemo('courier'); setScene('courier'); }} className="border border-amber-200/25 px-2 py-2 text-[10px]">Courier letters</button>
      <button onClick={() => { changeGuildDemo('marked'); setScene('marked'); }} className="border border-red-300/25 px-2 py-2 text-[10px]">Hunter’s Mark</button>
      <label className="sr-only" htmlFor="guild-demo-rank">Demo rank</label><select id="guild-demo-rank" value={rank} onChange={(event) => { setRank(event.target.value); changeGuildDemo(scene, event.target.value); }} className="border border-amber-200/25 bg-[#191c16] px-2 py-2 text-[11px] text-amber-100">{demoRanks.map((value) => <option key={value}>{value}</option>)}</select>
      <label className="sr-only" htmlFor="guild-demo-scene">Demo scenario</label><select id="guild-demo-scene" value={scene} onChange={(event) => { setScene(event.target.value); changeGuildDemo(event.target.value, rank); }} className="max-w-44 border border-amber-200/25 bg-[#191c16] px-2 py-2 text-[11px] text-amber-100">{Object.entries({ hall: 'Guild hall', gate: 'Rank Gate Test', administration: 'Guild administration', summons: 'War summons portal', leaderboard: 'Kingdom leaderboard', rewards: 'Quest reward claims', 'kingdom-RE_ESTIZE': 'Re-Estize welcome', 'kingdom-BAHARUTH': 'Baharuth welcome', 'kingdom-SORCERER_KINGDOM': 'Sorcerer welcome', 'kingdom-ROBLE_HOLY_KINGDOM': 'Roble welcome', onboarding: 'First-time onboarding', party: 'Party table', solo: 'Create / join a Party', travel: '8-hour travel', arrive: 'Arrival & cooldown', warning: 'Demotion warning', promotion: 'Badge promotion', war: 'Mascara / Throne board', trump: 'Trump card phase', spectator: 'War spectator' }).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
      <button onClick={() => { changeGuildDemo('reset'); setRank('PLATINUM'); setScene('hall'); }} className="flex items-center gap-1.5 border border-amber-200/20 px-2 py-2 text-[10px]"><RotateCcw size={12} /> Reset demo</button>
      <button onClick={leaveGuildDemo} className="flex items-center gap-1.5 px-2 py-2 text-[10px]"><LogOut size={12} /> Exit demo</button>
    </div>
  </section>;
}
