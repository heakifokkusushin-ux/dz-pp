ALTER TABLE user_guild_profiles ADD COLUMN rank_gate_started_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE guild_gate_tests (
  target_rank text PRIMARY KEY REFERENCES guild_rank_definitions(rank),
  difficulty_id bigint,
  title text NOT NULL,
  max_combo integer,
  requirements jsonb NOT NULL DEFAULT '{"minAccuracy":98,"requiredMods":["NM"],"exactMods":true}',
  enabled boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,
  updated_by integer REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (target_rank <> 'IRON'),
  CHECK (NOT enabled OR (difficulty_id IS NOT NULL AND difficulty_id > 0))
);

INSERT INTO guild_gate_tests (target_rank, title)
SELECT rank, initcap(lower(rank)) || ' Gate Test' FROM guild_rank_definitions WHERE rank <> 'IRON';

CREATE TABLE guild_gate_passes (
  id uuid PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_rank text NOT NULL REFERENCES guild_rank_definitions(rank),
  target_rank text NOT NULL REFERENCES guild_gate_tests(target_rank),
  gate_revision integer NOT NULL,
  rank_started_at timestamptz NOT NULL,
  osu_score_id bigint NOT NULL,
  score_snapshot jsonb NOT NULL,
  passed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, target_rank, gate_revision, rank_started_at)
);
