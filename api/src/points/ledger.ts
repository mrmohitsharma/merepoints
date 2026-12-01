import { PoolClient } from 'pg';
import { E } from '../common/errors';
import { publicId } from '../common/util';

/** Business day for counters and limits. */
export const IST_TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;
export const IST_DAY_START = `(date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')`;

export interface WalletRow {
  customer_id: number; shop_id: number; balance_points: number; held_points: number;
  earned_points: number; redeemed_points: number; blocked: boolean; return_held_points: number; owed_points: number;
}

/**
 * Lock order everywhere: wallet -> customer -> point_lots -> gift -> shop_daily_stats.
 * Creating the wallet first (ON CONFLICT DO NOTHING) means the FOR UPDATE always finds a row.
 */
export async function lockWallet(c: PoolClient, customerId: number, shopId: number, create: boolean) {
  let created = false;
  if (create) {
    const r = await c.query('INSERT INTO wallets (customer_id, shop_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [customerId, shopId]);
    created = (r.rowCount ?? 0) > 0;
  }
  const w = (await c.query<WalletRow>('SELECT * FROM wallets WHERE customer_id = $1 AND shop_id = $2 FOR UPDATE', [customerId, shopId])).rows[0];
  if (!w) throw E.notFound('Points card at this shop');
  return { w, created };
}

export async function writeLedger(c: PoolClient, e: {
  prefix: Parameters<typeof publicId>[0]; shopId: number; customerId: number; type: string; points: number; valuePaise: number;
  balanceAfter: number; billId?: number | null; redemptionId?: number | null; reversesId?: number | null; returnId?: number | null;
  reason?: string | null; remarks?: string | null; createdBy: number | null;
}) {
  // Retry on the (astronomically unlikely) public id collision.
  for (let i = 0; i < 3; i++) {
    const pid = publicId(e.prefix);
    await c.query('SAVEPOINT le');
    try {
      const r = await c.query(
        `INSERT INTO ledger_entries (public_id, shop_id, customer_id, type, points, value_paise, balance_after, bill_id, redemption_id, reverses_id, reason, remarks, created_by, return_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id, public_id, created_at`,
        [pid, e.shopId, e.customerId, e.type, e.points, e.valuePaise, e.balanceAfter, e.billId ?? null, e.redemptionId ?? null,
         e.reversesId ?? null, e.reason ?? null, e.remarks ?? null, e.createdBy, e.returnId ?? null],
      );
      await c.query('RELEASE SAVEPOINT le');
      return r.rows[0] as { id: number; public_id: string; created_at: Date };
    } catch (err: any) {
      await c.query('ROLLBACK TO SAVEPOINT le');
      if (err.constraint === 'ledger_entries_public_id_key') continue;
      throw err;
    }
  }
  throw new Error('could not allocate public id');
}

export async function bumpStats(c: PoolClient, shopId: number, d: Partial<Record<'bills' | 'purchase_paise' | 'points_issued' | 'points_redeemed' | 'value_redeemed_paise' | 'points_expired' | 'new_customers', number>>) {
  const cols = Object.keys(d);
  if (!cols.length) return;
  const vals = cols.map((k) => (d as any)[k]);
  await c.query(
    `INSERT INTO shop_daily_stats (shop_id, day, ${cols.join(', ')}) VALUES ($1, ${IST_TODAY}, ${cols.map((_, i) => `$${i + 2}`).join(', ')})
     ON CONFLICT (shop_id, day) DO UPDATE SET ${cols.map((k) => `${k} = shop_daily_stats.${k} + EXCLUDED.${k}`).join(', ')}`,
    [shopId, ...vals],
  );
}

/**
 * SQL pieces: what a wallet's points are really worth, from each batch's own point value (the value on the day they were earned).
 * `w` is the wallet alias. Matches what consumeLots pays out.
 */
export const worthPaiseSql = (w = 'w') =>
  `(SELECT COALESCE(sum(l.points_remaining::bigint * l.point_value_paise), 0)::bigint FROM point_lots l
     WHERE l.customer_id = ${w}.customer_id AND l.shop_id = ${w}.shop_id AND l.points_remaining > 0 AND (l.expires_at IS NULL OR l.expires_at > now()))`;
export const mixedRatesSql = (w = 'w') =>
  `(SELECT count(DISTINCT l.point_value_paise) > 1 FROM point_lots l
     WHERE l.customer_id = ${w}.customer_id AND l.shop_id = ${w}.shop_id AND l.points_remaining > 0 AND (l.expires_at IS NULL OR l.expires_at > now()))`;

/**
 * Points still inside their lock period (new points can't be redeemed for N hours). Part of the balance, not redeemable yet.
 * `w` is the wallet alias.
 */
export const lockedPointsSql = (w = 'w') =>
  `(SELECT COALESCE(sum(l.points_remaining), 0)::bigint FROM point_lots l
     WHERE l.customer_id = ${w}.customer_id AND l.shop_id = ${w}.shop_id AND l.points_remaining > 0 AND l.unlocks_at > now()
       AND (l.expires_at IS NULL OR l.expires_at > now()))`;
export const nextUnlockSql = (w = 'w') =>
  `(SELECT min(l.unlocks_at) FROM point_lots l
     WHERE l.customer_id = ${w}.customer_id AND l.shop_id = ${w}.shop_id AND l.points_remaining > 0 AND l.unlocks_at > now())`;

/** Locked points + when the next batch unlocks, for one wallet. */
export async function lockedPoints(q: Pick<PoolClient, 'query'>, customerId: number, shopId: number) {
  const r = (await q.query(
    `SELECT COALESCE(sum(points_remaining), 0)::bigint AS locked, min(unlocks_at) AS next FROM point_lots
      WHERE customer_id = $1 AND shop_id = $2 AND points_remaining > 0 AND unlocks_at > now() AND (expires_at IS NULL OR expires_at > now())`,
    [customerId, shopId],
  )).rows[0];
  return { locked: Number(r.locked), nextUnlockAt: r.next as Date | null };
}

/** What redeeming `points` would pay right now, using the same batch order as consumeLots (no changes made). Locked points are skipped. */
export async function quoteLots(q: Pick<PoolClient, 'query'>, customerId: number, shopId: number, points: number) {
  const lots = (await q.query<{ points_remaining: number; point_value_paise: number }>(
    `SELECT points_remaining, point_value_paise FROM point_lots
      WHERE customer_id = $1 AND shop_id = $2 AND points_remaining > 0 AND (expires_at IS NULL OR expires_at > now()) AND unlocks_at <= now()
      ORDER BY expires_at NULLS LAST, id`, [customerId, shopId],
  )).rows;
  let left = points, valuePaise = 0;
  const rates = new Set<number>();
  for (const l of lots) {
    if (!left) break;
    const t = Math.min(left, l.points_remaining);
    valuePaise += t * l.point_value_paise;
    rates.add(l.point_value_paise);
    left -= t;
  }
  return { valuePaise, short: left, mixedRates: rates.size > 1 };
}

/**
 * Take `points` from the customer's open lots at this shop, oldest expiry first.
 * Redemptions only use unlocked points; admin deductions and returns may also take locked ones (`includeLocked`).
 */
export async function consumeLots(c: PoolClient, customerId: number, shopId: number, points: number, opts: { includeLocked?: boolean } = {}) {
  const lots = (await c.query<{ id: number; points_remaining: number; point_value_paise: number }>(
    `SELECT id, points_remaining, point_value_paise FROM point_lots
      WHERE customer_id = $1 AND shop_id = $2 AND points_remaining > 0 AND (expires_at IS NULL OR expires_at > now())
        ${opts.includeLocked ? '' : 'AND unlocks_at <= now()'}
      ORDER BY expires_at NULLS LAST, id FOR UPDATE`, [customerId, shopId],
  )).rows;
  let left = points, valuePaise = 0;
  const taken: { lotId: number; points: number }[] = [];
  for (const l of lots) {
    if (!left) break;
    const t = Math.min(left, l.points_remaining);
    taken.push({ lotId: l.id, points: t });
    valuePaise += t * l.point_value_paise;
    left -= t;
  }
  if (left > 0) throw E.bad('NOT_ENOUGH_POINTS', 'Not enough points', { short: left });
  for (const t of taken) await c.query('UPDATE point_lots SET points_remaining = points_remaining - $2 WHERE id = $1', [t.lotId, t.points]);
  return { taken, valuePaise };
}

/**
 * Take up to `points` from the customer at this shop for a return or a goal take-back: first from `preferLotId`
 * (the lot the bill / bonus created), then from any other open lot (locked ones too), oldest expiry first.
 * Never fails for lack of points: what can't be taken comes back as `short` (the caller records it as points owed).
 * Wallet must already be locked. Does not touch the wallet row.
 */
export async function takePoints(c: PoolClient, customerId: number, shopId: number, points: number, preferLotId?: number | null) {
  const lots = (await c.query<{ id: number; points_remaining: number; point_value_paise: number }>(
    `SELECT id, points_remaining, point_value_paise FROM point_lots
      WHERE customer_id = $1 AND shop_id = $2 AND points_remaining > 0 AND (expires_at IS NULL OR expires_at > now())
      ORDER BY (id = $3) DESC, expires_at NULLS LAST, id FOR UPDATE`, [customerId, shopId, preferLotId ?? 0],
  )).rows;
  let left = points, valuePaise = 0;
  const taken: { lotId: number; points: number }[] = [];
  for (const l of lots) {
    if (!left) break;
    const t = Math.min(left, l.points_remaining);
    taken.push({ lotId: l.id, points: t });
    valuePaise += t * l.point_value_paise;
    left -= t;
  }
  for (const t of taken) await c.query('UPDATE point_lots SET points_remaining = points_remaining - $2 WHERE id = $1', [t.lotId, t.points]);
  return { taken, takenPoints: points - left, valuePaise, short: left };
}
