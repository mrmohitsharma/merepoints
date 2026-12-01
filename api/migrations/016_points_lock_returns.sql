-- Points lock (new points can't be redeemed for N hours) and bill returns / partial returns.
--
-- Lock: every lot gets unlocks_at. Redemption only uses unlocked lots. Milestones (lifetime totals) and loyalty goals
-- only count points/bills once unlocked: `counted` flips when the unlock job (or an earn with lock 0) adds the lot to lifetime.
-- Lots that exist today are unlocked and counted already (defaults below).
--
-- Returns: the shop enters the returned amount on a bill. The points that bill would lose (same rule the bill used) go
-- on hold. The customer can Accept, Dispute or do nothing (auto-applied after N hours). Disputes go to the shop first,
-- then Super Admin. Anything the customer had already spent becomes points owed, taken from future earnings.

ALTER TYPE ledger_type ADD VALUE IF NOT EXISTS 'return_hold';
ALTER TYPE ledger_type ADD VALUE IF NOT EXISTS 'return_release';
ALTER TYPE ledger_type ADD VALUE IF NOT EXISTS 'return_apply';
ALTER TYPE ledger_type ADD VALUE IF NOT EXISTS 'owed_recovery';

ALTER TABLE point_lots
  ADD COLUMN unlocks_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN counted         BOOLEAN     NOT NULL DEFAULT TRUE,
  ADD COLUMN points_returned INTEGER     NOT NULL DEFAULT 0 CHECK (points_returned >= 0);
ALTER TABLE point_lots ALTER COLUMN counted SET DEFAULT FALSE;
-- The unlock job only reads lots still waiting to be counted.
CREATE INDEX point_lots_uncounted ON point_lots (unlocks_at) WHERE NOT counted;
CREATE INDEX point_lots_locked ON point_lots (customer_id, shop_id, unlocks_at) WHERE points_remaining > 0;

ALTER TABLE bills
  ADD COLUMN unlocks_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN returned_paise  BIGINT      NOT NULL DEFAULT 0 CHECK (returned_paise >= 0),
  ADD COLUMN returned_points INTEGER     NOT NULL DEFAULT 0 CHECK (returned_points >= 0);
UPDATE bills SET unlocks_at = created_at;
ALTER TABLE bills ADD CONSTRAINT bills_returned_le_amount CHECK (returned_paise <= amount_paise);

ALTER TABLE wallets
  ADD COLUMN return_held_points BIGINT NOT NULL DEFAULT 0 CHECK (return_held_points >= 0),  -- inside an open return
  ADD COLUMN owed_points        BIGINT NOT NULL DEFAULT 0 CHECK (owed_points >= 0);         -- taken from future earnings

-- Per-shop overrides of the platform defaults below. NULL = use the platform value.
ALTER TABLE shops
  ADD COLUMN points_lock_hours         INTEGER CHECK (points_lock_hours BETWEEN 0 AND 720),
  ADD COLUMN return_window_days        INTEGER CHECK (return_window_days BETWEEN 0 AND 365),
  ADD COLUMN return_auto_confirm_hours INTEGER CHECK (return_auto_confirm_hours BETWEEN 1 AND 720),
  ADD COLUMN return_escalate_hours     INTEGER CHECK (return_escalate_hours BETWEEN 1 AND 720);

ALTER TABLE shop_members ADD COLUMN can_return BOOLEAN NOT NULL DEFAULT FALSE;

-- Which ledger entry paid a goal bonus, so a return that undoes the goal can take exactly that bonus back.
ALTER TABLE goal_awards ADD COLUMN entry_id BIGINT;

CREATE TYPE bill_return_status AS ENUM ('pending', 'disputed', 'escalated', 'applied', 'withdrawn', 'rejected');

CREATE TABLE bill_returns (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id         VARCHAR(20) NOT NULL UNIQUE,
  shop_id           BIGINT NOT NULL REFERENCES shops(id),
  customer_id       BIGINT NOT NULL REFERENCES customers(user_id),
  bill_id           BIGINT NOT NULL REFERENCES bills(id),
  amount_paise      BIGINT NOT NULL CHECK (amount_paise > 0),      -- goods returned, in this return
  points            INTEGER NOT NULL CHECK (points >= 0),          -- points this return takes back
  held_points       INTEGER NOT NULL DEFAULT 0 CHECK (held_points >= 0 AND held_points <= points),
  status            bill_return_status NOT NULL DEFAULT 'pending',
  note              TEXT,                                          -- shop's note (what came back)
  dispute_note      TEXT,
  resolution_note   TEXT,
  auto_apply_at     TIMESTAMPTZ NOT NULL,                          -- pending: applied by itself at this time
  escalate_at       TIMESTAMPTZ,                                   -- disputed: goes to Super Admin at this time
  taken_points      INTEGER NOT NULL DEFAULT 0,                    -- at apply: taken from the customer's other points
  owed_points       INTEGER NOT NULL DEFAULT 0,                    -- at apply: could not be taken, now owed
  applied_via       TEXT,                                          -- customer | auto | admin
  created_by        BIGINT NOT NULL REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  disputed_at       TIMESTAMPTZ,
  escalated_at      TIMESTAMPTZ,
  closed_at         TIMESTAMPTZ,
  closed_by_admin   BIGINT REFERENCES admin_users(id)
);
-- One open return per bill at a time.
CREATE UNIQUE INDEX bill_returns_one_open ON bill_returns (bill_id) WHERE status IN ('pending', 'disputed', 'escalated');
CREATE INDEX bill_returns_shop ON bill_returns (shop_id, created_at DESC);
CREATE INDEX bill_returns_customer_open ON bill_returns (customer_id) WHERE status IN ('pending', 'disputed', 'escalated');
CREATE INDEX bill_returns_due ON bill_returns (auto_apply_at) WHERE status = 'pending';
CREATE INDEX bill_returns_escalate_due ON bill_returns (escalate_at) WHERE status = 'disputed';

-- Which lots a return holds, so withdraw / reject puts points back exactly.
CREATE TABLE bill_return_lots (
  return_id BIGINT NOT NULL REFERENCES bill_returns(id),
  lot_id    BIGINT NOT NULL REFERENCES point_lots(id),
  points    INTEGER NOT NULL CHECK (points > 0),
  PRIMARY KEY (return_id, lot_id)
);

ALTER TABLE ledger_entries ADD COLUMN return_id BIGINT REFERENCES bill_returns(id);

INSERT INTO platform_settings (key, value) VALUES
 ('points_lock_hours', '24'),
 ('return_window_days', '30'),
 ('return_auto_confirm_hours', '24'),
 ('return_escalate_hours', '48')
ON CONFLICT (key) DO NOTHING;
