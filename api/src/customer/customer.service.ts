import { ProductsService } from '../products/products.service';
import { Injectable } from '@nestjs/common';
import { basePoints, presentSlabs, rateBpsFor } from '../points/rate';
import { Db } from '../db/db.service';
import { E } from '../common/errors';
import { MilestoneService } from './milestone.service';
import { makeQr } from './qr';
import { eraseCustomerAccount } from './erase';
import { PerksService } from '../perks/perks.service';
import { lockedPointsSql, mixedRatesSql, nextUnlockSql, worthPaiseSql } from '../points/ledger';
import { ReturnsService } from '../returns/returns.service';
import { RedeemService } from '../redeem/redeem.service';

const LANGS = ['en', 'hi', 'ta', 'bn', 'kn', 'ml', 'gu', 'pa'] as const;

@Injectable()
export class CustomerService {
  constructor(private db: Db, private milestones: MilestoneService, private redeem: RedeemService, private products: ProductsService, private perks: PerksService, private returns: ReturnsService) {}

  async register(userId: number, p: {
    name: string; profession?: string; professions?: string[]; city?: string; area?: string; state?: string; pincode?: string;
    lat?: number; lng?: number; upiId?: string; language?: string; photoUrl?: string;
  }) {
    // Up to 3 work types; the first is the main one (reports and filters use it).
    const list = [...new Set(p.professions?.length ? p.professions : p.profession ? [p.profession] : [])];
    if (!list.length) throw E.bad('WORK_TYPE_NEEDED', 'Pick what work you do');
    if (list.length > 3) throw E.bad('TOO_MANY_WORK_TYPES', 'Pick up to 3 work types');
    if (p.language && !LANGS.includes(p.language as any)) throw E.bad('BAD_LANGUAGE', 'Language not supported');
    if (p.upiId && !/^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/.test(p.upiId)) throw E.bad('BAD_UPI', 'Enter a valid UPI ID, like name@bank');
    return this.db.tx(async (c) => {
      const known = (await c.query('SELECT count(*)::int AS n FROM professions WHERE code = ANY($1) AND active', [list])).rows[0].n;
      if (known !== list.length) throw E.bad('BAD_WORK_TYPE', 'Pick work types from the list');
      await c.query('UPDATE users SET name = $2 WHERE id = $1', [userId, p.name]);
      // upi_verified_name: filled by a VPA-validation call (payment provider) in production.
      await c.query(
        `INSERT INTO customers (user_id, profession, professions, city, area, state, pincode, lat, lng, upi_id, language, photo_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11,'en'),$12)
         ON CONFLICT (user_id) DO UPDATE SET profession = EXCLUDED.profession, professions = EXCLUDED.professions,
           city = COALESCE(EXCLUDED.city, customers.city), area = COALESCE(EXCLUDED.area, customers.area), state = COALESCE(EXCLUDED.state, customers.state),
           pincode = COALESCE(EXCLUDED.pincode, customers.pincode), lat = COALESCE(EXCLUDED.lat, customers.lat), lng = COALESCE(EXCLUDED.lng, customers.lng),
           upi_id = COALESCE(EXCLUDED.upi_id, customers.upi_id), language = EXCLUDED.language, photo_url = COALESCE(EXCLUDED.photo_url, customers.photo_url)`,
        [userId, list[0], list, p.city ?? null, p.area ?? null, p.state ?? null, p.pincode ?? null, p.lat ?? null, p.lng ?? null, p.upiId ?? null, p.language ?? null, p.photoUrl ?? null],
      );
      return { ok: true };
    });
  }

  async updateSettings(userId: number, p: { upiId?: string; language?: string; smsOnEarn?: boolean; profession?: string; professions?: string[]; city?: string; area?: string }) {
    const list = p.professions?.length ? [...new Set(p.professions)] : p.profession ? [p.profession] : null;
    if (list && list.length > 3) throw E.bad('TOO_MANY_WORK_TYPES', 'Pick up to 3 work types');
    if (p.upiId && !/^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/.test(p.upiId)) throw E.bad('BAD_UPI', 'Enter a valid UPI ID, like name@bank');
    if (p.language && !LANGS.includes(p.language as any)) throw E.bad('BAD_LANGUAGE', 'Language not supported');
    const r = await this.db.pool.query(
      `UPDATE customers SET upi_id = COALESCE($2, upi_id), upi_verified_name = CASE WHEN $2 IS NULL THEN upi_verified_name ELSE NULL END,
              language = COALESCE($3, language), sms_on_earn = COALESCE($4, sms_on_earn),
              profession = COALESCE($5, profession), professions = COALESCE($7::text[], professions), city = COALESCE($6, city), area = COALESCE($8, area)
        WHERE user_id = $1`, [userId, p.upiId ?? null, p.language ?? null, p.smsOnEarn ?? null, list?.[0] ?? null, p.city ?? null, list, p.area ?? null],
    );
    if (!r.rowCount) throw E.notFound('Customer profile');
    return { ok: true };
  }

  private async requireCustomer(userId: number) {
    const c = await this.db.one('SELECT * FROM customers WHERE user_id = $1', [userId]);
    if (!c) throw E.forbidden('NOT_CUSTOMER', 'Complete your customer sign-up first');
    return c;
  }

  qr(userId: number) {
    return this.requireCustomer(userId).then(() => makeQr(userId));
  }

  /**
   * Home: one round trip. Wallets with shop + live offer + expiring points, milestone window,
   * and anything waiting for the customer's "Received".
   */
  async home(userId: number) {
    const cust = await this.requireCustomer(userId);
    const cards = await this.db.many(
      `SELECT w.shop_id, s.name, s.logo_url, w.balance_points, w.held_points, w.earned_points, w.redeemed_points, w.last_visit_at,
              w.return_held_points, w.owed_points, ${lockedPointsSql('w')} AS locked_points, ${nextUnlockSql('w')} AS next_unlock,
              lc.point_value_paise, lc.min_redeem_points, lc.reward_bps,
              ${worthPaiseSql('w')} AS worth_paise, ${mixedRatesSql('w')} AS mixed_rates,
              o.name AS offer_name, o.multiplier_x100, upper(o.period) AS offer_ends,
              exp.points AS expiring_points, exp.first_at AS expiring_at,
              (SELECT min(g.points_cost) FROM products g WHERE g.shop_id = w.shop_id AND g.kind = 'redeem' AND g.active AND g.visible AND g.stock > 0 AND g.points_cost <= w.balance_points) AS cheapest_affordable_gift
         FROM wallets w
         JOIN shops s ON s.id = w.shop_id
         JOIN loyalty_configs lc ON lc.id = s.current_config_id
         LEFT JOIN LATERAL (SELECT name, multiplier_x100, period FROM offers
                             WHERE shop_id = w.shop_id AND NOT cancelled AND period @> now() LIMIT 1) o ON TRUE
         LEFT JOIN LATERAL (SELECT sum(points_remaining)::int AS points, min(expires_at) AS first_at FROM point_lots
                             WHERE customer_id = w.customer_id AND shop_id = w.shop_id AND points_remaining > 0
                               AND expires_at BETWEEN now() AND now() + interval '30 days') exp ON TRUE
        WHERE w.customer_id = $1
        ORDER BY w.balance_points DESC`, [userId],
    );
    const total = cards.reduce((s, c) => s + Number(c.balance_points), 0);
    return {
      totalPoints: total,
      shopsCount: cards.length,
      milestones: await this.milestones.window(cust),
      pending: await this.redeem.pendingForCustomer(userId),
      returns: (await this.returns.listForCustomer(userId)).filter((r) => r.open),
      cards: cards.map((c) => ({
        shopId: c.shop_id, name: c.name, logoUrl: c.logo_url,
        points: Number(c.balance_points), onHold: Number(c.held_points),
        locked: Number(c.locked_points), available: Math.max(0, Number(c.balance_points) - Number(c.locked_points)), nextUnlockAt: c.next_unlock,
        returnHeld: Number(c.return_held_points), owed: Number(c.owed_points),
        pointValueRupees: c.point_value_paise / 100,
        valueRupees: Number(c.worth_paise) / 100, mixedRates: !!c.mixed_rates,
        canRedeem: Number(c.balance_points) - Number(c.locked_points) >= c.min_redeem_points,
        toRedeem: Math.max(0, c.min_redeem_points - (Number(c.balance_points) - Number(c.locked_points))),
        expiring: c.expiring_points ? { points: c.expiring_points, on: c.expiring_at } : null,
        offer: c.offer_name ? { name: c.offer_name, multiplier: c.multiplier_x100 / 100, endsAt: c.offer_ends } : null,
        cheapestAffordableGift: c.cheapest_affordable_gift,
      })),
    };
  }

  async shopCard(userId: number, shopId: number) {
    await this.requireCustomer(userId);
    const w = await this.db.one(
      `SELECT w.*, s.name, s.logo_url, s.address_line, s.city, s.phone AS shop_phone, lc.point_value_paise, lc.reward_bps, lc.reward_slabs, lc.min_redeem_points,
              ${lockedPointsSql('w')} AS locked_points, ${nextUnlockSql('w')} AS next_unlock,
              ${worthPaiseSql('w')} AS worth_paise, ${mixedRatesSql('w')} AS mixed_rates
         FROM wallets w JOIN shops s ON s.id = w.shop_id JOIN loyalty_configs lc ON lc.id = s.current_config_id
        WHERE w.customer_id = $1 AND w.shop_id = $2`, [userId, shopId],
    );
    if (!w) throw E.notFound('Points card at this shop');
    const gifts = await this.db.many(
      `SELECT id, name, photo_url, points_cost, stock > 0 AS in_stock FROM products WHERE shop_id = $1 AND kind = 'redeem' AND active AND visible ORDER BY points_cost`, [shopId],
    );
    const [history, products, returns] = await Promise.all([this.history(userId, { shopId, limit: 20 }), this.products.forShop(shopId, userId), this.returns.listForCustomer(userId)]);
    const available = Math.max(0, Number(w.balance_points) - Number(w.locked_points));
    return {
      shop: { id: shopId, name: w.name, logoUrl: w.logo_url, address: `${w.address_line}, ${w.city}`, rewardPercent: w.reward_bps / 100, rewardSlabs: presentSlabs(w.reward_slabs), pointValueRupees: w.point_value_paise / 100 },
      points: Number(w.balance_points), onHold: Number(w.held_points), earned: Number(w.earned_points), redeemed: Number(w.redeemed_points),
      locked: Number(w.locked_points), available, nextUnlockAt: w.next_unlock, returnHeld: Number(w.return_held_points), owed: Number(w.owed_points),
      returns: returns.filter((r) => r.shop.id === shopId),
      valueRupees: Number(w.worth_paise) / 100, mixedRates: !!w.mixed_rates,
      minRedeem: w.min_redeem_points, canRedeem: available >= w.min_redeem_points,
      gifts: gifts.map((g) => ({ ...g, canTake: g.in_stock && available >= g.points_cost, needMore: Math.max(0, g.points_cost - available) })),
      products: { redeem: products.filter((p) => p.kind === 'redeem'), earn: products.filter((p) => p.kind === 'earn') },
      history: history.items,
      perks: await this.perks.perksForShop(shopId, userId),
    };
  }

  /**
   * Keyset pagination on (created_at, id) — stable and index-only-range on ledger_customer_time /
   * ledger_cust_shop_time, no OFFSET scans. redeem_confirm rows are folded into their hold row.
   */
  /**
   * Cheap poll for the open QR screen: points the customer has just received.
   * Without `after` it only returns the latest entry id (the starting line); with it, anything newer.
   */
  /** "See all": shops in the customer's city offering levels or goals, own shops first. */
  rewards(userId: number, limit = 20, offset = 0) { return this.perks.rewards(userId, { limit: Math.min(limit, 50), offset }); }

  async earned(userId: number, after?: number) {
    if (after === undefined) {
      const r = await this.db.one(`SELECT COALESCE(MAX(id), 0)::bigint AS latest FROM ledger_entries WHERE customer_id = $1`, [userId]);
      return { latestId: Number(r?.latest ?? 0), items: [] };
    }
    const rows = await this.db.many(
      `SELECT le.id, le.points, le.balance_after, le.type, s.id AS shop_id, s.name AS shop_name
         FROM ledger_entries le JOIN shops s ON s.id = le.shop_id
        WHERE le.customer_id = $1 AND le.id > $2 AND le.type IN ('earn_bill','earn_manual') AND le.points > 0
        ORDER BY le.id LIMIT 20`, [userId, after]);
    const latest = (await this.db.one(`SELECT COALESCE(MAX(id), 0)::bigint AS latest FROM ledger_entries WHERE customer_id = $1`, [userId]))?.latest ?? after;
    return {
      latestId: Number(latest),
      items: rows.map((r) => ({ id: Number(r.id), points: r.points, balance: Number(r.balance_after), type: r.type, shopId: r.shop_id, shopName: r.shop_name })),
    };
  }

  async history(userId: number, f: { shopId?: number; kind?: 'earned' | 'redeemed'; before?: string; limit?: number }) {
    const limit = Math.min(f.limit ?? 30, 100);
    const params: unknown[] = [userId];
    let where = `le.customer_id = $1 AND le.type <> 'redeem_confirm'`;
    if (f.shopId) { params.push(f.shopId); where += ` AND le.shop_id = $${params.length}`; }
    if (f.kind === 'earned') where += ` AND le.type IN ('earn_bill','earn_manual')`;
    if (f.kind === 'redeemed') where += ` AND le.type = 'redeem_hold'`;
    if (f.before) {
      const [ts, id] = f.before.split('_');
      params.push(ts, Number(id));
      where += ` AND (le.created_at, le.id) < ($${params.length - 1}::timestamptz, $${params.length})`;
    }
    params.push(limit + 1);
    const rows = await this.db.many(
      `SELECT le.id, le.public_id, le.type, le.points, le.value_paise, le.reason, le.remarks, le.created_at,
              s.id AS shop_id, s.name AS shop_name, b.amount_paise, b.invoice_no, b.base_points,
              r.status AS redemption_status, r.method AS redemption_method, r.public_id AS redemption_id,
              rev.public_id AS reversed_by, lot.unlocks_at,
              rt.public_id AS return_id, rt.status AS return_status, rt.amount_paise AS return_paise, rt.points AS return_points, b.returned_paise
         FROM ledger_entries le
         JOIN shops s ON s.id = le.shop_id
         LEFT JOIN bills b ON b.id = le.bill_id
         LEFT JOIN redemptions r ON r.id = le.redemption_id
         LEFT JOIN ledger_entries rev ON rev.reverses_id = le.id
         LEFT JOIN point_lots lot ON lot.source_entry_id = le.id
         LEFT JOIN LATERAL (SELECT public_id, status, amount_paise, points FROM bill_returns x
                             WHERE x.id = le.return_id OR (le.return_id IS NULL AND le.type = 'earn_bill' AND x.bill_id = le.bill_id)
                             ORDER BY x.id DESC LIMIT 1) rt ON TRUE
        WHERE ${where}
        ORDER BY le.created_at DESC, le.id DESC
        LIMIT $${params.length}`, params,
    );
    const more = rows.length > limit;
    const items = rows.slice(0, limit).map((r) => ({
      id: r.public_id, type: r.type, points: r.points, valueRupees: Number(r.value_paise) / 100, at: r.created_at,
      shop: { id: r.shop_id, name: r.shop_name },
      bill: r.amount_paise ? { amountRupees: Number(r.amount_paise) / 100, invoiceNo: r.invoice_no, offerBonus: r.base_points != null && r.points > r.base_points } : null,
      redemption: r.redemption_id ? { id: r.redemption_id, status: r.redemption_status, method: r.redemption_method } : null,
      reason: r.reason, remarks: r.remarks, reversedBy: r.reversed_by,
      lockedUntil: r.unlocks_at && new Date(r.unlocks_at) > new Date() ? r.unlocks_at : null,
      // "Return" tag: the latest return on this bill (or the return this row belongs to).
      return: r.return_id ? { id: r.return_id, status: r.return_status, returnRupees: Number(r.return_paise) / 100, points: r.return_points, billReturnedRupees: Number(r.returned_paise ?? 0) / 100 } : null,
    }));
    const last = rows[limit - 1];
    return { items, next: more && last ? `${new Date(last.created_at).toISOString()}_${last.id}` : null };
  }

  /**
   * Nearby approved shops. Bounding box first (uses shops_geo_approved), exact haversine after.
   * At ≤1,000 shops this returns in ~1 ms. Switch to PostGIS + GiST at ~50k shops.
   */
  async nearby(userId: number | null, q: { lat: number; lng: number; radiusKm?: number; category?: string; search?: string; limit?: number }) {
    const r = Math.min(q.radiusKm ?? 5, 50);
    const dLat = r / 111.0;
    const dLng = r / (111.0 * Math.max(0.1, Math.cos((q.lat * Math.PI) / 180)));
    const params: unknown[] = [q.lat, q.lng, q.lat - dLat, q.lat + dLat, q.lng - dLng, q.lng + dLng, r, userId ?? 0];
    let extra = '';
    if (q.category) { params.push(q.category); extra += ` AND EXISTS (SELECT 1 FROM shop_categories sc WHERE sc.shop_id = s.id AND sc.category = $${params.length})`; }
    if (q.search) { params.push(q.search.toLowerCase() + '%'); extra += ` AND lower(s.name) LIKE $${params.length}`; }
    params.push(Math.min(q.limit ?? 30, 100));
    const rows = await this.db.many(
      `SELECT * FROM (
         SELECT s.id, s.name, s.logo_url, s.address_line, s.city, s.lat, s.lng, s.opening_hours, s.phone,
                lc.reward_bps, lc.reward_slabs, lc.point_value_paise, lc.min_redeem_points,
                (SELECT array_agg(category) FROM shop_categories WHERE shop_id = s.id) AS categories,
                (SELECT jsonb_build_object('name', name, 'multiplier', multiplier_x100 / 100.0, 'endsAt', upper(period))
                   FROM offers WHERE shop_id = s.id AND NOT cancelled AND period @> now() LIMIT 1) AS offer,
                (SELECT min(points_cost) FROM products WHERE shop_id = s.id AND kind = 'redeem' AND active AND visible AND stock > 0) AS gifts_from,
                w.balance_points AS my_points,
                6371 * 2 * asin(sqrt(power(sin(radians(s.lat - $1) / 2), 2) + cos(radians($1)) * cos(radians(s.lat)) * power(sin(radians(s.lng - $2) / 2), 2))) AS km
           FROM shops s
           JOIN loyalty_configs lc ON lc.id = s.current_config_id
           LEFT JOIN wallets w ON w.shop_id = s.id AND w.customer_id = $8
          WHERE s.status = 'approved' AND s.lat BETWEEN $3 AND $4 AND s.lng BETWEEN $5 AND $6 ${extra}
       ) x WHERE km <= $7 ORDER BY km LIMIT $${params.length}`, params,
    );
    return rows.map((s) => ({
      id: s.id, name: s.name, logoUrl: s.logo_url, address: `${s.address_line}, ${s.city}`, lat: s.lat, lng: s.lng, km: Math.round(s.km * 10) / 10,
      categories: s.categories ?? [], rewardPercent: s.reward_bps / 100, rewardSlabs: presentSlabs(s.reward_slabs), pointValueRupees: s.point_value_paise / 100, minRedeem: s.min_redeem_points,
      offer: s.offer, giftsFrom: s.gifts_from, myPoints: s.my_points == null ? null : Number(s.my_points), phone: s.phone, openingHours: s.opening_hours,
    }));
  }

  async publicShop(shopId: number, userId: number | null) {
    const s = await this.db.one(
      `SELECT s.id, s.name, s.logo_url, s.address_line, s.landmark, s.city, s.state, s.pincode, s.lat, s.lng, s.phone, s.opening_hours,
              lc.reward_bps, lc.reward_slabs, lc.point_value_paise, lc.min_redeem_points, lc.payout_cash, lc.payout_upi,
              (SELECT array_agg(category) FROM shop_categories WHERE shop_id = s.id) AS categories,
              (SELECT jsonb_build_object('name', name, 'multiplier', multiplier_x100 / 100.0, 'endsAt', upper(period))
                 FROM offers WHERE shop_id = s.id AND NOT cancelled AND period @> now() LIMIT 1) AS offer,
              w.balance_points AS my_points
         FROM shops s JOIN loyalty_configs lc ON lc.id = s.current_config_id
         LEFT JOIN wallets w ON w.shop_id = s.id AND w.customer_id = $2
        WHERE s.id = $1 AND s.status = 'approved'`, [shopId, userId ?? 0],
    );
    if (!s) throw E.notFound('Shop');
    const gifts = await this.db.many(`SELECT id, name, photo_url, points_cost FROM products WHERE shop_id = $1 AND kind = 'redeem' AND active AND visible AND stock > 0 ORDER BY points_cost`, [shopId]);
    return {
      ...s, reward_slabs: undefined, rewardPercent: s.reward_bps / 100, rewardSlabs: presentSlabs(s.reward_slabs), pointValueRupees: s.point_value_paise / 100,
      example: (() => {
        const pts = basePoints(1_000_000, rateBpsFor(s, 1_000_000)); // ₹10,000 bill
        return { billRupees: 10000, points: pts, worthRupees: (pts * s.point_value_paise) / 100 };
      })(),
      myPoints: s.my_points == null ? null : Number(s.my_points), gifts,
      products: await this.products.forShop(shopId, userId).then((ps) => ({ redeem: ps.filter((p) => p.kind === 'redeem'), earn: ps.filter((p) => p.kind === 'earn') })),
    };
  }

  /**
   * Delete my account: removes name, mobile, UPI, photo and work type. Bills, points and payouts stay
   * (shops must keep business records) but no longer point to a person. Points still held are given up.
   */
  async deleteAccount(userId: number, confirm: string) {
    if (confirm !== 'DELETE') throw E.bad('CONFIRM', 'Type DELETE to confirm');
    return this.db.tx(async (c) => {
      await eraseCustomerAccount(c, userId, { userId }, 'account.delete');
      return { deleted: true };
    });
  }
}
