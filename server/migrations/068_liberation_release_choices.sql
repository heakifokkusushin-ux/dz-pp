-- Persist each loyalist's decision after an occupier with no defense targets falls.
-- A restored homeland does not resolve the other players' choices.
ALTER TABLE guild_liberation_movements
  DROP CONSTRAINT guild_liberation_movements_status_valid;
ALTER TABLE guild_liberation_movements
  ADD CONSTRAINT guild_liberation_movements_status_valid
  CHECK (status IN ('WAITING','ACTIVE','CHOOSING','WON','FAILED'));

DROP INDEX guild_liberation_movements_one_open_idx;
CREATE UNIQUE INDEX guild_liberation_movements_one_open_idx
  ON guild_liberation_movements (occupation_id)
  WHERE status IN ('WAITING','ACTIVE','CHOOSING');

CREATE TABLE guild_liberation_release_choices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occupation_id uuid NOT NULL REFERENCES guild_kingdom_occupations(id) ON DELETE CASCADE,
  invasion_id uuid NOT NULL REFERENCES guild_kingdom_invasions(id) ON DELETE RESTRICT,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  original_kingdom text NOT NULL REFERENCES guild_kingdoms(kingdom),
  former_occupier_kingdom text NOT NULL REFERENCES guild_kingdoms(kingdom),
  destination_kingdom text NOT NULL REFERENCES guild_kingdoms(kingdom),
  choice text CHECK (choice IN ('RESTORE','JOIN')),
  created_at timestamptz NOT NULL DEFAULT now(),
  chosen_at timestamptz,
  UNIQUE (occupation_id, invasion_id, user_id),
  CHECK ((choice IS NULL) = (chosen_at IS NULL))
);
CREATE INDEX guild_liberation_release_pending_idx
  ON guild_liberation_release_choices (user_id, created_at, id)
  WHERE choice IS NULL;

