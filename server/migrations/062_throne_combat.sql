-- 062_throne_combat.sql
-- Persistent throne-combat resources, ruler state, live challenges, and configurable abilities.
-- The migration runner wraps this file in a transaction; do not add BEGIN/COMMIT here.

ALTER TABLE dzp_ledger
  DROP CONSTRAINT dzp_ledger_transaction_type_valid;

ALTER TABLE dzp_ledger
  ADD CONSTRAINT dzp_ledger_transaction_type_valid
  CHECK (transaction_type IN (
    'challenge_reward','challenge_reward_adjustment','purchase','steal_purchase',
    'steal_compensation','refund','admin_adjustment','guild_hunt_escrow',
    'guild_hunt_payout','guild_hunt_refund','guild_loan_funding',
    'guild_loan_repayment','guild_exam_reward','guild_travel',
    'guild_combat_resurrection'
  ));

CREATE TABLE guild_kingdom_thrones (
  kingdom                     text PRIMARY KEY REFERENCES guild_kingdoms(kingdom) ON DELETE CASCADE,
  ruler_user_id               integer REFERENCES users(id) ON DELETE SET NULL,
  reign_started_at            timestamptz,
  challenge_protected_until   timestamptz,
  updated_at                  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT guild_kingdom_thrones_reign_shape
    CHECK ((ruler_user_id IS NULL AND reign_started_at IS NULL) OR ruler_user_id IS NOT NULL)
);

INSERT INTO guild_kingdom_thrones (kingdom)
SELECT kingdom FROM guild_kingdoms
ON CONFLICT (kingdom) DO NOTHING;

CREATE TABLE guild_combat_lives (
  user_id          integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  life_generation  integer NOT NULL DEFAULT 1,
  life_started_at  timestamptz,
  is_dead          boolean NOT NULL DEFAULT false,
  died_at          timestamptz,
  hp_current       numeric(18,2) NOT NULL DEFAULT 10000,
  hp_capacity      numeric(18,2) NOT NULL DEFAULT 10000,
  updated_at       timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT guild_combat_lives_generation_valid CHECK (life_generation > 0),
  CONSTRAINT guild_combat_lives_hp_valid CHECK (hp_current >= 0 AND hp_capacity >= 0 AND hp_current <= hp_capacity),
  CONSTRAINT guild_combat_lives_dead_shape CHECK (
    (is_dead = false AND life_started_at IS NOT NULL)
    OR
    (is_dead = true AND life_started_at IS NULL AND hp_current = 0 AND hp_capacity = 0)
  )
);

INSERT INTO guild_combat_lives (user_id, life_started_at)
SELECT user_id, now()
FROM user_guild_profiles
WHERE registration_status = 'ACTIVE'
ON CONFLICT (user_id) DO NOTHING;

CREATE TABLE guild_combat_resource_pools (
  user_id         integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  life_generation integer NOT NULL,
  resource_type   text NOT NULL,
  tier            integer NOT NULL,
  current_amount  numeric(18,2) NOT NULL DEFAULT 0,
  capacity_amount numeric(18,2) NOT NULL DEFAULT 0,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, life_generation, resource_type, tier),

  CONSTRAINT guild_combat_resource_pools_type_valid CHECK (resource_type IN ('MP','FOCUS')),
  CONSTRAINT guild_combat_resource_pools_tier_valid CHECK (tier BETWEEN 1 AND 4),
  CONSTRAINT guild_combat_resource_pools_amount_valid CHECK (
    current_amount >= 0 AND capacity_amount >= 0 AND current_amount <= capacity_amount
  )
);

INSERT INTO guild_combat_resource_pools
  (user_id, life_generation, resource_type, tier, current_amount, capacity_amount)
SELECT user_id, life_generation, resource_type, tier, amount, amount
FROM guild_combat_lives
CROSS JOIN (VALUES ('MP', 1, 100::numeric), ('FOCUS', 1, 200::numeric)) AS seed(resource_type, tier, amount)
WHERE is_dead = false
ON CONFLICT DO NOTHING;

CREATE TABLE guild_combat_resource_sources (
  user_id          integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  life_generation  integer NOT NULL,
  source_key       text NOT NULL,
  source_kind      text NOT NULL,
  hunt_id          uuid REFERENCES beatmap_hunts(id) ON DELETE SET NULL,
  family           text NOT NULL,
  resource_tier    integer NOT NULL,
  rank_at_event    text NOT NULL,
  multiplier       numeric(6,2) NOT NULL,
  score_value      bigint NOT NULL,
  pp_value         numeric(10,2),
  combo_value      integer NOT NULL,
  score_ended_at   timestamptz NOT NULL,
  hp_award         numeric(18,2) NOT NULL DEFAULT 0,
  mp_award         numeric(18,2) NOT NULL DEFAULT 0,
  focus_award      numeric(18,2) NOT NULL DEFAULT 0,
  first_recorded_at timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, life_generation, source_key),

  CONSTRAINT guild_combat_resource_sources_kind_valid
    CHECK (source_kind IN ('QUALIFYING_SCORE','ELIGIBLE_ATTEMPT','TAKEDOWN')),
  CONSTRAINT guild_combat_resource_sources_family_valid
    CHECK (family IN ('BEGINNER','ADVANCED','ELITE','LEGENDARY_MASTER')),
  CONSTRAINT guild_combat_resource_sources_tier_valid CHECK (resource_tier BETWEEN 1 AND 4),
  CONSTRAINT guild_combat_resource_sources_rank_valid
    CHECK (rank_at_event IN ('IRON','COPPER','SILVER','GOLD','PLATINUM','MITHRIL','ORICHALCUM','ADAMANTITE')),
  CONSTRAINT guild_combat_resource_sources_values_valid
    CHECK (score_value >= 0 AND (pp_value IS NULL OR pp_value >= 0) AND combo_value >= 0),
  CONSTRAINT guild_combat_resource_sources_awards_valid
    CHECK (hp_award >= 0 AND mp_award >= 0 AND focus_award >= 0)
);

CREATE INDEX guild_combat_resource_sources_hunt_idx
  ON guild_combat_resource_sources (hunt_id, user_id, life_generation);

CREATE TABLE guild_combat_abilities (
  id               text PRIMARY KEY,
  name             text NOT NULL,
  kind             text NOT NULL,
  spell_tier       integer,
  family_tier      integer NOT NULL,
  min_rank         text NOT NULL,
  resource_type    text NOT NULL,
  resource_costs   jsonb NOT NULL DEFAULT '{}'::jsonb,
  damage           numeric(12,2) NOT NULL DEFAULT 0,
  healing          numeric(12,2) NOT NULL DEFAULT 0,
  shield           numeric(12,2) NOT NULL DEFAULT 0,
  counter_tags     text[] NOT NULL DEFAULT '{}',
  tags             text[] NOT NULL DEFAULT '{}',
  is_super_tier    boolean NOT NULL DEFAULT false,
  is_active        boolean NOT NULL DEFAULT true,
  updated_at       timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT guild_combat_abilities_kind_valid CHECK (kind IN ('SPELL','MARTIAL')),
  CONSTRAINT guild_combat_abilities_spell_tier_valid CHECK (
    (kind = 'SPELL' AND ((is_super_tier = true AND spell_tier IS NULL) OR (is_super_tier = false AND spell_tier BETWEEN 0 AND 10)))
    OR
    (kind = 'MARTIAL' AND spell_tier IS NULL AND is_super_tier = false)
  ),
  CONSTRAINT guild_combat_abilities_family_tier_valid CHECK (family_tier BETWEEN 1 AND 4),
  CONSTRAINT guild_combat_abilities_rank_valid
    CHECK (min_rank IN ('IRON','COPPER','SILVER','GOLD','PLATINUM','MITHRIL','ORICHALCUM','ADAMANTITE')),
  CONSTRAINT guild_combat_abilities_resource_type_valid CHECK (
    (kind = 'SPELL' AND resource_type = 'MP') OR (kind = 'MARTIAL' AND resource_type = 'FOCUS')
  ),
  CONSTRAINT guild_combat_abilities_effects_valid CHECK (damage >= 0 AND healing >= 0 AND shield >= 0)
);

INSERT INTO guild_combat_abilities
  (id,name,kind,spell_tier,family_tier,min_rank,resource_type,resource_costs,damage,healing,shield,counter_tags,tags,is_super_tier)
VALUES
  ('spell_magic_arrow','Magic Arrow','SPELL',1,1,'IRON','MP','{"1":15}',250,0,0,'{}',ARRAY['MAGIC','PROJECTILE'],false),
  ('spell_light_healing','Light Healing','SPELL',1,1,'IRON','MP','{"1":18}',0,350,0,'{}',ARRAY['MAGIC','HEALING'],false),
  ('spell_fireball','Fireball','SPELL',3,2,'SILVER','MP','{"2":20,"1":30}',650,0,0,'{}',ARRAY['MAGIC','FIRE'],false),
  ('spell_heal','Heal','SPELL',6,3,'PLATINUM','MP','{"3":25,"2":40,"1":65}',0,900,0,'{}',ARRAY['MAGIC','HEALING'],false),
  ('spell_explosion','Explosion','SPELL',8,4,'ORICHALCUM','MP','{"4":28,"3":45,"2":70,"1":95}',1400,0,0,'{}',ARRAY['MAGIC','EXPLOSION'],false),
  ('spell_reality_slash','Reality Slash','SPELL',10,4,'ADAMANTITE','MP','{"4":40,"3":65,"2":95,"1":140}',2200,0,0,ARRAY['GUARD','SHIELD'],ARRAY['MAGIC','SPATIAL'],false),
  ('spell_fallen_down','Fallen Down','SPELL',NULL,4,'ADAMANTITE','MP','{}',5000,0,0,'{}',ARRAY['MAGIC','SUPER_TIER'],true),
  ('martial_heavy_blow','Heavy Blow','MARTIAL',NULL,1,'IRON','FOCUS','{"1":20}',300,0,0,'{}',ARRAY['PHYSICAL','STRIKE'],false),
  ('martial_fortress','Fortress','MARTIAL',NULL,2,'SILVER','FOCUS','{"2":30,"1":45}',0,0,550,'{}',ARRAY['PHYSICAL','GUARD'],false),
  ('martial_god_flash','God Flash','MARTIAL',NULL,3,'PLATINUM','FOCUS','{"3":35,"2":55,"1":80}',850,0,0,'{}',ARRAY['PHYSICAL','SPEED'],false),
  ('martial_true_nail_clipper','True Nail Clipper','MARTIAL',NULL,4,'ORICHALCUM','FOCUS','{"4":45,"3":70,"2":105,"1":150}',1650,0,0,ARRAY['GUARD'],ARRAY['PHYSICAL','COMBO'],false)
ON CONFLICT (id) DO NOTHING;

-- Preserve the supplied Overlord spell/martial compendium in the admin catalog.
-- Only the curated rows above are enabled with combat values at launch. The
-- remaining lore entries are deliberately inactive until an admin assigns
-- balanced costs/effects; Super-Tier entries stay uncastable in throne PvP.
INSERT INTO guild_combat_abilities
  (id,name,kind,spell_tier,family_tier,min_rank,resource_type,tags,is_super_tier,is_active)
VALUES
  ('spell_creation','Creation','SPELL',NULL,4,'ADAMANTITE','MP',ARRAY['COMPENDIUM','SUPER_TIER'],true,false),
  ('spell_ia_shub_niggurath','Iä Shub-Niggurath','SPELL',NULL,4,'ADAMANTITE','MP',ARRAY['COMPENDIUM','SUPER_TIER'],true,false),
  ('spell_judgement_of_osiris','Judgement of Osiris','SPELL',NULL,4,'ADAMANTITE','MP',ARRAY['COMPENDIUM','SUPER_TIER'],true,false),
  ('spell_pandemonium','Pandemonium','SPELL',NULL,4,'ADAMANTITE','MP',ARRAY['COMPENDIUM','SUPER_TIER'],true,false),
  ('spell_pantheon','Pantheon','SPELL',NULL,4,'ADAMANTITE','MP',ARRAY['COMPENDIUM','SUPER_TIER'],true,false),
  ('spell_sword_of_damocles','Sword of Damocles','SPELL',NULL,4,'ADAMANTITE','MP',ARRAY['COMPENDIUM','SUPER_TIER'],true,false),
  ('spell_wish_upon_a_star','Wish Upon A Star','SPELL',NULL,4,'ADAMANTITE','MP',ARRAY['COMPENDIUM','SUPER_TIER'],true,false),

  ('spell_armageddon_evil','Armageddon - Evil','SPELL',10,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_armageddon_good','Armageddon - Good','SPELL',10,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_body_of_effulgent_beryl','Body of Effulgent Beryl','SPELL',10,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_create_high_tier_undead','Create High Tier Undead','SPELL',10,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_meteor_fall','Meteor Fall','SPELL',10,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_summon_monster_10th','Summon Monster 10th','SPELL',10,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_time_stop','Time Stop','SPELL',10,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_uriel','Uriel','SPELL',10,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_call_greater_thunder','Call Greater Thunder','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_crack_in_the_ground','Crack in the Ground','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_cry_of_the_banshee','Cry of the Banshee','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_grasp_heart','Grasp Heart','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_greater_rejection','Greater Rejection','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_nuclear_blast','Nuclear Blast','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_perfect_unknowable','Perfect Unknowable','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_temporal_stasis','Temporal Stasis','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_tempest','Tempest','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_true_death','True Death','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_true_resurrection','True Resurrection','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_vermilion_nova','Vermilion Nova','SPELL',9,4,'ORICHALCUM','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_astral_smite','Astral Smite','SPELL',8,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_black_hole','Black Hole','SPELL',8,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_death','Death','SPELL',8,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_dimensional_lock','Dimensional Lock','SPELL',8,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_energy_drain','Energy Drain','SPELL',8,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_wave_of_pain','Wave of Pain','SPELL',8,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_chain_dragon_lightning','Chain Dragon Lightning','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_create_greater_undead','Create Greater Undead','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_focus_magic','Focus Magic','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_greater_teleportation','Greater Teleportation','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_greater_word_of_curse','Greater Word of Curse','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_hell_flame','Hell Flame','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_hellfire_wall','Hellfire Wall','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_holy_smite','Holy Smite','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_napalm','Napalm','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_phoenix_flame','Phoenix Flame','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_resurrection','Resurrection','SPELL',7,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_control_weather','Control Weather','SPELL',6,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_flamewing','Flamewing','SPELL',6,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_obey','Obey','SPELL',6,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_wall_of_hell','Wall of Hell','SPELL',6,3,'PLATINUM','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_dragon_lightning','Dragon Lightning','SPELL',5,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_raise_dead','Raise Dead','SPELL',5,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_sand_field_all','Sand Field: All','SPELL',5,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_teleportation','Teleportation','SPELL',5,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_undead_flame','Undead Flame','SPELL',5,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_burn_lance','Burn Lance','SPELL',4,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_charm_species','Charm Species','SPELL',4,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_control_cloud','Control Cloud','SPELL',4,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_crystal_lance','Crystal Lance','SPELL',4,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_dehydration','Dehydration','SPELL',4,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_grand_fireball','Grand Fireball','SPELL',4,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_holy_ray','Holy Ray','SPELL',4,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_ice_gale','Ice Gale','SPELL',4,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_create_undead','Create Undead','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_dimensional_move','Dimensional Move','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_fly','Fly','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_haste','Haste','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_heavy_recover','Heavy Recover','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_icing_burst','Icing Burst','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_magic_vision','Magic Vision','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_slow','Slow','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_summon_monster_3rd','Summon Monster 3rd','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_summon_angel','Summon Angel','SPELL',3,2,'SILVER','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_acid_arrow','Acid Arrow','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_cure_disease','Cure Disease','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_hawk_eye','Hawk Eye','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_invisibility','Invisibility','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_lesser_dexterity','Lesser Dexterity','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_lesser_strength','Lesser Strength','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_message','Message','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_shock_wave','Shock Wave','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_silence','Silence','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_thunderlance','Thunderlance','SPELL',2,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_anti_evil_protection','Anti-Evil Protection','SPELL',1,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_camouflage','Camouflage','SPELL',1,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_odorless','Odorless','SPELL',1,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_quick_march','Quick March','SPELL',1,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_rabbit_ears','Rabbit Ears','SPELL',1,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_sleep','Sleep','SPELL',1,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),
  ('spell_summon_undead_1st','Summon Undead 1st','SPELL',1,1,'IRON','MP',ARRAY['COMPENDIUM'],false,false),

  ('spell_clean','Clean','SPELL',0,1,'IRON','MP',ARRAY['COMPENDIUM','LIFESTYLE'],false,false),
  ('spell_create_water','Create Water','SPELL',0,1,'IRON','MP',ARRAY['COMPENDIUM','LIFESTYLE'],false,false),
  ('spell_warm_up','Warm Up','SPELL',0,1,'IRON','MP',ARRAY['COMPENDIUM','LIFESTYLE'],false,false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO guild_combat_abilities
  (id,name,kind,spell_tier,family_tier,min_rank,resource_type,tags,is_super_tier,is_active)
VALUES
  ('martial_fourfold_slash_of_light','Fourfold Slash of Light','MARTIAL',NULL,1,'IRON','FOCUS',ARRAY['COMPENDIUM','PHYSICAL'],false,false),
  ('martial_sixfold_slash_of_light','Sixfold Slash of Light','MARTIAL',NULL,2,'SILVER','FOCUS',ARRAY['COMPENDIUM','PHYSICAL'],false,false),
  ('martial_severing_blade','Severing Blade','MARTIAL',NULL,1,'IRON','FOCUS',ARRAY['COMPENDIUM','PHYSICAL'],false,false),
  ('martial_brief_seal','Brief Seal','MARTIAL',NULL,1,'IRON','FOCUS',ARRAY['COMPENDIUM','PHYSICAL'],false,false),
  ('martial_grand_power_strike','Grand Power Strike','MARTIAL',NULL,2,'SILVER','FOCUS',ARRAY['COMPENDIUM','PHYSICAL'],false,false),
  ('martial_ability_boost','Ability Boost','MARTIAL',NULL,1,'IRON','FOCUS',ARRAY['COMPENDIUM','PHYSICAL'],false,false),
  ('martial_pace_of_the_wind','Pace of the Wind','MARTIAL',NULL,1,'IRON','FOCUS',ARRAY['COMPENDIUM','PHYSICAL'],false,false),
  ('martial_field','Field','MARTIAL',NULL,2,'SILVER','FOCUS',ARRAY['COMPENDIUM','PHYSICAL'],false,false),
  ('martial_weapon_sunder','Weapon Sunder','MARTIAL',NULL,2,'SILVER','FOCUS',ARRAY['COMPENDIUM','PHYSICAL','COMBO'],false,false),
  ('martial_wind_of_the_great_forest','Wind of the Great Forest','MARTIAL',NULL,3,'PLATINUM','FOCUS',ARRAY['COMPENDIUM','PHYSICAL','COMBO'],false,false),
  ('martial_nail_clipper','Nail Clipper','MARTIAL',NULL,3,'PLATINUM','FOCUS',ARRAY['COMPENDIUM','PHYSICAL','COMBO'],false,false)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE guild_combat_loadouts (
  user_id             integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  attack_spell_id     text REFERENCES guild_combat_abilities(id) ON DELETE SET NULL,
  attack_martial_id   text REFERENCES guild_combat_abilities(id) ON DELETE SET NULL,
  defense_spell_id    text REFERENCES guild_combat_abilities(id) ON DELETE SET NULL,
  defense_martial_id  text REFERENCES guild_combat_abilities(id) ON DELETE SET NULL,
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE guild_throne_combats (
  id                       uuid PRIMARY KEY,
  kingdom                  text NOT NULL REFERENCES guild_kingdoms(kingdom) ON DELETE CASCADE,
  challenger_user_id       integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  ruler_user_id            integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status                    text NOT NULL DEFAULT 'ACTIVE',
  winner_user_id            integer REFERENCES users(id) ON DELETE SET NULL,
  loser_user_id             integer REFERENCES users(id) ON DELETE SET NULL,
  challenger_shield         numeric(18,2) NOT NULL DEFAULT 0,
  ruler_shield              numeric(18,2) NOT NULL DEFAULT 0,
  challenger_last_action_at timestamptz,
  ruler_last_action_at      timestamptz,
  started_at                timestamptz NOT NULL DEFAULT now(),
  resolved_at               timestamptz,
  resolution                text,
  updated_at                timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT guild_throne_combats_different_users CHECK (challenger_user_id <> ruler_user_id),
  CONSTRAINT guild_throne_combats_status_valid
    CHECK (status IN ('ACTIVE','CHALLENGER_WON','RULER_WON','SPARED','CANCELLED')),
  CONSTRAINT guild_throne_combats_resolution_shape CHECK (
    (status = 'ACTIVE' AND winner_user_id IS NULL AND loser_user_id IS NULL AND resolved_at IS NULL)
    OR
    (status <> 'ACTIVE' AND resolved_at IS NOT NULL)
  ),
  CONSTRAINT guild_throne_combats_shield_valid CHECK (challenger_shield >= 0 AND ruler_shield >= 0)
);

CREATE UNIQUE INDEX guild_throne_combats_one_active_kingdom
  ON guild_throne_combats (kingdom) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX guild_throne_combats_one_active_challenger
  ON guild_throne_combats (challenger_user_id) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX guild_throne_combats_one_active_ruler
  ON guild_throne_combats (ruler_user_id) WHERE status = 'ACTIVE';

CREATE TABLE guild_throne_commands (
  user_id       integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  command_id    text NOT NULL,
  command_type  text NOT NULL,
  combat_id     uuid REFERENCES guild_throne_combats(id) ON DELETE SET NULL,
  response      jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, command_id)
);

CREATE INDEX guild_throne_commands_created_idx
  ON guild_throne_commands (created_at);

CREATE TABLE guild_throne_combat_actions (
  id                   bigserial PRIMARY KEY,
  combat_id            uuid NOT NULL REFERENCES guild_throne_combats(id) ON DELETE CASCADE,
  command_id            text NOT NULL,
  actor_user_id         integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  target_user_id        integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action_type           text NOT NULL,
  spell_ability_id      text REFERENCES guild_combat_abilities(id) ON DELETE SET NULL,
  martial_ability_id    text REFERENCES guild_combat_abilities(id) ON DELETE SET NULL,
  damage                numeric(18,2) NOT NULL DEFAULT 0,
  healing               numeric(18,2) NOT NULL DEFAULT 0,
  shield_gained         numeric(18,2) NOT NULL DEFAULT 0,
  shield_absorbed       numeric(18,2) NOT NULL DEFAULT 0,
  result                jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT guild_throne_combat_actions_type_valid CHECK (action_type IN ('ATTACK','SPARE','KILL','RETREAT')),
  CONSTRAINT guild_throne_combat_actions_values_valid CHECK (damage >= 0 AND healing >= 0 AND shield_gained >= 0 AND shield_absorbed >= 0),
  UNIQUE (actor_user_id, command_id)
);

CREATE INDEX guild_throne_combat_actions_combat_idx
  ON guild_throne_combat_actions (combat_id, created_at, id);
