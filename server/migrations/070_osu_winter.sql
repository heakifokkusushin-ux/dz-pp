-- Reusable osu!Winter editions. Existing Monthly Competition tables are untouched.

CREATE TABLE winter_editions (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  start_date date NOT NULL,
  publish_time time NOT NULL DEFAULT '18:00',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'live', 'completed')),
  closes_at timestamptz,
  created_by integer REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  last_standings_snapshot jsonb
);

CREATE UNIQUE INDEX winter_one_live_edition ON winter_editions ((status)) WHERE status = 'live';

CREATE TABLE winter_days (
  id bigserial PRIMARY KEY,
  edition_id bigint NOT NULL REFERENCES winter_editions(id) ON DELETE CASCADE,
  day_number smallint NOT NULL CHECK (day_number BETWEEN 1 AND 20),
  beatmap_id bigint,
  beatmapset_id bigint,
  title text,
  artist text,
  mapper text,
  difficulty_name text,
  cover_url text,
  preview_url text,
  stars numeric(4,2),
  beatmap_max_combo integer,
  mod_requirement text NOT NULL DEFAULT 'NM',
  requirements jsonb NOT NULL DEFAULT '{}'::jsonb,
  publish_mode text NOT NULL DEFAULT 'automatic' CHECK (publish_mode IN ('automatic', 'manual')),
  scheduled_at timestamptz NOT NULL,
  schedule_overridden boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'locked')),
  current_leader_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  winner_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  winner_status text NOT NULL DEFAULT 'pending' CHECK (winner_status IN ('pending', 'needs_resolution', 'resolved', 'no_eligible_scores')),
  winner_resolved_by integer REFERENCES users(id) ON DELETE SET NULL,
  winner_resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT winter_days_edition_day_unique UNIQUE (edition_id, day_number),
  CONSTRAINT winter_day_beatmap_required CHECK (
    (beatmap_id IS NULL AND title IS NULL) OR (beatmap_id IS NOT NULL AND title IS NOT NULL)
  )
);

CREATE INDEX winter_days_due ON winter_days (scheduled_at) WHERE status = 'draft' AND publish_mode = 'automatic';
CREATE INDEX winter_days_edition_status ON winter_days (edition_id, status, day_number);

CREATE TABLE winter_scores (
  id bigserial PRIMARY KEY,
  day_id bigint NOT NULL REFERENCES winter_days(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  osu_score_id bigint NOT NULL,
  score bigint NOT NULL,
  accuracy numeric(6,3) NOT NULL,
  misses integer NOT NULL,
  max_combo integer NOT NULL,
  mods text NOT NULL DEFAULT 'NM',
  ended_at timestamptz NOT NULL,
  qualified boolean NOT NULL DEFAULT false,
  synced_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT winter_scores_one_per_player_day UNIQUE (day_id, user_id)
);

CREATE INDEX winter_scores_leaderboard ON winter_scores (day_id, qualified DESC, score DESC, accuracy DESC);

CREATE TABLE winter_score_syncs (
  day_id bigint NOT NULL REFERENCES winter_days(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_checked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day_id, user_id)
);

CREATE TABLE winter_updates (
  id bigserial PRIMARY KEY,
  edition_id bigint NOT NULL REFERENCES winter_editions(id) ON DELETE CASCADE,
  day_id bigint REFERENCES winter_days(id) ON DELETE CASCADE,
  update_type text NOT NULL CHECK (update_type IN ('daily_release', 'leader_change', 'provisional_standings', 'admin')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX winter_updates_recent ON winter_updates (edition_id, created_at DESC);

CREATE TABLE winter_discord_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  webhook_url text,
  daily_release_enabled boolean NOT NULL DEFAULT true,
  provisional_standings_enabled boolean NOT NULL DEFAULT true,
  first_place_changes_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO winter_discord_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE winter_standing_resolutions (
  edition_id bigint NOT NULL REFERENCES winter_editions(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wins integer NOT NULL,
  seconds integer NOT NULL,
  thirds integer NOT NULL,
  rank_order integer NOT NULL CHECK (rank_order > 0),
  resolved_by integer REFERENCES users(id) ON DELETE SET NULL,
  resolved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (edition_id, user_id),
  UNIQUE (edition_id, wins, seconds, thirds, rank_order)
);
