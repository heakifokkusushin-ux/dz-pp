-- Pending tier upgrades retain the Hunt's original expiry. Keep the
-- maintenance lookup indexed for both publishable and upgrade-pending Hunts.
DROP INDEX IF EXISTS beatmap_hunts_expiry;

CREATE INDEX beatmap_hunts_expiry
  ON beatmap_hunts (expires_at)
  WHERE status IN ('ACTIVE', 'PENDING_UPGRADE');
