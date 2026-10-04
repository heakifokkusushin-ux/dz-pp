import { useId } from 'react';
import { BookOpen, ChevronUp } from 'lucide-react';
import { kingdomLoreChapters } from './guildLore';
import { worldRegions } from './guildWorld';
import { getKingdomDesign } from './GuildKingdomDesign';

export function GuildLoreReader({ kingdom, onClose }: { kingdom: string; onClose: () => void }) {
  const prefix = useId().replace(/:/g, '');
  const chapters = kingdomLoreChapters(kingdom);
  const design = getKingdomDesign(kingdom);
  if (!chapters.length) return null;
  return <section aria-label={`${design.name} adventurer’s guide`} className={`${design.tokens} mt-6 scroll-mt-24 border border-[var(--guild-edge)] bg-[var(--guild-panel)] text-[var(--guild-ink)]`}>
    <header className="border-b border-[var(--guild-edge)] p-6 sm:p-9">
      <div className="flex flex-wrap justify-between gap-4"><span className="flex items-center gap-2 text-[10px] uppercase tracking-[.2em] text-[var(--guild-accent)]"><BookOpen size={16}/>A guide for the curious adventurer</span><button onClick={onClose} className="flex items-center gap-2 text-xs text-[var(--guild-accent)]"><ChevronUp size={14}/>Close chronicles</button></div>
      <h3 className="mt-5 font-[family-name:var(--guild-heading-font)] text-3xl sm:text-4xl">{design.name}</h3><p className="mt-3 text-sm text-[var(--guild-muted)]">{worldRegions[kingdom]?.capital} · Its people, places, dangers and history</p><p className="mt-4 border-l-2 border-[var(--guild-accent)] pl-4 text-xs leading-6 text-[var(--guild-muted)]">These chronicles reveal the outcomes of wars and the hidden motives of their rulers. Read on if you wish to know what lies beyond the familiar tales.</p>
    </header>
    <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[190px_minmax(0,1fr)]">
      <nav aria-label="Kingdom guide chapters" className="self-start border-b border-[var(--guild-edge)] pb-5 lg:sticky lg:top-24 lg:max-h-[70dvh] lg:overflow-y-auto lg:border-b-0"><p className="mb-3 text-[10px] uppercase tracking-[.2em] text-[var(--guild-muted)]">Explore the chronicles</p>{chapters.map(chapter => <a key={chapter.number} href={`#${prefix}-${chapter.number}`} className="block border-l border-[var(--guild-edge)] px-3 py-2 text-xs leading-5 transition hover:border-[var(--guild-accent)] hover:text-[var(--guild-accent)]">{chapter.title}</a>)}</nav>
      <div className="min-w-0 space-y-12 font-[family-name:var(--guild-body-font)]">{chapters.map(chapter => <article key={chapter.number} id={`${prefix}-${chapter.number}`} className="scroll-mt-24"><h3 className="mb-5 border-b border-[var(--guild-edge)] pb-4 font-[family-name:var(--guild-heading-font)] text-2xl">{chapter.title}</h3><div className="max-w-[72ch] space-y-5 text-base leading-8">{chapter.content.split('\n\n').map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div></article>)}</div>
    </div>
  </section>;
}

export default GuildLoreReader;
