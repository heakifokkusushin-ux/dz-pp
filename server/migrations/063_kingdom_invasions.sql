-- Kingdom Invasions, score-contract licensing, conquest choices, and liberation.
-- This system is deliberately isolated from the existing Kingdoms War tables.

CREATE TABLE guild_kingdom_invasions (
  id uuid PRIMARY KEY,
  attacker_kingdom text NOT NULL REFERENCES guild_kingdoms(kingdom),
  defender_kingdom text NOT NULL REFERENCES guild_kingdoms(kingdom),
  declared_by integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'PREPARATION',
  declared_at timestamptz NOT NULL DEFAULT now(),
  preparation_ends_at timestamptz NOT NULL,
  combat_started_at timestamptz,
  combat_ends_at timestamptz,
  ended_at timestamptz,
  winner_kingdom text REFERENCES guild_kingdoms(kingdom),
  cancellation_reason text,
  attacker_cooldown_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT guild_kingdom_invasions_distinct_kingdoms CHECK (attacker_kingdom <> defender_kingdom),
  CONSTRAINT guild_kingdom_invasions_status_valid CHECK (status IN ('PREPARATION','COMBAT','ATTACKER_WON','DEFENDER_WON','TIMED_OUT','CANCELLED')),
  CONSTRAINT guild_kingdom_invasions_dates_valid CHECK (preparation_ends_at = declared_at + interval '15 days'),
  CONSTRAINT guild_kingdom_invasions_combat_dates_valid CHECK (
    (combat_started_at IS NULL AND combat_ends_at IS NULL)
    OR combat_ends_at = combat_started_at + interval '15 days'
  )
);

CREATE INDEX guild_kingdom_invasions_status_idx
  ON guild_kingdom_invasions (status, preparation_ends_at, combat_ends_at);
CREATE INDEX guild_kingdom_invasions_attacker_idx
  ON guild_kingdom_invasions (attacker_kingdom, declared_at DESC);
CREATE INDEX guild_kingdom_invasions_defender_idx
  ON guild_kingdom_invasions (defender_kingdom, declared_at DESC);

-- A separate lock row makes the "one active invasion per Kingdom" rule race-safe
-- even when two declarations arrive before either transaction commits.
CREATE TABLE guild_kingdom_invasion_locks (
  kingdom text PRIMARY KEY REFERENCES guild_kingdoms(kingdom),
  invasion_id uuid NOT NULL REFERENCES guild_kingdom_invasions(id) ON DELETE CASCADE,
  locked_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE guild_kingdom_invasion_cooldowns (
  attacker_kingdom text PRIMARY KEY REFERENCES guild_kingdoms(kingdom),
  source_invasion_id uuid NOT NULL REFERENCES guild_kingdom_invasions(id) ON DELETE CASCADE,
  cooldown_until timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE guild_kingdom_invasion_participants (
  invasion_id uuid NOT NULL REFERENCES guild_kingdom_invasions(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kingdom text NOT NULL REFERENCES guild_kingdoms(kingdom),
  side text NOT NULL,
  decision text NOT NULL,
  decided_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (invasion_id, user_id),
  CONSTRAINT guild_kingdom_invasion_participants_side_valid CHECK (side IN ('ATTACKER','DEFENDER')),
  CONSTRAINT guild_kingdom_invasion_participants_decision_valid CHECK (decision IN ('UNDECIDED','JOIN','DECLINE'))
);

CREATE INDEX guild_kingdom_invasion_participants_ready_idx
  ON guild_kingdom_invasion_participants (invasion_id, side, decision);

CREATE TABLE guild_kingdom_invasion_market_listings (
  id uuid PRIMARY KEY,
  invasion_id uuid NOT NULL REFERENCES guild_kingdom_invasions(id) ON DELETE CASCADE,
  seller_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_attempt_id uuid NOT NULL REFERENCES beatmap_hunt_attempts(id) ON DELETE RESTRICT,
  source_osu_score_id bigint NOT NULL,
  price_dzp integer NOT NULL CHECK (price_dzp > 0),
  status text NOT NULL DEFAULT 'OPEN',
  buyer_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sold_at timestamptz,
  cancelled_at timestamptz,
  CONSTRAINT guild_kingdom_invasion_market_status_valid CHECK (status IN ('OPEN','SOLD','CANCELLED'))
);

CREATE UNIQUE INDEX guild_kingdom_invasion_market_open_source_idx
  ON guild_kingdom_invasion_market_listings (invasion_id, source_osu_score_id)
  WHERE status = 'OPEN';

CREATE TABLE guild_kingdom_invasion_score_licenses (
  id uuid PRIMARY KEY,
  invasion_id uuid NOT NULL REFERENCES guild_kingdom_invasions(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL UNIQUE REFERENCES guild_kingdom_invasion_market_listings(id) ON DELETE RESTRICT,
  source_attempt_id uuid NOT NULL REFERENCES beatmap_hunt_attempts(id) ON DELETE RESTRICT,
  source_osu_score_id bigint NOT NULL,
  buyer_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_context text,
  assigned_contract_id uuid,
  purchased_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT guild_kingdom_invasion_score_licenses_context_valid CHECK (assigned_context IS NULL OR assigned_context IN ('INVASION','LIBERATION')),
  UNIQUE (invasion_id, source_osu_score_id)
);

CREATE TABLE guild_kingdom_invasion_contracts (
  id uuid PRIMARY KEY,
  invasion_id uuid NOT NULL REFERENCES guild_kingdom_invasions(id) ON DELETE CASCADE,
  owner_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  side text NOT NULL,
  source_attempt_id uuid NOT NULL REFERENCES beatmap_hunt_attempts(id) ON DELETE RESTRICT,
  source_hunt_id uuid NOT NULL REFERENCES beatmap_hunts(id) ON DELETE RESTRICT,
  source_osu_score_id bigint NOT NULL,
  target_score_data jsonb NOT NULL,
  requirements jsonb NOT NULL,
  origin text NOT NULL DEFAULT 'OWN',
  license_id uuid UNIQUE REFERENCES guild_kingdom_invasion_score_licenses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'ACTIVE',
  taken_down_by integer REFERENCES users(id) ON DELETE SET NULL,
  taken_down_score_id bigint,
  taken_down_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT guild_kingdom_invasion_contracts_side_valid CHECK (side IN ('ATTACKER','DEFENDER')),
  CONSTRAINT guild_kingdom_invasion_contracts_origin_valid CHECK (origin IN ('OWN','PURCHASED')),
  CONSTRAINT guild_kingdom_invasion_contracts_status_valid CHECK (status IN ('ACTIVE','TAKEN_DOWN')),
  UNIQUE (invasion_id, source_osu_score_id)
);

CREATE INDEX guild_kingdom_invasion_contracts_side_idx
  ON guild_kingdom_invasion_contracts (invasion_id, side, status);
CREATE INDEX guild_kingdom_invasion_contracts_owner_idx
  ON guild_kingdom_invasion_contracts (invasion_id, owner_user_id);

CREATE TABLE guild_kingdom_invasion_takedowns (
  id uuid PRIMARY KEY,
  invasion_id uuid NOT NULL REFERENCES guild_kingdom_invasions(id) ON DELETE CASCADE,
  contract_id uuid NOT NULL REFERENCES guild_kingdom_invasion_contracts(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  osu_score_id bigint NOT NULL,
  score_data jsonb NOT NULL,
  qualifies boolean NOT NULL,
  failure_reason text,
  improvement_score numeric(18,8) NOT NULL DEFAULT 0,
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contract_id, osu_score_id),
  UNIQUE (invasion_id, osu_score_id)
);

CREATE TABLE guild_kingdom_occupations (
  id uuid PRIMARY KEY,
  invasion_id uuid NOT NULL UNIQUE REFERENCES guild_kingdom_invasions(id) ON DELETE RESTRICT,
  occupier_kingdom text NOT NULL REFERENCES guild_kingdoms(kingdom),
  original_kingdom text NOT NULL REFERENCES guild_kingdoms(kingdom),
  status text NOT NULL DEFAULT 'ACTIVE',
  conquered_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT guild_kingdom_occupations_distinct_kingdoms CHECK (occupier_kingdom <> original_kingdom),
  CONSTRAINT guild_kingdom_occupations_status_valid CHECK (status IN ('ACTIVE','ASSIMILATED','LIBERATED'))
);

CREATE UNIQUE INDEX guild_kingdom_occupations_one_active_origin_idx
  ON guild_kingdom_occupations (original_kingdom)
  WHERE status IN ('ACTIVE','ASSIMILATED');

CREATE TABLE guild_kingdom_occupation_members (
  occupation_id uuid NOT NULL REFERENCES guild_kingdom_occupations(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice text,
  chosen_at timestamptz,
  PRIMARY KEY (occupation_id, user_id),
  CONSTRAINT guild_kingdom_occupation_members_choice_valid CHECK (choice IS NULL OR choice IN ('ASSIMILATE','LOYAL'))
);

CREATE INDEX guild_kingdom_occupation_pending_choice_idx
  ON guild_kingdom_occupation_members (user_id, occupation_id)
  WHERE choice IS NULL;

CREATE TABLE guild_liberation_movements (
  id uuid PRIMARY KEY,
  occupation_id uuid NOT NULL REFERENCES guild_kingdom_occupations(id) ON DELETE CASCADE,
  trigger_invasion_id uuid REFERENCES guild_kingdom_invasions(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'WAITING',
  activated_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT guild_liberation_movements_status_valid CHECK (status IN ('WAITING','ACTIVE','WON','FAILED'))
);

CREATE UNIQUE INDEX guild_liberation_movements_one_open_idx
  ON guild_liberation_movements (occupation_id)
  WHERE status IN ('WAITING','ACTIVE');

CREATE TABLE guild_liberation_contracts (
  id uuid PRIMARY KEY,
  movement_id uuid NOT NULL REFERENCES guild_liberation_movements(id) ON DELETE CASCADE,
  owner_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  side text NOT NULL,
  source_invasion_contract_id uuid REFERENCES guild_kingdom_invasion_contracts(id) ON DELETE RESTRICT,
  source_attempt_id uuid REFERENCES beatmap_hunt_attempts(id) ON DELETE RESTRICT,
  source_osu_score_id bigint NOT NULL,
  target_score_data jsonb NOT NULL,
  requirements jsonb NOT NULL,
  origin text NOT NULL DEFAULT 'OWN',
  license_id uuid UNIQUE REFERENCES guild_kingdom_invasion_score_licenses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'ACTIVE',
  taken_down_by integer REFERENCES users(id) ON DELETE SET NULL,
  taken_down_score_id bigint,
  taken_down_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT guild_liberation_contracts_side_valid CHECK (side IN ('LOYALIST','OCCUPIER')),
  CONSTRAINT guild_liberation_contracts_origin_valid CHECK (origin IN ('OWN','PURCHASED','WAR_SNAPSHOT')),
  CONSTRAINT guild_liberation_contracts_status_valid CHECK (status IN ('ACTIVE','TAKEN_DOWN')),
  UNIQUE (movement_id, source_osu_score_id)
);

CREATE INDEX guild_liberation_contracts_side_idx
  ON guild_liberation_contracts (movement_id, side, status);

CREATE TABLE guild_liberation_takedowns (
  id uuid PRIMARY KEY,
  movement_id uuid NOT NULL REFERENCES guild_liberation_movements(id) ON DELETE CASCADE,
  contract_id uuid NOT NULL REFERENCES guild_liberation_contracts(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  osu_score_id bigint NOT NULL,
  score_data jsonb NOT NULL,
  qualifies boolean NOT NULL,
  failure_reason text,
  improvement_score numeric(18,8) NOT NULL DEFAULT 0,
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contract_id, osu_score_id),
  UNIQUE (movement_id, osu_score_id)
);

CREATE TABLE guild_liberation_revival_votes (
  occupation_id uuid NOT NULL REFERENCES guild_kingdom_occupations(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opted_in boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (occupation_id, user_id)
);
