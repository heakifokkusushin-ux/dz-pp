-- One rewarded Party Quest may consume each Hunt attempt only once.
-- Historical member records and duplicate audit links remain untouched.
CREATE TABLE IF NOT EXISTS guild_party_quest_attempt_uses (
  attempt_id uuid PRIMARY KEY REFERENCES beatmap_hunt_attempts(id) ON DELETE RESTRICT,
  party_quest_id uuid NOT NULL REFERENCES guild_party_quests(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT guild_party_quest_attempt_uses_member_fk
    FOREIGN KEY (party_quest_id, user_id)
    REFERENCES guild_party_quest_members(party_quest_id, user_id)
    ON DELETE RESTRICT
);

-- Capture the earliest documented assignment for each historical attempt.
-- DISTINCT ON leaves every duplicate guild_party_quest_members row intact.
INSERT INTO guild_party_quest_attempt_uses (attempt_id, party_quest_id, user_id, claimed_at)
SELECT DISTINCT ON (m.attempt_id)
  m.attempt_id, m.party_quest_id, m.user_id, COALESCE(q.completed_at, q.accepted_at)
  FROM guild_party_quest_members m
JOIN guild_party_quests q ON q.id = m.party_quest_id
WHERE m.attempt_id IS NOT NULL
ORDER BY m.attempt_id, q.accepted_at ASC, m.party_quest_id ASC, m.user_id ASC
ON CONFLICT (attempt_id) DO NOTHING;
