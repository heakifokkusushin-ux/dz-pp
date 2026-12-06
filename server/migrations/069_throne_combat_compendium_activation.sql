-- 069_throne_combat_compendium_activation.sql
-- Activate and balance the Overlord spell (Tiers 1-10 + Super-Tier lore) and martial-art compendium
-- so players can browse, equip, and counter with the full catalog in the Royal Throne Arena.
-- The migration runner wraps this file in a transaction; do not add BEGIN/COMMIT here.

-- Super-Tier lore entries: active in catalog for Grimoire inspection, uncastable in throne PvP (is_super_tier = true).
UPDATE guild_combat_abilities
SET is_active = true,
    damage = CASE id
      WHEN 'spell_ia_shub_niggurath' THEN 6500
      WHEN 'spell_sword_of_damocles' THEN 6000
      WHEN 'spell_pandemonium' THEN 4800
      WHEN 'spell_pantheon' THEN 4800
      ELSE 4000
    END,
    shield = CASE id
      WHEN 'spell_creation' THEN 3500
      WHEN 'spell_judgement_of_osiris' THEN 3000
      ELSE 0
    END,
    healing = CASE id
      WHEN 'spell_wish_upon_a_star' THEN 5000
      ELSE 0
    END,
    updated_at = now()
WHERE is_super_tier = true;

-- 1st & 2nd Tier Magic (Beginner Family · T1 · Iron/Copper)
UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"1":16}'::jsonb,
    damage = 240,
    tags = ARRAY['MAGIC','ACID','PROJECTILE'],
    updated_at = now()
WHERE id = 'spell_acid_arrow';

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"1":18}'::jsonb,
    damage = 280,
    counter_tags = ARRAY['GUARD'],
    tags = ARRAY['MAGIC','FORCE'],
    updated_at = now()
WHERE id = 'spell_shock_wave';

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"1":20}'::jsonb,
    damage = 310,
    tags = ARRAY['MAGIC','LIGHTNING','PIERCE'],
    updated_at = now()
WHERE id = 'spell_thunderlance';

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"1":14}'::jsonb,
    shield = 320,
    counter_tags = ARRAY['DARK','CURSE','UNDEAD'],
    tags = ARRAY['MAGIC','HOLY','WARD'],
    updated_at = now()
WHERE id = 'spell_anti_evil_protection';

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"1":15}'::jsonb,
    shield = 260,
    counter_tags = ARRAY['PROJECTILE','SPEED'],
    tags = ARRAY['MAGIC','STEALTH','WARD'],
    updated_at = now()
WHERE id IN ('spell_camouflage','spell_invisibility','spell_silence');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"1":15}'::jsonb,
    damage = 210,
    healing = 120,
    tags = ARRAY['MAGIC','BUFF'],
    updated_at = now()
WHERE id IN ('spell_lesser_strength','spell_lesser_dexterity','spell_hawk_eye','spell_cure_disease','spell_summon_undead_1st','spell_sleep','spell_quick_march','spell_odorless','spell_rabbit_ears','spell_message');

-- 3rd, 4th & 5th Tier Magic (Advanced Family · T2 · Silver/Gold)
UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"2":24,"1":38}'::jsonb,
    damage = 740,
    tags = ARRAY['MAGIC','FIRE'],
    updated_at = now()
WHERE id IN ('spell_grand_fireball','spell_burn_lance','spell_undead_flame');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"2":22,"1":35}'::jsonb,
    damage = 680,
    counter_tags = ARRAY['FIRE','SPEED'],
    tags = ARRAY['MAGIC','ICE','FROST'],
    updated_at = now()
WHERE id IN ('spell_ice_gale','spell_icing_burst','spell_crystal_lance','spell_dehydration');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"2":26,"1":42}'::jsonb,
    damage = 790,
    counter_tags = ARRAY['UNDEAD','DARK','SUMMON'],
    tags = ARRAY['MAGIC','HOLY','LIGHTNING'],
    updated_at = now()
WHERE id IN ('spell_holy_ray','spell_dragon_lightning','spell_summon_angel');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"2":22,"1":36}'::jsonb,
    healing = 560,
    shield = 240,
    tags = ARRAY['MAGIC','HEALING','WARD'],
    updated_at = now()
WHERE id IN ('spell_heavy_recover','spell_raise_dead');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"2":20,"1":32}'::jsonb,
    shield = 520,
    counter_tags = ARRAY['STRIKE','PHYSICAL','PROJECTILE'],
    tags = ARRAY['MAGIC','MOBILITY','SUMMON'],
    updated_at = now()
WHERE id IN ('spell_dimensional_move','spell_teleportation','spell_fly','spell_haste','spell_slow','spell_sand_field_all','spell_create_undead','spell_summon_monster_3rd','spell_magic_vision','spell_charm_species','spell_control_cloud');

-- 6th, 7th & 8th Tier Magic (Elite Family · T3 · Platinum/Mithril)
UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"3":30,"2":48,"1":75}'::jsonb,
    damage = 1120,
    counter_tags = ARRAY['WARD','ICE'],
    tags = ARRAY['MAGIC','FIRE','HELLFIRE'],
    updated_at = now()
WHERE id IN ('spell_hell_flame','spell_hellfire_wall','spell_wall_of_hell','spell_flamewing','spell_napalm');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"3":32,"2":52,"1":80}'::jsonb,
    damage = 1200,
    counter_tags = ARRAY['SUMMON','UNDEAD','DARK'],
    tags = ARRAY['MAGIC','LIGHTNING','HOLY'],
    updated_at = now()
WHERE id IN ('spell_chain_dragon_lightning','spell_holy_smite','spell_astral_smite');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"3":34,"2":54,"1":85}'::jsonb,
    damage = 1260,
    counter_tags = ARRAY['GUARD','SHIELD'],
    tags = ARRAY['MAGIC','DARK','CURSE','VOID'],
    updated_at = now()
WHERE id IN ('spell_black_hole','spell_death','spell_energy_drain','spell_wave_of_pain','spell_greater_word_of_curse');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"3":28,"2":45,"1":70}'::jsonb,
    healing = 780,
    shield = 480,
    counter_tags = ARRAY['INSTANT_DEATH','MOBILITY'],
    tags = ARRAY['MAGIC','RESURRECTION','WARD'],
    updated_at = now()
WHERE id IN ('spell_phoenix_flame','spell_resurrection','spell_dimensional_lock','spell_greater_teleportation','spell_focus_magic','spell_create_greater_undead','spell_control_weather','spell_obey');

-- 9th & 10th Tier Magic (Legendary Master Family · T4 · Orichalcum/Adamantite)
UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"4":36,"3":58,"2":88,"1":130}'::jsonb,
    damage = 1850,
    counter_tags = ARRAY['SPEED','PHYSICAL','SUMMON'],
    tags = ARRAY['MAGIC','INSTANT_DEATH','DARK'],
    updated_at = now()
WHERE id IN ('spell_grasp_heart','spell_true_death','spell_cry_of_the_banshee');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"4":38,"3":60,"2":92,"1":135}'::jsonb,
    damage = 1950,
    counter_tags = ARRAY['WARD','GUARD'],
    tags = ARRAY['MAGIC','FIRE','LIGHTNING','STORM'],
    updated_at = now()
WHERE id IN ('spell_vermilion_nova','spell_call_greater_thunder','spell_nuclear_blast','spell_tempest','spell_crack_in_the_ground','spell_meteor_fall','spell_uriel','spell_armageddon_evil','spell_armageddon_good','spell_create_high_tier_undead','spell_summon_monster_10th');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"4":34,"3":55,"2":84,"1":120}'::jsonb,
    healing = 650,
    shield = 1350,
    counter_tags = ARRAY['PHYSICAL','STRIKE','COMBO','SUMMON','PROJECTILE'],
    tags = ARRAY['MAGIC','WARD','SHIELD','TIME'],
    updated_at = now()
WHERE id IN ('spell_body_of_effulgent_beryl','spell_time_stop','spell_temporal_stasis','spell_perfect_unknowable','spell_greater_rejection','spell_true_resurrection');

-- New World Martial Arts (Tiers 1-3 · Iron to Platinum)
UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"1":24,"2":18}'::jsonb,
    damage = 360,
    tags = ARRAY['PHYSICAL','SPEED','STRIKE'],
    updated_at = now()
WHERE id IN ('martial_fourfold_slash_of_light','martial_severing_blade');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"1":22,"2":16}'::jsonb,
    damage = 220,
    shield = 280,
    counter_tags = ARRAY['STRIKE','SPEED'],
    tags = ARRAY['PHYSICAL','GUARD','BUFF'],
    updated_at = now()
WHERE id IN ('martial_brief_seal','martial_ability_boost','martial_pace_of_the_wind');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"2":34,"1":52}'::jsonb,
    damage = 640,
    counter_tags = ARRAY['GUARD','SHIELD','WARD'],
    tags = ARRAY['PHYSICAL','STRIKE','COMBO'],
    updated_at = now()
WHERE id IN ('martial_sixfold_slash_of_light','martial_grand_power_strike','martial_weapon_sunder');

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"2":28,"1":42}'::jsonb,
    shield = 620,
    counter_tags = ARRAY['STEALTH','SPEED','PROJECTILE'],
    tags = ARRAY['PHYSICAL','GUARD','PERCEPTION'],
    updated_at = now()
WHERE id = 'martial_field';

UPDATE guild_combat_abilities
SET is_active = true,
    resource_costs = '{"3":40,"2":62,"1":95}'::jsonb,
    damage = 1050,
    counter_tags = ARRAY['WARD','STEALTH'],
    tags = ARRAY['PHYSICAL','SPEED','COMBO'],
    updated_at = now()
WHERE id IN ('martial_wind_of_the_great_forest','martial_nail_clipper');
