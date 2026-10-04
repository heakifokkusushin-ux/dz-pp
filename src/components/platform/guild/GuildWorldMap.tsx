import { useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, MapPin, ScrollText, Shield, Swords, X } from 'lucide-react';
import type { ApiHunt } from '../../../api/beatmapHunts';
import { GuildAtlas } from './GuildAtlas';
import { GuildLoreReader } from './GuildLoreReader';
import { kingdomThreat, worldRegions, type WorldKingdom } from './guildWorld';
import { getKingdomDesign } from './GuildKingdomDesign';

type Props = {
  kingdoms: WorldKingdom[];
  current: string | null | undefined;
  selected: string;
  onSelect: (kingdom: string) => void;
  cooldownUntil?: string | null;
  inTransit: boolean;
  busy: boolean;
  registered: boolean;
  hunts: ApiHunt[];
  onTravel: (kingdom: string) => void;
  onBoard: () => void;
  onLeaderboard: () => void;
};

export function GuildWorldMap(props: Props) {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!window.matchMedia('(max-width: 767px)').matches) return;
    const frame = window.requestAnimationFrame(() => section.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    if (!reading) return;
    document.getElementById('complete-kingdom-lore')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  }, [reading]);
  const [tab, setTab] = useState<'actions' | 'lore' | 'quests'>('actions');
  const invoice = useRef<HTMLDialogElement>(null);
  const selected = props.kingdoms.find(item => item.kingdom === props.selected);
  const region = worldRegions[props.selected];
  const cooldown = Boolean(props.cooldownUntil && new Date(props.cooldownUntil).getTime() > Date.now());
  const blocked = props.busy || props.inTransit || cooldown || !props.registered || props.current === props.selected;
  const select = (key: string) => { props.onSelect(key); setTab('actions'); setReading(false); };
  const actionClass = 'flex w-full items-center gap-3 border-b border-[#665032]/25 px-5 py-4 text-left text-sm transition hover:bg-[#7d542b]/10 disabled:opacity-40 disabled:cursor-not-allowed';
  return <section ref={section} className="min-w-0 scroll-mt-24">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[10px] uppercase tracking-[.25em] text-[var(--guild-accent)]">The cartographer’s table · regional atlas</p><h2 className="mt-2 font-[Cinzel,Georgia,serif] text-3xl">The New World</h2><p className="mt-2 text-xs text-[var(--guild-muted)]">Trace a territory. Choose your next chapter.</p></div>
      <span className="flex items-center gap-2 text-xs"><MapPin size={15}/>{props.kingdoms.find(item => item.kingdom === props.current)?.display_name ?? 'Unregistered'}</span>
    </div>
    <GuildAtlas kingdoms={props.kingdoms} selected={props.selected} current={props.current} onSelect={select}/>
    <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">{props.kingdoms.map(item => <button key={item.kingdom} onClick={() => select(item.kingdom)} aria-pressed={props.selected === item.kingdom} className={`border px-3 py-3 text-left text-xs transition ${props.selected === item.kingdom ? 'border-[var(--guild-accent)] bg-[var(--guild-panel)]' : 'border-[var(--guild-edge)] hover:bg-[var(--guild-panel)]'}`}><span className="font-[Cinzel,Georgia,serif]">{item.display_name}</span><span className="mt-1 block text-[10px] text-[var(--guild-muted)]">{worldRegions[item.kingdom]?.capital ?? item.capital}{props.current === item.kingdom ? ' · You are here' : ''}</span></button>)}</div>
    {selected && region ? <div className="mt-5 grid overflow-hidden border border-[#86704e] bg-[#e9ddbf] text-[#352a20] lg:grid-cols-[.85fr_1.15fr]">
      <div className="border-b border-[#665032]/30 p-6 lg:border-b-0 lg:border-r"><img src={getKingdomDesign(props.selected).icon} alt={`${selected.display_name} Guild insignia`} className="mb-4 h-24 w-24 object-contain"/><p className="text-[9px] uppercase tracking-[.22em]">{region.culture}</p><h3 className="mt-3 font-[Cinzel,Georgia,serif] text-2xl">{selected.display_name}</h3><p className="mt-2 text-xs">Capital · {region.capital}</p><p className="my-5 font-[Cormorant_Garamond,Georgia,serif] text-2xl italic">“{region.motto}”</p><p className="text-xs leading-6">{selected.travel_cost_dzp.toLocaleString()} DZP · {selected.travel_duration_hours} hours on the road<br/>{selected.cooldown_months}-month migration cooldown after arrival</p>{cooldown && <p className="mt-3 text-xs">Migration unlocks {new Date(props.cooldownUntil!).toLocaleString()}.</p>}{props.inTransit && <p className="mt-3 text-xs">Journey in progress. Further migration is unavailable.</p>}</div>
      <div>
        <div className="flex border-b border-[#665032]/30">{(['actions', 'quests', 'lore'] as const).map(key => <button key={key} onClick={() => setTab(key)} aria-pressed={tab === key} className={`flex-1 px-3 py-3 text-[10px] uppercase tracking-wider ${tab === key ? 'bg-[#59432e] text-[#f3e5cc]' : 'hover:bg-[#7d542b]/10'}`}>{key === 'quests' ? 'Treasures' : key === 'lore' ? 'Gazetteer' : 'Kingdom actions'}</button>)}</div>
        {tab === 'actions' && <><button className={actionClass} disabled={blocked} onClick={() => invoice.current?.showModal()}><Compass size={18}/><span>{props.current === props.selected ? 'You already reside here' : cooldown ? 'Travel · migration locked' : 'Travel to this kingdom'}<small className="mt-1 block opacity-70">Review and accept the travel invoice</small></span></button><button className={actionClass} onClick={() => setTab('quests')}><Swords size={18}/><span>Discover treasures<small className="mt-1 block opacity-70">Regional contracts and threat classifications</small></span></button><button className={actionClass} onClick={() => setTab('lore')}><BookOpen size={18}/>Lore & information</button><button className={actionClass} disabled={props.current !== props.selected || props.inTransit} onClick={props.onLeaderboard}><Shield size={18}/>Consult the resident adventurer register</button></>}
        {tab === 'lore' && <div className="p-5"><p className="text-sm leading-7">{region.lore}</p><h4 className="mt-4 text-xs font-semibold uppercase tracking-wider">Places to discover</h4><div className="mt-3 flex flex-wrap gap-2">{region.places.map(place => <span key={place} className="border border-[#665032]/30 px-2 py-1 text-xs">{place}</span>)}</div><p className="mt-4 text-[10px] leading-5 opacity-75">The chronicles include the kingdom’s cities, notable figures, frontier dangers and the events that shaped its people.</p><button onClick={() => setReading(!reading)} aria-expanded={reading} aria-controls="complete-kingdom-lore" className="mt-3 inline-flex items-center gap-2 text-xs underline"><ScrollText size={14}/>{reading ? "Close this kingdom’s chronicles" : "Read this kingdom’s chronicles"}</button></div>}
        {tab === 'quests' && <div className="p-5"><h4 className="font-[Cinzel,Georgia,serif] text-lg">Expedition intelligence</h4><div className="mt-4 grid gap-2 sm:grid-cols-2">{region.threats.map((threat, index) => <div key={threat} className="flex justify-between gap-2 border border-[#665032]/25 p-3 text-xs"><span>{threat}</span><span className="opacity-70">{['< 4★', '4–<5★', '5–<6★', '6–<7★', '7★ +'][index]}</span></div>)}</div><p className="mt-3 text-[10px] leading-5 opacity-75">Guild-themed difficulty labels, not canonical character levels. Official quest tiers, requirements and rewards remain unchanged.</p>{props.current === props.selected && !props.inTransit ? <><div className="mt-4 space-y-2">{props.hunts.filter(hunt => hunt.status === 'ACTIVE').slice(0, 4).map(hunt => <div key={hunt.id} className="flex justify-between gap-3 border-t border-[#665032]/20 py-2 text-xs"><span>{hunt.beatmap.title}<small className="block opacity-70">{kingdomThreat(props.selected, hunt.beatmap.stars)} · {hunt.beatmap.stars.toFixed(2)}★</small></span><span className="shrink-0">{hunt.bountyDzp.toLocaleString()} DZP</span></div>)}</div><button onClick={props.onBoard} className="mt-4 border border-[#665032] bg-[#59432e] px-4 py-3 text-xs text-[#f3e5cc]">Open this kingdom’s quest board</button></> : <p className="mt-4 border border-[#665032]/30 p-3 text-xs leading-6">Travel and arrive here to access live kingdom contracts. This atlas shows regional intel only; it does not grant residency or summon you.</p>}</div>}
      </div>
    </div> : <div className="mt-5 border border-[var(--guild-edge)] p-6 text-center text-sm text-[var(--guild-muted)]">Choose a kingdom on the atlas to open its travel, treasure and lore dossier.</div>}
    {reading && selected && <div id="complete-kingdom-lore" className="scroll-mt-24"><GuildLoreReader kingdom={selected.kingdom} onClose={() => setReading(false)}/></div>}
    <dialog ref={invoice} aria-labelledby="travel-invoice-title" className="m-auto w-[calc(100%-2rem)] max-w-md border-4 border-[#59432e] bg-[#e9ddbf] p-6 text-[#352a20] shadow-2xl backdrop:bg-black/80">
      <button aria-label="Close travel invoice" onClick={() => invoice.current?.close()} className="float-right p-1"><X size={18}/></button><p className="text-[10px] uppercase tracking-[.2em]">Guild travel office</p><h3 id="travel-invoice-title" className="mt-3 font-[Cinzel,Georgia,serif] text-2xl">Travel invoice</h3><p className="mt-4 text-sm">Destination: {selected?.display_name}</p><p className="mt-4 text-sm leading-7">Cost: {selected?.travel_cost_dzp.toLocaleString()} DZP<br/>Duration: {selected?.travel_duration_hours} hours<br/>Migration cooldown: {selected?.cooldown_months} months after arrival</p><p className="mt-4 text-xs leading-6">Accepting deducts the fare from your platform balance. The quest board locks during travel. Your Duel balance is unaffected. The Guild validates eligibility and funds before departure.</p><div className="mt-5 flex gap-3"><button className="border border-[#665032] px-4 py-3 text-xs" onClick={() => invoice.current?.close()}>Stay here</button><button disabled={blocked} className="bg-[#59432e] px-4 py-3 text-xs text-[#f3e5cc] disabled:opacity-40" onClick={() => { invoice.current?.close(); if (selected && !blocked) props.onTravel(selected.kingdom); }}>Accept travel invoice</button></div>
    </dialog>
  </section>;
}

export default GuildWorldMap;
