CREATE TABLE guild_quest_rewards (
  hunt_id uuid PRIMARY KEY REFERENCES beatmap_hunts(id),
  user_id integer NOT NULL REFERENCES users(id),
  bounty_dzp integer NOT NULL CHECK (bounty_dzp > 0),
  earned_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  credited_dzp integer CHECK (credited_dzp >= 0 AND credited_dzp <= bounty_dzp)
);

CREATE INDEX guild_quest_rewards_owner ON guild_quest_rewards (user_id, earned_at DESC);
CREATE INDEX guild_kingdom_exp_ranking ON user_guild_profiles (kingdom, guild_exp DESC, user_id) WHERE onboarding_completed = true;
CREATE INDEX guild_completed_hunt_winners ON beatmap_hunts (winner_user_id) WHERE status = 'CLAIMED';

INSERT INTO guild_quest_rewards (hunt_id, user_id, bounty_dzp, earned_at)
SELECT h.id, h.winner_user_id, h.escrowed_dzp, h.completed_at
FROM beatmap_hunts h
WHERE h.status = 'CLAIMED' AND h.winner_user_id IS NOT NULL AND h.escrowed_dzp > 0
AND NOT EXISTS (SELECT 1 FROM dzp_ledger l WHERE l.reference_id = 'hunt-payout:' || h.id::text);

UPDATE beatmap_hunts h SET escrowed_dzp = 0
WHERE EXISTS (SELECT 1 FROM guild_quest_rewards r WHERE r.hunt_id = h.id);
