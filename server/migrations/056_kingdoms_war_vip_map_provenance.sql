CREATE TABLE guild_war_vip_map_submissions (
  id uuid PRIMARY KEY,
  cycle_id uuid NOT NULL REFERENCES guild_war_cycles(id) ON DELETE CASCADE,
  supplier_user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  difficulty_id bigint NOT NULL,
  beatmap_id bigint NOT NULL,
  beatmapset_id bigint,
  mod_requirement text NOT NULL DEFAULT 'FM',
  challenge_requirement jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'SUBMITTED',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by integer REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text NOT NULL DEFAULT '',
  CONSTRAINT guild_war_vip_map_submission_status_valid CHECK (status IN ('SUBMITTED','APPROVED','REJECTED'))
);

CREATE INDEX guild_war_vip_map_submissions_review_idx
  ON guild_war_vip_map_submissions (cycle_id, status, submitted_at);

CREATE INDEX guild_war_vip_map_submissions_supplier_idx
  ON guild_war_vip_map_submissions (supplier_user_id, submitted_at DESC);

ALTER TABLE guild_war_maps
  ADD COLUMN vip_submission_id uuid REFERENCES guild_war_vip_map_submissions(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX guild_war_maps_vip_submission_idx
  ON guild_war_maps (vip_submission_id)
  WHERE vip_submission_id IS NOT NULL;
