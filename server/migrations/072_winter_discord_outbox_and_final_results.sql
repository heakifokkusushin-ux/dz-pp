-- Winter-only durable Discord delivery and one-time final event announcement.
-- This migration does not alter Monthly Competition tables or behavior.

ALTER TABLE winter_editions
  ADD COLUMN final_results_announced_at timestamptz;

CREATE TABLE winter_discord_outbox (
  id bigserial PRIMARY KEY,
  notification_kind text NOT NULL CHECK (notification_kind IN ('daily', 'standings', 'leader')),
  content text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX winter_discord_outbox_pending
  ON winter_discord_outbox (next_attempt_at, id)
  WHERE sent_at IS NULL AND attempts < 5;
