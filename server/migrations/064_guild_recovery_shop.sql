-- Guild resource recovery consumables.
--
-- The user approved HP/MP/Focus recovery items, but did not set final prices or
-- restore amounts. These starter rows are intentionally data-driven so balance
-- tuning can change in SQL/admin tooling without another schema change.

CREATE TABLE IF NOT EXISTS guild_recovery_shop_items (
  id                text PRIMARY KEY,
  name              text        NOT NULL,
  description       text        NOT NULL,
  resource_type     text        NOT NULL,
  resource_tier     smallint,
  restore_amount    numeric(14,2) NOT NULL,
  price_dzp         integer     NOT NULL,
  lifecycle         text        NOT NULL DEFAULT 'active',
  display_order     integer     NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT guild_recovery_shop_items_resource_valid
    CHECK (resource_type IN ('HP', 'MP', 'FOCUS')),
  CONSTRAINT guild_recovery_shop_items_tier_valid
    CHECK (
      (resource_type = 'HP' AND resource_tier IS NULL)
      OR
      (resource_type IN ('MP', 'FOCUS') AND resource_tier BETWEEN 1 AND 4)
    ),
  CONSTRAINT guild_recovery_shop_items_amount_positive
    CHECK (restore_amount > 0),
  CONSTRAINT guild_recovery_shop_items_price_positive
    CHECK (price_dzp > 0),
  CONSTRAINT guild_recovery_shop_items_lifecycle_valid
    CHECK (lifecycle IN ('active', 'retired'))
);

CREATE INDEX IF NOT EXISTS guild_recovery_shop_items_active_order
  ON guild_recovery_shop_items (lifecycle, display_order, id);

CREATE TABLE IF NOT EXISTS guild_recovery_shop_purchases (
  id                uuid PRIMARY KEY,
  user_id           integer     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id           text        NOT NULL REFERENCES guild_recovery_shop_items(id),
  season            integer     NOT NULL,
  price_dzp         integer     NOT NULL,
  resource_type     text        NOT NULL,
  resource_tier     smallint,
  requested_amount  numeric(14,2) NOT NULL,
  applied_amount    numeric(14,2) NOT NULL,
  dzp_ledger_id     bigint      NOT NULL REFERENCES dzp_ledger(id),
  purchased_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT guild_recovery_shop_purchases_season_positive
    CHECK (season > 0),
  CONSTRAINT guild_recovery_shop_purchases_price_positive
    CHECK (price_dzp > 0),
  CONSTRAINT guild_recovery_shop_purchases_amount_valid
    CHECK (requested_amount > 0 AND applied_amount > 0 AND applied_amount <= requested_amount)
);

CREATE INDEX IF NOT EXISTS guild_recovery_shop_purchases_user_created
  ON guild_recovery_shop_purchases (user_id, purchased_at DESC);

-- Starter tuning: each item restores 10% of the post-revival T1 default pool.
-- Prices and amounts are intentionally editable configuration, not hard-coded
-- gameplay constants and not claimed as final economy values.
INSERT INTO guild_recovery_shop_items (
  id,
  name,
  description,
  resource_type,
  resource_tier,
  restore_amount,
  price_dzp,
  lifecycle,
  display_order
)
VALUES
  (
    'guild-hp-recovery-potion',
    'HP Recovery Potion',
    'Restores up to 1,000 HP without increasing your earned maximum.',
    'HP',
    NULL,
    1000,
    250,
    'active',
    100
  ),
  (
    'guild-mp-recovery-potion-t1',
    'MP Recovery Potion',
    'Restores up to 10 T1 MP without increasing your earned maximum.',
    'MP',
    1,
    10,
    250,
    'active',
    101
  ),
  (
    'guild-focus-recovery-potion-t1',
    'Focus Recovery Potion',
    'Restores up to 20 T1 Focus without increasing your earned maximum.',
    'FOCUS',
    1,
    20,
    250,
    'active',
    102
  )
ON CONFLICT (id) DO NOTHING;
