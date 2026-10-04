export type WorldKingdom = {
  kingdom: string;
  display_name: string;
  capital: string;
  lore: string;
  travel_cost_dzp: number;
  travel_duration_hours: number;
  cooldown_months: number;
};

export const worldRegions: Record<string, { capital: string; culture: string; motto: string; lore: string; places: string[]; threats: string[]; polygon: string; pin: [number, number]; color: string }> = {
  RE_ESTIZE: {
    capital: 'Re-Estize', culture: 'The royal register', motto: 'Protect the people. Earn your reputation.',
    lore: 'West of the Azerlisia Mountains, an old feudal kingdom nurtured a strong independent adventurer culture. Blue Roses and Red Drop embody its reputation-driven tradition. Royal and noble factions divided its politics; local Guildmasters evaluated requests rather than treating adventurers as ordinary soldiers.',
    places: ['Royal capital', 'Re-Blumrushur mining roads', 'Western border settlements'],
    threats: ['Goblin', 'Ogre', 'Troll', 'Vampire', 'Demon'],
    polygon: '430,220 470,190 530,205 570,155 650,170 680,220 635,280 630,335 575,350 510,335 410,365 420,285', pin: [500,245], color: '#e9bd82',
  },
  BAHARUTH: {
    capital: 'Arwintar', culture: 'The imperial commission', motto: 'Discipline turns talent into mastery.',
    lore: 'East of the Azerlisia Mountains, Emperor Jircniv centralized the Empire around an efficient military and administration. Arwintar houses the Imperial Palace, Grand Arena and magic institutions associated with Fluder Paradyne. Its adventurers fit a more professional, specialized contract culture. The Empire later becomes a vassal of the Sorcerer Kingdom.',
    places: ['Arwintar Grand Arena', 'Imperial Magic Academy', 'Imperial Castrum'],
    threats: ['Goblin', 'Ogre', 'Troll', 'Magical Beast', 'Dragon'],
    polygon: '800,70 885,60 940,100 1000,85 1024,60 1024,335 910,310 835,315 790,270 805,205 770,160', pin: [930,215], color: '#f1a56c',
  },
  SORCERER_KINGDOM: {
    capital: 'E-Rantel', culture: 'The explorer’s charter', motto: 'Discover what nobody has discovered.',
    lore: 'Ainz Ooal Gown established the Sorcerer Kingdom after the catastrophe at the Katze Plains. E-Rantel, once a fortress city of Re-Estize, becomes its capital. Guildmaster Pluton Ainzach supports a new purpose for adventurers: exploring unknown lands and gathering knowledge, rather than merely exterminating monsters. Carne Village, the Great Forest of Tob and the undead-haunted plains shape its frontier.',
    places: ['E-Rantel', 'Carne Village', 'Great Forest of Tob', 'Katze Plains', 'Nazarick — restricted'],
    threats: ['Skeleton', 'Skeleton Warrior', 'Death Knight', 'Elder Lich', 'Dragon Lord'],
    polygon: '690,285 750,275 825,295 840,345 900,390 875,440 780,450 715,385 680,350', pin: [758,350], color: '#c4b4ed',
  },
  ROBLE_HOLY_KINGDOM: {
    capital: 'Hoburns', culture: 'The frontier watch', motto: 'Defend civilization from the frontier.',
    lore: 'Roble is a coastal realm divided between north and south. Its Great Wall faces the demi-human peoples of the Abelion Hills. Paladins, priests and frontier defenders protect its settlements, while independent adventurers help with escorts, scouting and rescue. Jaldabaoth’s invasion devastates the north and leaves its survivors searching for safety, leadership and a way to rebuild.',
    places: ['Hoburns', 'Kalinsha', 'Rimun port', 'Great Wall', 'Abelion Hills'],
    threats: ['Goblin', 'Bugbear', 'Ogre', 'Bafolk Warrior', 'Demon'],
    polygon: '95,435 155,405 205,380 250,425 310,420 365,450 360,510 310,535 340,555 60,555 80,495', pin: [220,490], color: '#a9d7c7',
  },
};

export function kingdomThreat(kingdom: string | null | undefined, stars: number) {
  const index = stars < 4 ? 0 : stars < 5 ? 1 : stars < 6 ? 2 : stars < 7 ? 3 : 4;
  return worldRegions[kingdom ?? '']?.threats[index] ?? ['Scout', 'Veteran', 'Elite', 'Hero', 'Legend'][index];
}
