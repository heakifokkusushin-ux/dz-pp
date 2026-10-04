import { GuildAtlas } from './GuildAtlas';
import type { WorldKingdom } from './guildWorld';

export function GuildOathMap({ kingdoms, selected, onSelect }: { kingdoms: WorldKingdom[]; selected: string; onSelect: (kingdom: string) => void }) {
  return <div className="mt-5"><GuildAtlas kingdoms={kingdoms} selected={selected} onSelect={onSelect} choosing/></div>;
}

export default GuildOathMap;
