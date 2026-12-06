-- Preserve independent Hunt entries and escrows while preventing a single osu!
-- play from repeatedly generating generic Hunt progression credits.
CREATE TABLE guild_hunt_score_progression_credits (
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  osu_score_id bigint NOT NULL,
  first_attempt_id uuid REFERENCES beatmap_hunt_attempts(id) ON DELETE SET NULL,
  first_hunt_id uuid REFERENCES beatmap_hunts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, osu_score_id)
);

-- Retain existing credited progression; no retroactive XP/resource changes.
INSERT INTO guild_hunt_score_progression_credits (user_id, osu_score_id, first_attempt_id, first_hunt_id)
SELECT DISTINCT ON (a.user_id, a.osu_score_id)
  a.user_id, a.osu_score_id, a.id, a.hunt_id
FROM beatmap_hunt_attempts a
WHERE EXISTS (
    SELECT 1 FROM guild_exp_events e
    WHERE e.attempt_id = a.id AND e.delta_exp > 0
  )
  OR EXISTS (
    SELECT 1 FROM guild_combat_resource_sources s
    WHERE s.user_id = a.user_id AND s.hunt_id = a.hunt_id
  )
ORDER BY a.user_id, a.osu_score_id, a.submitted_at ASC, a.id ASC
ON CONFLICT (user_id, osu_score_id) DO NOTHING;
