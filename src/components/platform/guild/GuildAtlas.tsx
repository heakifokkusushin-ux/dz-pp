import { useLayoutEffect, useRef, useState } from 'react';
import { Compass, Minus, Plus, RotateCcw } from 'lucide-react';
import { worldRegions, type WorldKingdom } from './guildWorld';
import { getKingdomDesign } from './GuildKingdomDesign';

type Props = {
  kingdoms: WorldKingdom[];
  selected: string;
  current?: string | null;
  onSelect: (kingdom: string) => void;
  choosing?: boolean;
};

export function GuildAtlas({ kingdoms, selected, current, onSelect, choosing = false }: Props) {
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const previousZoom = useRef(1);
  const gesture = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const ratio = zoom / previousZoom.current;
    element.scrollLeft = (element.scrollLeft + element.clientWidth / 2) * ratio - element.clientWidth / 2;
    element.scrollTop = (element.scrollTop + element.clientHeight / 2) * ratio - element.clientHeight / 2;
    previousZoom.current = zoom;
  }, [zoom]);
  return <div className="min-w-0 overflow-hidden border-4 border-[#59432e] bg-[#171511] shadow-xl">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#7e6342] px-3 py-2 text-[#e9d8b4]">
      <span className="flex items-center gap-2 text-[11px]"><Compass size={16}/>{choosing ? 'Choose a territory' : 'Explore the kingdoms'}</span>
      <div className="flex items-center"><button aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .5))} className="grid h-10 w-10 place-items-center transition hover:bg-white/10 disabled:opacity-30"><Minus size={16}/></button><output aria-label="Map zoom" className="w-12 text-center font-mono text-xs">{Math.round(zoom * 100)}%</output><button aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(value => Math.min(3, value + .5))} className="grid h-10 w-10 place-items-center transition hover:bg-white/10 disabled:opacity-30"><Plus size={16}/></button><button aria-label="Reset map view" onClick={() => { setZoom(1); viewport.current?.scrollTo({ left: 0, top: 0, behavior: 'instant' }); }} className="grid h-10 w-10 place-items-center transition hover:bg-white/10"><RotateCcw size={16}/></button></div>
    </div>
    <div ref={viewport} tabIndex={0} aria-label="Scrollable world atlas" className={`max-h-[620px] overflow-auto overscroll-contain bg-[#35261d] outline-offset-[-3px] outline-amber-200 ${dragging ? 'cursor-grabbing select-none' : zoom > 1 ? 'cursor-grab' : ''}`}
      onPointerDown={event => { if (event.pointerType !== 'mouse' || event.button !== 0) return; const element = event.currentTarget; gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop, moved: false }; }}
      onPointerMove={event => { const start = gesture.current; if (!start || start.id !== event.pointerId || event.buttons !== 1 || zoom === 1) return; const dx = event.clientX - start.x; const dy = event.clientY - start.y; if (!start.moved && Math.hypot(dx, dy) < 5) return; if (!start.moved) { start.moved = true; setDragging(true); event.currentTarget.setPointerCapture(event.pointerId); } event.currentTarget.scrollLeft = start.left - dx; event.currentTarget.scrollTop = start.top - dy; }}
      onPointerUp={event => { setDragging(false); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
      onPointerCancel={() => { gesture.current = null; setDragging(false); }}
      onClickCapture={event => { if (gesture.current?.moved) { event.preventDefault(); event.stopPropagation(); gesture.current = null; } }}>
      <div className="relative aspect-[1024/555]" style={{ width: `${zoom * 100}%` }}>
        <img src="/guild/world/new-world.jpeg" alt="New World atlas: Re-Estize in the west, Baharuth in the east, Roble in the southwest and E-Rantel beside the Katze Plains" className="pointer-events-none block h-full w-full select-none" draggable={false}/>
        <svg viewBox="0 0 1024 555" className="absolute inset-0 h-full w-full" aria-label="Interactive kingdom territories">
          {kingdoms.filter(item => worldRegions[item.kingdom]).map(item => {
            const region = worldRegions[item.kingdom];
            const active = hover === item.kingdom || selected === item.kingdom;
            return <g key={item.kingdom}>
              <polygon points={region.polygon} role="button" tabIndex={0} aria-label={choosing ? `Choose ${item.display_name} on the map` : `Explore ${item.display_name}`} aria-pressed={selected === item.kingdom} fill={region.color} fillOpacity={active ? .22 : .03} stroke={region.color} strokeWidth={active ? 2.5 : .8} vectorEffect="non-scaling-stroke" className="cursor-pointer transition-[fill-opacity,stroke-width] duration-200 focus:stroke-white focus:outline-none motion-reduce:transition-none" onMouseEnter={() => setHover(item.kingdom)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(item.kingdom)} onBlur={() => setHover(null)} onClick={() => onSelect(item.kingdom)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(item.kingdom); } }}/>
              <circle cx={region.pin[0]} cy={region.pin[1]} r={current === item.kingdom ? 7 : 4} fill={current === item.kingdom ? '#f5e8bf' : region.color} stroke="#38251c" strokeWidth="2" pointerEvents="none"/>
              <image href={getKingdomDesign(item.kingdom).icon} x={region.pin[0] - 24} y={region.pin[1] - 58} width="48" height="58" preserveAspectRatio="xMidYMid meet" pointerEvents="none"/>
              <text x={region.pin[0]} y={region.pin[1] - 62} textAnchor="middle" fill="#f3e5cc" fontSize="10" fontFamily="Georgia" stroke="#30251e" strokeWidth=".3" pointerEvents="none">{item.display_name}</text>
            </g>;
          })}
        </svg>
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-[10px] leading-5 text-[#d6c5a2]"><span aria-live="polite">{hover ? kingdoms.find(item => item.kingdom === hover)?.display_name : 'Zoom, then drag or swipe to explore'}</span><span>{choosing ? 'Select a territory, then swear your oath.' : '● Your location'} · Tab + Enter to select</span></div>
  </div>;
}

export default GuildAtlas;
