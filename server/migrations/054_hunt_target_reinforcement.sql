ALTER TABLE beatmap_hunts
  ADD COLUMN reinforce_count integer NOT NULL DEFAULT 0 CHECK (reinforce_count >= 0),
  ADD COLUMN reinforced_at timestamptz;
