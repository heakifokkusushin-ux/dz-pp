CREATE TABLE guild_war_champion_rewards (
  id uuid PRIMARY KEY,
  cycle_id uuid NOT NULL UNIQUE REFERENCES guild_war_cycles(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reward_type text NOT NULL DEFAULT 'OSU_SUPPORTER',
  supporter_months integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'PENDING',
  awarded_at timestamptz,
  awarded_by integer REFERENCES users(id) ON DELETE SET NULL,
  fulfillment_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT guild_war_champion_reward_type_valid CHECK (reward_type = 'OSU_SUPPORTER'),
  CONSTRAINT guild_war_champion_reward_months_valid CHECK (supporter_months > 0),
  CONSTRAINT guild_war_champion_reward_status_valid CHECK (status IN ('PENDING','AWARDED','VOID'))
);

CREATE INDEX guild_war_champion_rewards_status_idx
  ON guild_war_champion_rewards (status, created_at DESC);
