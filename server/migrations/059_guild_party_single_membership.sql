-- An adventurer may belong to at most one Adventurer Party.
-- Do not silently reconcile existing duplicates: the migration fails clearly if
-- legacy data violates the invariant and must be resolved deliberately.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM guild_party_members
    GROUP BY user_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add guild_party_members user uniqueness: duplicate Party memberships exist';
  END IF;
END $$;

CREATE UNIQUE INDEX guild_party_members_one_party_per_user_idx
  ON guild_party_members (user_id);
