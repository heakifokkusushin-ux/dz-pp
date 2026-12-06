-- Nullable for historical imports: a zero-miss play is not proof of a full combo.
ALTER TABLE duels ADD COLUMN IF NOT EXISTS challenger_max_combo integer;
ALTER TABLE duels ADD COLUMN IF NOT EXISTS opponent_max_combo integer;
ALTER TABLE duels ADD COLUMN IF NOT EXISTS challenger_full_combo boolean;
ALTER TABLE duels ADD COLUMN IF NOT EXISTS opponent_full_combo boolean;

UPDATE duels SET requirement = 'Best Accuracy' WHERE lower(requirement) = 'best accuracy';
UPDATE duels SET requirement = 'Top #1 Score' WHERE lower(requirement) IN ('score', 'best score');
CREATE INDEX IF NOT EXISTS duels_pending_expiry_idx ON duels (ends_at) WHERE status IN ('open', 'live');
