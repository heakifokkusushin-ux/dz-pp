-- Existing journeys keep their original migration semantics, except rulers keep their crown and home.
ALTER TABLE user_guild_profiles
  ADD COLUMN travel_kind text,
  ADD COLUMN visiting_kingdom text REFERENCES guild_kingdoms(kingdom);
UPDATE user_guild_profiles SET travel_kind='MIGRATE' WHERE travel_destination IS NOT NULL;
UPDATE user_guild_profiles p SET travel_kind='VISIT'
WHERE p.travel_destination IS NOT NULL AND EXISTS (
  SELECT 1 FROM guild_kingdom_thrones t WHERE t.kingdom=p.kingdom AND t.ruler_user_id=p.user_id
);
ALTER TABLE user_guild_profiles ADD CONSTRAINT guild_travel_kind_valid
  CHECK (travel_kind IS NULL OR travel_kind IN ('VISIT','MIGRATE','RETURN'));
ALTER TABLE guild_travel_events ADD COLUMN travel_kind text NOT NULL DEFAULT 'MIGRATE'
  CHECK (travel_kind IN ('VISIT','MIGRATE','RETURN'));

CREATE INDEX guild_throne_combats_expiry ON guild_throne_combats(started_at) WHERE status='ACTIVE';

-- Bring ongoing invasions onto mandatory defense without deleting scores.
INSERT INTO guild_kingdom_invasion_participants (invasion_id,user_id,kingdom,side,decision)
SELECT i.id,p.user_id,p.kingdom,'DEFENDER','JOIN'
FROM guild_kingdom_invasions i JOIN user_guild_profiles p ON p.kingdom=i.defender_kingdom
WHERE i.status IN ('PREPARATION','COMBAT') AND p.registration_status='ACTIVE' AND p.onboarding_completed
ON CONFLICT (invasion_id,user_id) DO UPDATE SET decision='JOIN',updated_at=now()
WHERE guild_kingdom_invasion_participants.side='DEFENDER';
