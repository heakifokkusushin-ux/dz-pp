export type KingdomLore = {
  title: string
  epithet: string
  era: string
  tone: string
  opening: string
  chronicle: string[]
  government: string
  society: string
  places: Array<[string, string]>
  threats: Array<[string, string]>
  conflicts: Array<[string, string]>
  relations: Array<[string, string]>
  adventurers: string
  guildStyle: string
  caveat?: string
}

export const kingdomLore: Record<string, KingdomLore> = {
  RE_ESTIZE: {
    title: "Re-Estize Kingdom",
    epithet: "The Old Crown — where banners, bloodlines and adventurer fame once held the realm together",
    era: "The fallen human kingdom · historical record",
    tone: "A decaying feudal court surrounded by frontier roads, old honors and the constant possibility that a monster will matter more than a lord.",
    opening: "For generations Re-Estize survived not because its throne commanded every corner of the land, but because everyone had learned how much could be argued before the kingdom finally broke. A king possessed a crown; a great noble possessed an army. Between them stood the Guild, where an adventurer could become famous without ever inheriting a single acre. It was a civilization of old institutions, proud names and dangerous borders — and its greatest weakness was the same thing that made it feel alive: no one truly held all the pieces.",
    chronicle: [
      "The kingdom grew into one of the region's major human powers west of the Azerlisia Mountains, with a political order split between the Royal and Noble factions.",
      "E-Rantel became a fortress, trade city and adventurer center on the Katze Plains frontier. Carne Village remained a smaller frontier settlement near the Great Forest of Tob.",
      "The annual wars with the Baharuth Empire turned Katze Plains into a generational battlefield. Re-Estize could field more people; the Empire fielded a more professional military.",
      "Nazarick's arrival changed the meaning of every old border. Ainz first entered the human world through encounters around Carne and then E-Rantel, using the adventurer identity of Momon to learn about the region.",
      "The transfer of E-Rantel to the Sorcerer Kingdom and the later final war ended Re-Estize as a sovereign kingdom. Its political order belongs to history in the later light-novel record.",
    ],
    government: "A hereditary monarchy constrained by powerful aristocratic houses. King Ramposa III and the Royal Faction competed with nobles whose territorial armies and wealth could obstruct royal policy. The result was a state where diplomacy inside the court could be as important as any battlefield victory.",
    society: "Human feudal society with a particularly visible adventurer culture. Reputation matters: a successful adamantite-ranked team can become a public institution, while local Guildmasters act as mediators between civilians, governments and professional adventurers.",
    places: [
      ["Re-Estize Royal Capital", "Old royal seat, palace, noble districts, commerce, criminal influence and the political heart of the kingdom."],
      ["E-Rantel", "Three-walled fortress city, trade junction, major Guild center and the gateway to the Katze Plains."],
      ["Carne Village", "Frontier settlement whose history becomes entangled with Nazarick and the rise of the Sorcerer Kingdom."],
      ["Katze Plains", "The old Kingdom–Empire battlefield, later infamous for undead and the catastrophe that permanently changed regional politics."],
      ["Great Forest of Tob", "A dangerous wilderness and source of monsters, tribes, resources and unexplored territory."],
    ],
    threats: [
      ["Goblins, Ogres and Trolls", "Common frontier dangers that keep local Guild work tied to roads, villages, farms and escorts."],
      ["Vampires and undead", "Rare high-risk threats demonstrate why elite adventurer teams can suddenly become strategically important."],
      ["Demonic threats", "Events such as the Jaldabaoth crisis show how a monster incident can escalate beyond normal Guild neutrality."],
      ["Human criminal organizations", "Eight Fingers illustrates that the Guild's world also contains organized crime and political corruption, not only beasts."],
    ],
    conflicts: [
      ["Royal Faction vs Noble Faction", "The internal struggle weakened centralized decision-making and repeatedly shaped military and diplomatic policy."],
      ["Re-Estize vs Baharuth", "Annual warfare around Katze Plains mixed military rivalry with trade and occasional cooperation against common dangers."],
      ["Re-Estize vs Sorcerer Kingdom", "The relationship moved from observation and diplomacy to the loss of E-Rantel, renewed conflict and the destruction of the kingdom."],
      ["Jaldabaoth crisis", "The scale of the threat forced Guild adventurers and state forces into exceptional cooperation."],
    ],
    relations: [
      ["Baharuth Empire", "Historic rival; enemies in the annual wars, yet capable of trade and limited cooperation when interests aligned."],
      ["Sorcerer Kingdom", "Initially a neighboring mystery, later an existential political and military force that absorbed E-Rantel and ultimately ended Re-Estize sovereignty."],
      ["Roble Holy Kingdom", "Distant trade and diplomacy. Tensions increased after Re-Estize failed to provide the assistance Roble expected during its catastrophe."],
      ["Slane Theocracy / wider powers", "Re-Estize existed inside a wider human political system that could never be understood from the royal capital alone."],
    ],
    adventurers: "Re-Estize has the strongest pre-Sorcerer-Kingdom adventurer culture among the four project nations. Famous teams such as Blue Roses, Red Drop and Darkness demonstrate the social prestige an adventurer group could acquire.",
    guildStyle: "The classic Adventurer Guild: contract boards, reputation, monster extermination, escorts, emergency mobilization and a strong sense that adventurers are independent professionals rather than ordinary soldiers.",
  },
  BAHARUTH: {
    title: "Baharuth Empire",
    epithet: "The Imperial Machine — where talent is measured, trained and placed into service",
    era: "Centralized human empire · later vassal state",
    tone: "A polished imperial capital, professional soldiers, magic institutions and a court where efficiency has replaced many old aristocratic habits.",
    opening: "The Empire did not need to pretend that its system was beautiful. It needed to work. Where Re-Estize carried centuries of noble privilege like armor that had become too heavy to remove, Baharuth cut away the parts it considered inefficient. Under Jircniv Rune Farlord El-Nix, the empire centralized authority, strengthened its professional military and invested in magic and administration. Its cities projected confidence because the state itself had been engineered to produce it.",
    chronicle: [
      "Baharuth developed as the major centralized human power east of the Azerlisia Mountains, with Arwintar as its imperial capital.",
      "Emperor Jircniv weakened the traditional nobility and built a more centralized state with professional military and administrative institutions.",
      "The annual wars with Re-Estize were deliberately constrained. The Empire's professional army could pressure a larger neighbor without committing itself to a ruinous total war.",
      "Nazarick transformed the calculation. After Jircniv encountered the overwhelming power behind the Sorcerer Kingdom, the Empire chose submission rather than destruction.",
      "Baharuth became a vassal of the Sorcerer Kingdom, while undead labor and Sorcerer Kingdom power altered its economic and administrative possibilities.",
    ],
    government: "An imperial monarchy with unusually strong central authority for the setting. Jircniv's reforms curtailed noble power and emphasized bureaucracy, professional soldiers, education and state-directed modernization.",
    society: "Human society shaped by professionalism and institutions. The capital's academies, arena, military and government create a different social rhythm from Re-Estize's feudal court: competence and usefulness have greater political weight.",
    places: [
      ["Arwintar", "Imperial capital and center of government, commerce, education, magic and military authority."],
      ["Imperial Palace", "The political core of Jircniv's centralized government and the setting for high-level state decisions."],
      ["Imperial Magic Academy", "Institution tied to magical education and to Fluder Paradyne's extraordinary reputation."],
      ["Grand Arena", "A major public and military-cultural institution that reflects the Empire's organized approach to combat."],
      ["Eastern imperial territories", "A network of professional military and administrative zones rather than a loose collection of noble domains."],
    ],
    threats: [
      ["Ogres, Trolls and Goblins", "Still part of ordinary New World danger, but approached through a stronger state apparatus than in many feudal regions."],
      ["Magical beasts", "The Empire's focus on magic and specialized contracts makes unusual magical threats especially relevant to elite adventurer work."],
      ["Dragons", "At the highest end of New World danger, dragons represent a threat beyond ordinary military planning."],
      ["Political catastrophe", "The Empire's greatest strategic danger becomes the arrival of a power it cannot quantify through conventional military logic: Nazarick."],
    ],
    conflicts: [
      ["Empire vs Re-Estize", "The defining historic rivalry, fought through controlled annual campaigns around Katze Plains."],
      ["Imperial court vs old nobility", "Jircniv's centralization required stripping away traditional aristocratic power."],
      ["Empire vs Nazarick", "The confrontation is less a conventional war than a realization that the Empire cannot compete with Nazarick by normal means."],
      ["Vassalage under Sorcerer Kingdom", "Submission changes Baharuth from an independent rival into a subordinate state operating within a new regional order."],
    ],
    relations: [
      ["Re-Estize Kingdom", "Longstanding enemy and economic neighbor; repeated wars did not erase trade or the possibility of temporary cooperation."],
      ["Sorcerer Kingdom", "From fear and strategic calculation to formal submission and vassalage; the relationship is not an equal alliance."],
      ["Roble Holy Kingdom", "A lower-intensity relationship with no comparable sustained rivalry defining the narrative."],
      ["Wider human powers", "The Empire historically operated as one of the central human powers before Nazarick replaced the old regional balance."],
    ],
    adventurers: "Adventurers exist inside a state where the professional military is already powerful. Known teams such as Eight Ripples and Screaming Whip fit a culture of elite, specialized work rather than a broad adventurer subculture dominating public life.",
    guildStyle: "The professional commission Guild: specialized contracts, dangerous assignments, exploration and close interaction with Imperial institutions. The Guild complements the state rather than replacing its military.",
  },
  SORCERER_KINGDOM: {
    title: "Sorcerer Kingdom",
    epithet: "The New Throne — an undead realm whose public order is calmer than the power hidden above it",
    era: "New state under Ainz Ooal Gown · active expansion period",
    tone: "A kingdom of contradictions: undead administrators, human markets, rational bureaucracy, impossible magic and an adventurer profession being quietly rewritten from the ground up.",
    opening: "A human citizen can walk through E-Rantel, buy medicine, hear a clerk recite the day's regulations and conclude that the country has simply become unusually efficient. That conclusion is only partly wrong. Above the city stands the true source of power: Nazarick. Beneath it, a new experiment is underway. The Sorcerer Kingdom is not merely trying to rule humans; it is changing what people are expected to do inside a world where the unknown is finally valuable enough to be funded.",
    chronicle: [
      "Ainz's first practical contact with human civilization came through Carne Village. He then used the adventurer identity Momon in E-Rantel to gather intelligence, contacts and reputation.",
      "The Katze Plains conflict demonstrated the overwhelming military gap between Nazarick and the surrounding human powers. E-Rantel subsequently became the capital of the Sorcerer Kingdom.",
      "Pluton Ainzach became a crucial Guild intermediary. The new policy encouraged adventurers to explore unknown places, find new creatures, identify ruins and gather knowledge instead of treating every mission as a monster-killing job.",
      "Baharuth submitted and became a vassal. Roble's relationship with the Sorcerer Kingdom deepened through Ainz's intervention in the Holy Kingdom crisis and subsequent humanitarian assistance, while Nazarick's private political strategy remained more complicated than its public image.",
      "The destruction of Re-Estize permanently established the Sorcerer Kingdom as the dominant political force in the region covered by this project.",
    ],
    government: "Absolute monarchy ruled by Ainz Ooal Gown, with the visible state centered on E-Rantel and the hidden strategic center at Nazarick. The administrative system can appear orderly and rational to citizens while the supreme decision-making power belongs to an undead ruler and the Floor Guardians around him.",
    society: "Human civilians live beside undead and non-human powers under a state that actively uses undead labor, administrative competence and overwhelming deterrence. This creates the setting's strongest contrast between ordinary daily life and the terrifying scale of the sovereign's actual capabilities.",
    places: [
      ["E-Rantel", "Capital, fortress city, Guild center, trade hub, cemetery complex, magical and pharmaceutical center."],
      ["Nazarick", "The true power center of the kingdom; an extraordinary tomb and fortress whose interior politics are not a normal royal court."],
      ["Carne Village", "Frontier settlement central to Ainz's earliest relations with humans and later linked to Sorcerer Kingdom influence."],
      ["Great Forest of Tob", "Major exploratory frontier filled with unfamiliar races, creatures, resources and potential discoveries."],
      ["Katze Plains", "Former battlefield transformed into a symbol of the new order and a region deeply associated with undead."],
    ],
    threats: [
      ["Undead", "Ordinary undead become less straightforward as an enemy category once the state itself is governed by an undead sovereign."],
      ["Death Knights and Elder Liches", "Powerful undead represent dangers that can exceed conventional human adventurer expectations."],
      ["Dragons and Dragon Lords", "The wider New World still contains ancient powers whose existence matters even to a kingdom protected by Nazarick."],
      ["Unknown regions and races", "The central exploration problem of the new Guild model: danger is no longer only something to destroy, but something to identify and understand."],
    ],
    conflicts: [
      ["Sorcerer Kingdom vs Re-Estize", "A progression from covert investigation to E-Rantel's transfer and eventually the destruction of the former kingdom."],
      ["Sorcerer Kingdom vs Human political order", "Ainz's state does not fit the old human assumption that only humans can form a stable sovereign nation."],
      ["Holy Kingdom crisis", "Ainz intervened against Jaldabaoth, creating a public heroic image in Roble while Nazarick pursued its own political interests."],
      ["The unknown world itself", "Exploration, first contact and information become strategic conflicts in a world filled with ruins, powerful races and poorly understood magic."],
    ],
    relations: [
      ["Re-Estize Kingdom", "The old neighbor that became the first major territorial victim of the new regional order; the kingdom was ultimately dissolved."],
      ["Baharuth Empire", "A former rival transformed into a vassal state, with economic and administrative integration under Sorcerer Kingdom influence."],
      ["Roble Holy Kingdom", "Publicly associated with aid and Ainz's heroic reputation; politically and secretly far more complicated, with strong Sorcerer Kingdom influence."],
      ["Slane Theocracy / Argland / wider powers", "Other major powers represent the wider geopolitical question: how will an undead superpower change the balance of the New World?"],
    ],
    adventurers: "Ainz's relationship with adventurers is unusually deliberate. His own Momon identity taught him the value of Guild networks for intelligence. As ruler, he supports a professional explorer model and makes discovery itself economically meaningful.",
    guildStyle: "The explorer charter: unknown territory, ruins, unidentified monsters, magical artifacts, new races, geographic surveys, first-contact missions and documented discoveries. This is the Guild identity most directly tied to the project's world-map gameplay.",
    caveat: "This dossier deliberately separates the public Sorcerer Kingdom from the hidden reality of Nazarick. In the setting, those two layers do not always share the same goals or explanations.",
  },
  ROBLE_HOLY_KINGDOM: {
    title: "Roble Holy Kingdom",
    epithet: "The Wall of Mankind — a realm where the frontier became a religion before anyone had time to call it one",
    era: "Human holy kingdom · postwar reconstruction and political dependence",
    tone: "A fortified religious society split by geography, permanently preparing for the next wave from the Abelion Hills.",
    opening: "In Roble, the frontier is not a distant rumor. It is built into the architecture. The Great Wall stands because the people on the other side of it are not one army that can be defeated and forgotten, but tribes, monsters and demi-human powers whose rivalries can erupt without warning. The Holy Kingdom therefore grew around endurance: soldiers are trained, civilians are expected to serve, Paladins carry religious prestige, and the difference between a peaceful town and a military necessity can disappear in a single night.",
    chronicle: [
      "The Holy Kingdom developed southwest of Re-Estize as a defensive human realm, with a distinctive north/south geographic division created by a large bay.",
      "The Great Wall and the armies associated with the northern and southern regions became defining institutions because the Abelion Hills presented a permanent frontier threat.",
      "The Jaldabaoth invasion and demi-human coalition devastated the Northern Holy Kingdom, capturing major cities and pushing the nation toward collapse.",
      "Ainz entered the conflict publicly as the King of Darkness. His military intervention became the basis for a powerful popular image of him as a savior, while Nazarick's political strategy remained much more calculated.",
      "Postwar assistance from the Sorcerer Kingdom strengthened diplomatic ties and left Roble formally distinct but under extraordinary Sorcerer Kingdom influence.",
    ],
    government: "A religiously influenced monarchy surrounded by noble, military and religious institutions. The north/south divide matters politically, and the Paladin tradition carries both military and symbolic authority.",
    society: "A defensive culture shaped by permanent danger. Military service is deeply embedded in civic life, and Paladins, priests and frontier defenders occupy social roles that elsewhere might be filled by a stronger adventurer economy.",
    places: [
      ["Hoburns", "Holy capital and central political seat, later caught inside the devastation of the Jaldabaoth crisis."],
      ["Kalinsha", "Important northern fortress city tied to the Great Wall and the Northern Holy Kingdom Army."],
      ["Debone / Dibone", "Major southern military center in the divided structure of the Holy Kingdom."],
      ["Prart and Rimun", "Important inland and coastal settlements connecting the country's military, trade and civilian life."],
      ["Great Wall", "The defining defensive structure: both a military barrier and the physical expression of the country's identity."],
      ["Abelion Hills", "Demi-human frontier containing tribes, kingdoms, roaming forces and territorial conflicts rather than a single unified enemy."],
    ],
    threats: [
      ["Demi-human tribes", "The Hills contain many different peoples and powers whose alliances can shift rather than forming one permanent enemy state."],
      ["Goblins, Bugbears and Ogres", "Examples of frontier threats that make patrols, reconnaissance and rescue missions essential."],
      ["Bafolk warriors", "Powerful demi-human combatants reinforce the idea that the frontier cannot be treated as ordinary wilderness."],
      ["Demons / Jaldabaoth", "The invasion demonstrated that the Holy Kingdom could face a force capable of overwhelming its conventional defenses."],
    ],
    conflicts: [
      ["Holy Kingdom vs Abelion Hills", "The permanent strategic conflict underlying its culture: defend settlements against changing demi-human powers."],
      ["Northern vs Southern interests", "The geography of the divided kingdom creates its own political friction and competing priorities."],
      ["Jaldabaoth invasion", "The defining catastrophe of Volumes 12–13, leaving major cities devastated and the northern defenses shattered."],
      ["Postwar dependence", "Roble keeps its institutions and identity while the Sorcerer Kingdom acquires extraordinary influence over its recovery and political environment."],
    ],
    relations: [
      ["Re-Estize Kingdom", "Distant neighbor connected by trade and diplomacy; the relationship suffered after Re-Estize declined to commit during Roble's crisis."],
      ["Baharuth Empire", "No major sustained rivalry defines the relationship in the same way as the Empire–Kingdom conflict."],
      ["Sorcerer Kingdom", "A deeply layered relationship combining military cooperation, humanitarian aid, admiration for Ainz and hidden Nazarick influence."],
      ["Abelion Hills peoples", "Not one diplomatic relationship but an unstable collection of tribes, settlements and competing demi-human powers across the frontier."],
    ],
    adventurers: "The canonical material does not establish a Roble adventurer culture as prominent as Re-Estize's. The heroic center is the Paladin, priest and military tradition. The project's local Guild is therefore best presented as a frontier support institution, not as a canonical replacement for Roble's armies.",
    guildStyle: "The frontier watch: scouting, escort, rescue, monster suppression, Great Wall support, Abelion reconnaissance and wilderness investigation. In this version of the Guild, adventurers supplement the Holy Kingdom's defenses rather than defining its military identity.",
    caveat: "Where the light novels do not establish a major Roble adventurer industry, the preview marks the Guild layer as a project adaptation instead of presenting invented institutions as canon.",
  },
}
