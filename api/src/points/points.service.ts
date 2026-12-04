import { ProductsService } from '../products/products.service';
import { Injectable } from '@nestjs/common';
import { basePoints, rateBpsFor } from './rate';
import { PoolClient } from 'pg';
import { Db } from '../db/db.service';
import { E } from '../common/errors';
import { normalizeMobile, toPaise } from '../common/util';
import { idempotent } from '../common/idempotency';
import { readQr } from '../customer/qr';
import { SMS, SmsService } from '../sms/sms.service';
import { ShopCtx } from '../common/auth';
import { ShopService } from '../shop/shop.service';
import { bumpStats, consumeLots, IST_DAY_START, lockedPointsSql, lockWallet, mixedRatesSql, nextUnlockSql, takePoints, worthPaiseSql, writeLedger } from './ledger';
import { timingsFor } from '../returns/settings';
import { MilestoneService } from '../customer/milestone.service';
import { requireFeature } from '../billing/entitlements';
import { NotificationsService } from '../notifications/notifications.service';
import { LEVEL_NAMES, PerksService } from '../perks/perks.service';

export interface EarnBillInput { customerId: number; amountRupees: number; invoiceNo?: string; photoUrl?: string; photoUrls?: string[]; items?: { productId: number; qty: number }[] }
export interface EarnManualInput { customerId: number; points: number; reason: string; remarks?: string; invoiceNo?: string }

@Injectable()
export class PointsService {
  constructor(private db: Db, private sms: SmsService, private shops: ShopService, private milestones: MilestoneService, private products: ProductsService, private notifications: NotificationsService, private perks: PerksService) {}

  // ------------------------------------------------------------------ find customer
  async resolveCustomer(shopId: number, by: { qr?: string; mobile?: string }) {
    let customerId: number | null = null;
    if (by.qr) customerId = readQr(by.qr);
    else if (by.mobile) {
      const r = await this.db.one('SELECT c.user_id FROM users u JOIN customers c ON c.user_id = u.id WHERE u.mobile = $1', [normalizeMobile(by.mobile)]);
      if (!r) return { found: false as const };
      customerId = r.user_id;
    } else throw E.bad('NEED_QR_OR_MOBILE', 'Scan the QR or enter a mobile number');

    const r = await this.db.one(
      `SELECT u.id, u.name, u.mobile, c.profession, c.upi_id, c.upi_verified_name, c.lifetime_points, c.lifetime_value_paise,
              w.balance_points, w.held_points, w.earned_points, w.redeemed_points, w.visits, w.blocked, u.deactivated_at,
              w.return_held_points, w.owed_points, ${lockedPointsSql('w')} AS locked_points, ${nextUnlockSql('w')} AS next_unlock,
              ${worthPaiseSql('w')} AS worth_paise, ${mixedRatesSql('w')} AS mixed_rates
         FROM customers c JOIN users u ON u.id = c.user_id
         LEFT JOIN wallets w ON w.customer_id = c.user_id AND w.shop_id = $2
        WHERE c.user_id = $1`, [customerId, shopId],
    );
    if (!r) throw E.notFound('Customer');
    if (r.deactivated_at) throw E.forbidden('CUSTOMER_INACTIVE', 'This customer account is switched off');
    const ms = await this.milestones.current(r);
    return {
      found: true as const,
      customer: {
        id: r.id, name: r.name, mobile: r.mobile, profession: r.profession, upiId: r.upi_id, upiVerifiedName: r.upi_verified_name,
        level: ms?.name ?? null,
        atThisShop: { worthRupees: Number(r.worth_paise ?? 0) / 100, mixedRates: !!r.mixed_rates, balance: r.balance_points ?? 0, held: r.held_points ?? 0,
          locked: Number(r.locked_points ?? 0), available: Math.max(0, Number(r.balance_points ?? 0) - Number(r.locked_points ?? 0)), nextUnlockAt: r.next_unlock ?? null,
          returnHeld: Number(r.return_held_points ?? 0), owed: Number(r.owed_points ?? 0), earned: r.earned_points ?? 0, redeemed: r.redeemed_points ?? 0, visits: r.visits ?? 0, firstVisit: r.balance_points == null, blocked: !!r.blocked },
      },
    };
  }

  /** Counter "New customer? Add by mobile" — under 15 seconds, no app needed yet. */
  async quickAddCustomer(shopId: number, staffId: number, p: { mobile: string; name: string; profession?: string; upiId?: string; city?: string }) {
    const mobile = normalizeMobile(p.mobile);
    return this.db.tx(async (c) => {
      const u = (await c.query(
        `INSERT INTO users (mobile, name) VALUES ($1,$2) ON CONFLICT (mobile) DO UPDATE SET name = COALESCE(users.name, EXCLUDED.name) RETURNING id`,
        [mobile, p.name],
      )).rows[0];
      const created = await c.query(
        `INSERT INTO customers (user_id, profession, upi_id, city) VALUES ($1, COALESCE($2,'other'), $3, $4)
         ON CONFLICT (user_id) DO NOTHING RETURNING 1`,
        [u.id, p.profession ?? null, p.upiId ?? null, p.city ?? null],
      );
      await this.shops.audit(c, staffId, shopId, 'customer.quick_add', 'user', u.id, { existing: !created.rowCount });
      return { customerId: u.id, existing: !created.rowCount };
    });
  }

  // ------------------------------------------------------------------ earn: bill
  async earnBill(shop: ShopCtx, staffId: number, input: EarnBillInput, idemKey?: string) {
    const amountPaise = toPaise(input.amountRupees);
    if (amountPaise <= 0) throw E.bad('BAD_AMOUNT', 'Enter the bill amount');
    const invoiceNo = input.invoiceNo?.trim() || null;

    const result = await this.db.tx((c) => idempotent(c, staffId, idemKey, { k: 'earnBill', shop: shop.id, ...input }, async () => {
      if (input.photoUrls?.length || input.photoUrl) await requireFeature(c, shop.id, 'bill_photos');
      const cfg = await this.shops.getConfig(shop.id, c);
      if (!cfg.enabled) throw E.bad('LOYALTY_OFF', 'Loyalty points are switched off for your shop');
      if (amountPaise < Number(cfg.min_bill_paise)) {
        throw E.bad('BELOW_MIN_BILL', `Minimum bill for points is ₹${Number(cfg.min_bill_paise) / 100}`);
      }
      const cust = (await c.query('SELECT c.profession, c.professions, u.mobile, c.sms_on_earn, u.deactivated_at FROM customers c JOIN users u ON u.id = c.user_id WHERE c.user_id = $1', [input.customerId])).rows[0];
      if (cust?.deactivated_at) throw E.forbidden('CUSTOMER_INACTIVE', 'This customer account is switched off');
      if (!cust) throw E.notFound('Customer');

      // Live offer for this customer's profession. The exclusion constraint's GiST index answers this.
      const offer = (await c.query(
        `SELECT id, name, multiplier_x100 FROM offers
          WHERE shop_id = $1 AND NOT cancelled AND period @> now() AND (professions IS NULL OR professions && $2::text[])`,
        [shop.id, cust.professions?.length ? cust.professions : [cust.profession]],
      )).rows[0] ?? null;

      // Points = bill × % (the bill's slab sets the %), then offer multiplier, then the shop's per-bill cap.
      let bps = rateBpsFor(cfg, amountPaise);
      // Shop levels: a customer's level (spend at this shop in the last 12 months) can give a higher % than the normal one.
      const feat = await this.perks.features(c, shop.id);
      const levels = feat.levels ? await this.perks.levels(c, shop.id) : [];
      const level = levels.length ? PerksService.levelFor(levels, await this.perks.spend12m(c, shop.id, input.customerId)).current : null;
      if (level && level.reward_bps > bps) bps = level.reward_bps;
      const base = basePoints(amountPaise, bps);
      let points = offer ? Math.floor((base * offer.multiplier_x100) / 100) : base;
      const capped = cfg.max_points_per_bill != null && points > cfg.max_points_per_bill;
      if (capped) points = cfg.max_points_per_bill;
      // Bonus for ticked "earn more" products: fixed, on top, outside the multiplier and the cap.
      const bonus = await this.products.bonusFor(c, shop.id, input.items ?? []);
      if (points + bonus.bonus <= 0) throw E.bad('ZERO_POINTS', 'This bill is too small to earn any points');

      const { w, created } = await lockWallet(c, input.customerId, shop.id, true);
      if (w.blocked) throw E.forbidden('CUSTOMER_BLOCKED', 'This customer is blocked at your shop');
      const { lockHours } = await timingsFor(c, shop.id);

      const bill = (await c.query(
        `INSERT INTO bills (shop_id, customer_id, invoice_no, amount_paise, photo_url, photo_urls, config_id, offer_id, base_points, points, created_by, reward_bps, bonus_points, unlocks_at)
         VALUES ($1,$2,$3,$4,$5,$13,$6,$7,$8,$9,$10,$11,$12, now() + make_interval(hours => $14::int)) RETURNING id, unlocks_at`,
        [shop.id, input.customerId, invoiceNo, amountPaise, (input.photoUrls ?? (input.photoUrl ? [input.photoUrl] : []))[0] ?? null, cfg.id, offer?.id ?? null, base, points, staffId, bps, bonus.bonus, input.photoUrls ?? (input.photoUrl ? [input.photoUrl] : []), lockHours],
      )).rows[0];
      for (const l of bonus.lines) {
        await c.query('INSERT INTO bill_items (bill_id, product_id, qty, bonus_each) VALUES ($1,$2,$3,$4)', [bill.id, l.productId, l.qty, l.each]);
      }
      const total = points + bonus.bonus;

      const out = await this.credit(c, {
        shopId: shop.id, customerId: input.customerId, wallet: w, points: total, pointValuePaise: cfg.point_value_paise, expiryDays: cfg.expiry_days,
        type: 'earn_bill', prefix: 'ER', billId: bill.id, createdBy: staffId, purchasePaise: amountPaise, isNewCustomer: created, lockHours,
      });
      if (offer && points > base) await c.query('UPDATE offers SET extra_points = extra_points + $2 WHERE id = $1', [offer.id, points - base]);

      // With no lock the points count at once: milestones, and loyalty goals reached with this bill (bonus on top, once per goal per period).
      // With a lock, the unlock job does this when the lock ends.
      const st = await this.settle(c, shop.id, input.customerId, staffId);
      const goalBonuses = st.goalBonuses;
      const finalBalance = st.balance ?? out.balanceAfter;
      const milestoneCrossed = st.milestoneCrossed;

      await this.notifyEarn(c, shop.id, cust, total + goalBonuses.reduce((a, b) => a + b.points, 0), finalBalance, created);

      return {
        goalBonuses,
        entryId: out.entry.public_id, points: total, billPoints: points, basePoints: base, capped,
        bonusPoints: bonus.bonus, bonusItems: bonus.lines.map((l) => ({ productId: l.productId, name: l.name, qty: l.qty, bonusEach: l.each, bonus: l.qty * l.each })),
        rate: { rewardPercent: bps / 100, levelName: level ? LEVEL_NAMES[level.rank - 1] : null, slabbed: !!cfg.reward_slabs, multiplier: offer ? offer.multiplier_x100 / 100 : 1, offerName: offer?.name ?? null },
        valueRupees: (total * cfg.point_value_paise) / 100, balance: finalBalance, newCustomerAtShop: created,
        milestoneCrossed, createdAt: out.entry.created_at,
        locked: lockHours > 0 ? { points: total, hours: lockHours, unlocksAt: bill.unlocks_at } : null,
        owedRecovered: out.recovered,
      };
    }));
    await this.tellCustomer(shop.id, staffId, input.customerId, result);
    return result;
  }

  // ------------------------------------------------------------------ earn: manual
  async earnManual(shop: ShopCtx, staffId: number, input: EarnManualInput, idemKey?: string) {
    if (!Number.isInteger(input.points) || input.points <= 0) throw E.bad('BAD_POINTS', 'Enter points to add');
    const result = await this.db.tx((c) => idempotent(c, staffId, idemKey, { k: 'earnManual', shop: shop.id, ...input }, async () => {
      // Per-staff daily limit (owner unlimited). Advisory lock stops two phones racing the limit.
      if (shop.role !== 'owner') {
        await c.query('SELECT pg_advisory_xact_lock($1, $2)', [shop.id, staffId]);
        const { used } = (await c.query(
          `SELECT COALESCE(sum(points),0)::int AS used FROM ledger_entries
            WHERE shop_id = $1 AND created_by = $2 AND type = 'earn_manual' AND created_at >= ${IST_DAY_START}`, [shop.id, staffId],
        )).rows[0];
        if (used + input.points > shop.manualDailyLimit) {
          throw E.forbidden('MANUAL_LIMIT', `Daily manual limit is ${shop.manualDailyLimit} points. ${Math.max(0, shop.manualDailyLimit - used)} left today. Ask the owner.`);
        }
      }
      const cfg = await this.shops.getConfig(shop.id, c);
      const cust = (await c.query('SELECT c.profession, u.mobile, c.sms_on_earn, u.deactivated_at FROM customers c JOIN users u ON u.id = c.user_id WHERE c.user_id = $1', [input.customerId])).rows[0];
      if (!cust) throw E.notFound('Customer');
      if (cust.deactivated_at) throw E.forbidden('CUSTOMER_INACTIVE', 'This customer account is switched off');
      const { w, created } = await lockWallet(c, input.customerId, shop.id, true);
      if (w.blocked) throw E.forbidden('CUSTOMER_BLOCKED', 'This customer is blocked at your shop');
      const { lockHours } = await timingsFor(c, shop.id);
      const out = await this.credit(c, {
        shopId: shop.id, customerId: input.customerId, wallet: w, points: input.points, pointValuePaise: cfg.point_value_paise, expiryDays: cfg.expiry_days,
        type: 'earn_manual', prefix: 'MN', createdBy: staffId, reason: input.reason, remarks: [input.remarks, input.invoiceNo && `Ref ${input.invoiceNo}`].filter(Boolean).join(' · ') || null,
        purchasePaise: 0, isNewCustomer: created, lockHours,
      });
      const st = await this.settle(c, shop.id, input.customerId, staffId);
      await this.notifyEarn(c, shop.id, cust, input.points, out.balanceAfter, created);
      return {
        entryId: out.entry.public_id, points: input.points, balance: out.balanceAfter, milestoneCrossed: st.milestoneCrossed,
        locked: lockHours > 0 ? { points: input.points, hours: lockHours, unlocksAt: new Date(Date.now() + lockHours * 3_600_000) } : null,
        owedRecovered: out.recovered,
      };
    }));
    await this.tellCustomer(shop.id, staffId, input.customerId, result);
    return result;
  }

  /**
   * Shared credit path: lot + ledger + wallet + daily stats. The lot is locked for `lockHours` (0 = usable now).
   * Lifetime totals (milestones) are added by settle() once the lot unlocks, not here.
   * Points the customer owes from an earlier return come out of these new points first.
   */
  private async credit(c: PoolClient, a: {
    shopId: number; customerId: number; wallet: { balance_points: number }; points: number; pointValuePaise: number; expiryDays: number | null;
    type: 'earn_bill' | 'earn_manual' | 'admin_add'; prefix: 'ER' | 'MN' | 'AD'; billId?: number; createdBy: number | null; reason?: string; remarks?: string | null;
    purchasePaise: number; isNewCustomer: boolean; lockHours: number;
  }) {
    const valuePaise = a.points * a.pointValuePaise;
    const balanceAfter = a.wallet.balance_points + a.points;
    const entry = await writeLedger(c, {
      prefix: a.prefix, shopId: a.shopId, customerId: a.customerId, type: a.type, points: a.points, valuePaise, balanceAfter,
      billId: a.billId, reason: a.reason, remarks: a.remarks, createdBy: a.createdBy,
    });
    const lot = (await c.query(
      `INSERT INTO point_lots (customer_id, shop_id, points_original, points_remaining, point_value_paise, expires_at, source_entry_id, unlocks_at, counted)
       VALUES ($1,$2,$3,$3,$4, CASE WHEN $5::int IS NULL THEN NULL ELSE now() + make_interval(days => $5::int) END, $6, now() + make_interval(hours => $7::int), FALSE)
       RETURNING id`,
      [a.customerId, a.shopId, a.points, a.pointValuePaise, a.expiryDays, entry.id, a.lockHours],
    )).rows[0];
    await c.query(
      `UPDATE wallets SET balance_points = balance_points + $3, earned_points = earned_points + $3,
              purchase_paise = purchase_paise + $4, visits = visits + CASE WHEN $4 > 0 THEN 1 ELSE 0 END, last_visit_at = now()
        WHERE customer_id = $1 AND shop_id = $2`,
      [a.customerId, a.shopId, a.points, a.purchasePaise],
    );
    await bumpStats(c, a.shopId, {
      bills: a.type === 'earn_bill' ? 1 : 0, purchase_paise: a.purchasePaise, points_issued: a.points, new_customers: a.isNewCustomer ? 1 : 0,
    });
    const rec = await this.recoverOwed(c, a.shopId, a.customerId, lot.id, a.points, a.pointValuePaise, balanceAfter, a.createdBy);
    return { entry, lotId: Number(lot.id), balanceAfter: rec.balanceAfter, recovered: rec.points };
  }

  /** Points owed (a return took back more than the customer still had) are cut from the next points earned at that shop. Wallet must be locked. */
  private async recoverOwed(c: PoolClient, shopId: number, customerId: number, lotId: number, lotPoints: number, pointValuePaise: number, balance: number, createdBy: number | null) {
    const owed = Number((await c.query('SELECT owed_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [customerId, shopId])).rows[0]?.owed_points ?? 0);
    const x = Math.min(owed, lotPoints);
    if (x <= 0) return { balanceAfter: balance, points: 0 };
    const balanceAfter = balance - x;
    await c.query('UPDATE point_lots SET points_remaining = points_remaining - $2 WHERE id = $1', [lotId, x]);
    await c.query('UPDATE wallets SET balance_points = balance_points - $3, owed_points = owed_points - $3 WHERE customer_id = $1 AND shop_id = $2', [customerId, shopId, x]);
    await writeLedger(c, {
      prefix: 'OW', shopId, customerId, type: 'owed_recovery', points: -x, valuePaise: -x * pointValuePaise, balanceAfter,
      reason: 'Points owed from a return', createdBy,
    });
    return { balanceAfter, points: x };
  }

  /**
   * Count points whose lock has ended: add them to lifetime totals (milestones), then check loyalty goals for bills that just
   * unlocked and pay their bonus (usable at once). Wallet must be locked by the caller. Safe to call any time; does nothing if nothing is due.
   */
  async settle(c: PoolClient, shopId: number, customerId: number, actorId: number | null) {
    let milestoneCrossed: Awaited<ReturnType<MilestoneService['crossed']>> = null;
    const goalBonuses: { goalId: number; label: string; points: number; entryId: string }[] = [];
    let balance: number | null = null;
    for (let round = 0; round < 3; round++) {
      const lots = (await c.query(
        `SELECT l.id, l.points_original, l.points_returned, l.point_value_paise, le.type
           FROM point_lots l JOIN ledger_entries le ON le.id = l.source_entry_id
          WHERE l.customer_id = $1 AND l.shop_id = $2 AND NOT l.counted AND l.unlocks_at <= now()`, [customerId, shopId],
      )).rows;
      if (!lots.length) break;
      const pts = lots.reduce((t, l) => t + Math.max(0, l.points_original - l.points_returned), 0);
      const val = lots.reduce((t, l) => t + Math.max(0, l.points_original - l.points_returned) * l.point_value_paise, 0);
      const before = (await c.query(
        `UPDATE customers SET lifetime_points = lifetime_points + $2, lifetime_value_paise = lifetime_value_paise + $3
          WHERE user_id = $1 RETURNING lifetime_points - $2 AS bp, lifetime_value_paise - $3 AS bv, lifetime_points AS ap, lifetime_value_paise AS av`,
        [customerId, pts, val],
      )).rows[0];
      await c.query('UPDATE point_lots SET counted = TRUE WHERE id = ANY($1)', [lots.map((l) => l.id)]);
      milestoneCrossed = (await this.milestones.crossed(
        { lifetime_points: before.bp, lifetime_value_paise: before.bv }, { lifetime_points: before.ap, lifetime_value_paise: before.av }, c,
      )) ?? milestoneCrossed;

      if (!lots.some((l) => l.type === 'earn_bill')) continue;
      if (!(await this.perks.features(c, shopId)).goals) continue;
      const due = await this.perks.dueGoals(c, shopId, customerId);
      if (!due.length) continue;
      const cfg = await this.shops.getConfig(shopId, c);
      let bal = Number((await c.query('SELECT balance_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [customerId, shopId])).rows[0].balance_points);
      for (const d of due) {
        const g = await this.credit(c, {
          shopId, customerId, wallet: { balance_points: bal }, points: d.points, pointValuePaise: cfg.point_value_paise,
          expiryDays: cfg.expiry_days, type: 'earn_manual', prefix: 'MN', createdBy: actorId, reason: `Goal reached: ${d.label}`, remarks: null,
          purchasePaise: 0, isNewCustomer: false, lockHours: 0,
        });
        await c.query('UPDATE goal_awards SET entry_id = $2 WHERE id = $1', [d.awardId, g.entry.id]);
        bal = g.balanceAfter;
        balance = bal;
        goalBonuses.push({ goalId: d.goalId, label: d.label, points: d.points, entryId: g.entry.public_id });
      }
    }
    return { milestoneCrossed, goalBonuses, balance };
  }

  /** Background job: count every lot whose lock has ended, one wallet per transaction. Tells the customer about goal bonuses and new levels. */
  async unlockDue(batch = 500) {
    let wallets = 0;
    const due = await this.db.many<{ customer_id: number; shop_id: number }>(
      `SELECT DISTINCT customer_id, shop_id FROM point_lots WHERE NOT counted AND unlocks_at <= now() LIMIT $1`, [batch],
    );
    for (const d of due) {
      const st = await this.db.tx(async (c) => {
        await lockWallet(c, d.customer_id, d.shop_id, false);
        return this.settle(c, d.shop_id, d.customer_id, null);
      });
      wallets++;
      if (st.goalBonuses.length || st.milestoneCrossed) {
        const owner = await this.db.one('SELECT owner_user_id FROM shops WHERE id = $1', [d.shop_id]);
        const w = await this.db.one('SELECT balance_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [d.customer_id, d.shop_id]);
        const row = await this.db.one(`SELECT s.name AS shop, COALESCE(NULLIF(split_part(u.name, ' ', 1), ''), 'ji') AS first FROM shops s, users u WHERE s.id = $1 AND u.id = $2`, [d.shop_id, d.customer_id]);
        for (const b of st.goalBonuses) {
          await this.notifications.notifyCustomer(d.shop_id, owner.owner_user_id, d.customer_id, `Goal reached! +${b.points} bonus points`.slice(0, 60),
            `Namaste ${row.first}, you reached the goal "${b.label}" at ${row.shop} and got ${b.points} bonus points. Your balance there is now ${w.balance_points} points.`);
        }
        if (st.milestoneCrossed) {
          await this.notifications.notifyCustomer(d.shop_id, owner.owner_user_id, d.customer_id, `You are now ${st.milestoneCrossed.name}!`.slice(0, 60),
            `Namaste ${row.first}, congratulations! You reached the ${st.milestoneCrossed.name} level on Mere Points.`);
        }
      }
    }
    return wallets;
  }

  /** After the points are saved: inbox + push "You earned N points at <shop>". Skipped when this is a retry of an earlier request. */
  private async tellCustomer(shopId: number, staffId: number, customerId: number, r: { points: number; balance: number; replayed?: boolean; goalBonuses?: { label: string; points: number }[]; locked?: { hours: number } | null }) {
    if (r.replayed) return;
    const bonusTotal = (r.goalBonuses ?? []).reduce((a, b) => a + b.points, 0);
    const row = (await this.db.pool.query(
      `SELECT s.name AS shop, COALESCE(NULLIF(split_part(u.name, ' ', 1), ''), 'ji') AS first FROM shops s, users u WHERE s.id = $1 AND u.id = $2`, [shopId, customerId])).rows[0];
    if (!row) return;
    const shop = String(row.shop).length > 32 ? String(row.shop).slice(0, 31) + '…' : row.shop;
    const lockNote = r.locked?.hours ? ` You can use these points after ${r.locked.hours} hours.` : '';
    await this.notifications.notifyCustomer(shopId, staffId, customerId, `+${r.points} points at ${shop}`,
      `Namaste ${row.first}, you earned ${r.points} points at ${row.shop}. Your balance there is now ${r.balance - bonusTotal} points.${lockNote}`);
    for (const b of r.goalBonuses ?? []) {
      await this.notifications.notifyCustomer(shopId, staffId, customerId, `Goal reached! +${b.points} bonus points`.slice(0, 60),
        `Namaste ${row.first}, you reached the goal "${b.label}" at ${row.shop} and got ${b.points} bonus points. Your balance there is now ${r.balance} points.`);
    }
  }

  private async notifyEarn(c: PoolClient, shopId: number, cust: { mobile: string; sms_on_earn: boolean }, points: number, balance: number, firstVisit: boolean) {
    const shop = (await c.query('SELECT name FROM shops WHERE id = $1', [shopId])).rows[0];
    const name = shop.name.length > 28 ? shop.name.slice(0, 27) + '…' : shop.name;
    if (firstVisit) await this.sms.enqueue(c, cust.mobile, 'invite', SMS.invite(name, points), null);
    else if (cust.sms_on_earn) await this.sms.enqueue(c, cust.mobile, 'earned', SMS.earned(name, points, balance), null);
  }

  // ------------------------------------------------------------------ Super Admin: add or take points by hand
  /**
   * `points` > 0 adds, < 0 takes away (oldest points first, never points on hold for a payout).
   * Works on a points card the customer already has at that shop. Recorded in the ledger as an admin entry.
   */
  async adminAdjust(adminId: number, adminName: string, customerId: number, shopId: number, points: number, reason: string) {
    if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 100_000) throw E.bad('BAD_POINTS', 'Enter points between 1 and 100,000');
    return this.db.tx(async (c) => {
      const cust = (await c.query('SELECT 1 FROM customers c JOIN users u ON u.id = c.user_id WHERE c.user_id = $1 AND u.deleted_at IS NULL', [customerId])).rows[0];
      if (!cust) throw E.notFound('Customer');
      const { w } = await lockWallet(c, customerId, shopId, false);
      const cfg = await this.shops.getConfig(shopId, c);
      const remarks = `By Mere Points admin ${adminName}`;
      let balanceAfter: number;
      let entryId: string;
      if (points > 0) {
        const out = await this.credit(c, {
          shopId, customerId, wallet: w, points, pointValuePaise: cfg.point_value_paise, expiryDays: cfg.expiry_days,
          type: 'admin_add', prefix: 'AD', createdBy: null, reason, remarks, purchasePaise: 0, isNewCustomer: false, lockHours: 0,
        });
        await this.settle(c, shopId, customerId, null);
        balanceAfter = out.balanceAfter;
        entryId = out.entry.public_id;
      } else {
        const take = -points;
        if (take > w.balance_points) throw E.bad('NOT_ENOUGH_POINTS', `Only ${w.balance_points} points can be taken here${w.held_points ? ` (${w.held_points} are on hold for a payout)` : ''}`);
        const { valuePaise } = await consumeLots(c, customerId, shopId, take, { includeLocked: true });
        balanceAfter = w.balance_points - take;
        await c.query('UPDATE wallets SET balance_points = $3 WHERE customer_id = $1 AND shop_id = $2', [customerId, shopId, balanceAfter]);
        const e = await writeLedger(c, { prefix: 'AD', shopId, customerId, type: 'admin_deduct', points: -take, valuePaise: -valuePaise, balanceAfter, reason, remarks, createdBy: null });
        entryId = e.public_id;
      }
      await this.shops.audit(c, { admin: adminId }, shopId, points > 0 ? 'points.admin_add' : 'points.admin_deduct', 'customer', customerId, { points, reason });
      return { entryId, points, balance: balanceAfter };
    });
  }

  // ------------------------------------------------------------------ reverse
  async reverse(shop: ShopCtx, userId: number, entryPublicId: string, reason: string) {
    return this.db.tx(async (c) => {
      const e = (await c.query(
        `SELECT le.*, EXTRACT(EPOCH FROM (now() - le.created_at)) / 60 AS age_min,
                (SELECT value FROM platform_settings WHERE key = 'reverse_window_minutes')::text::int AS window_min
           FROM ledger_entries le WHERE le.public_id = $1 AND le.shop_id = $2`, [entryPublicId, shop.id],
      )).rows[0];
      if (!e) throw E.notFound('Entry');
      if (!['earn_bill', 'earn_manual'].includes(e.type)) throw E.bad('NOT_REVERSIBLE', 'Only added points can be reversed');
      const isOwner = shop.role === 'owner';
      if (!isOwner) {
        if (e.created_by !== userId) throw E.forbidden('NOT_YOUR_ENTRY', 'You can only reverse entries you made');
        if (e.age_min > e.window_min) throw E.forbidden('REVERSE_WINDOW_OVER', `Only the owner can reverse after ${e.window_min} minutes`);
      }
      const rv = await this.reverseEntry(c, e, userId, reason, { shopId: shop.id });
      const goals = e.type === 'earn_bill' ? await this.recheckGoals(c, e.shop_id, e.customer_id, e.created_at, { actorId: userId, reason: `${reason} (goal bonus of the cancelled bill)` }) : [];
      const balance = (await c.query('SELECT balance_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [e.customer_id, e.shop_id])).rows[0].balance_points;
      return { reversalId: rv.reversalId, bonusReversalIds: goals, points: -e.points, balance: Number(balance) };
    });
  }

  /**
   * Super Admin cancels points that were given (bill, manual, goal bonus or an admin add).
   * Reversing a bill also takes back the goal bonuses it made possible, and frees those goals to be earned again.
   * Refused if any of the entry's own points were already spent or expired.
   */
  async adminReverse(adminId: number, entryPublicId: string, reason: string) {
    return this.db.tx(async (c) => {
      const e = (await c.query('SELECT * FROM ledger_entries WHERE public_id = $1', [entryPublicId])).rows[0];
      if (!e) throw E.notFound('Entry');
      if (!['earn_bill', 'earn_manual', 'admin_add'].includes(e.type)) throw E.bad('NOT_REVERSIBLE', 'Only points that were given can be reversed');
      const opts = { adminId };
      const rv = await this.reverseEntry(c, e, null, reason, opts);
      let total = e.points as number;
      let bonusIds: string[] = [];
      if (e.type === 'earn_bill') {
        const before = Number((await c.query('SELECT earned_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [e.customer_id, e.shop_id])).rows[0].earned_points);
        bonusIds = await this.recheckGoals(c, e.shop_id, e.customer_id, e.created_at, { adminId, reason: `${reason} (goal bonus of the cancelled bill)` });
        const after = Number((await c.query('SELECT earned_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [e.customer_id, e.shop_id])).rows[0].earned_points);
        total += before - after;
      }
      const balance = (await c.query('SELECT balance_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [e.customer_id, e.shop_id])).rows[0].balance_points;
      return { reversalId: rv.reversalId, bonusReversalIds: bonusIds, points: -total, balance };
    });
  }

  /** Reverse one earn entry (bill points, manual or goal bonus): takes the points back and fixes wallet, lifetime and daily stats. Caller has checked who may do it. */
  private async reverseEntry(c: PoolClient, e: any, actorId: number | null, reason: string, opts: { shopId?: number; adminId?: number }) {
      const { w } = await lockWallet(c, e.customer_id, e.shop_id, false);
      const done = (await c.query('SELECT 1 FROM ledger_entries WHERE reverses_id = $1', [e.id])).rowCount;
      if (done) throw E.conflict('ALREADY_REVERSED', 'This entry is already reversed');
      if (e.bill_id) {
        const b = (await c.query(
          `SELECT returned_paise, EXISTS (SELECT 1 FROM bill_returns r WHERE r.bill_id = bills.id AND r.status IN ('pending','disputed','escalated')) AS open_return
             FROM bills WHERE id = $1`, [e.bill_id])).rows[0];
        if (b?.open_return) throw E.conflict('RETURN_OPEN', 'This bill has an open return. Withdraw it or let it finish first.');
        if (Number(b?.returned_paise) > 0) throw E.conflict('HAS_RETURN', 'Part of this bill was already returned. Use Return for the rest of the bill.');
      }
      const lot = (await c.query('SELECT * FROM point_lots WHERE source_entry_id = $1 FOR UPDATE', [e.id])).rows[0];
      if (!lot || lot.points_remaining !== lot.points_original) {
        throw E.conflict('POINTS_ALREADY_USED', 'Some of these points were already redeemed or expired, so this entry cannot be reversed. Use Return instead.');
      }
      const balanceAfter = w.balance_points - e.points;
      const rv = await writeLedger(c, {
        prefix: 'RV', shopId: e.shop_id, customerId: e.customer_id, type: 'reversal', points: -e.points, valuePaise: -e.value_paise,
        balanceAfter, reversesId: e.id, reason, createdBy: actorId,
      });
      // A lot still inside its lock was never added to lifetime totals: mark it counted so the unlock job skips it.
      await c.query('UPDATE point_lots SET points_remaining = 0, counted = TRUE WHERE id = $1', [lot.id]);
      let purchase = 0;
      if (e.bill_id) {
        const b = (await c.query('UPDATE bills SET reversed_at = now() WHERE id = $1 RETURNING amount_paise, offer_id, base_points, points', [e.bill_id])).rows[0];
        purchase = Number(b.amount_paise);
        if (b.offer_id && b.points > b.base_points) await c.query('UPDATE offers SET extra_points = extra_points - $2 WHERE id = $1', [b.offer_id, b.points - b.base_points]);
      }
      await c.query(
        `UPDATE wallets SET balance_points = balance_points - $3, earned_points = earned_points - $3, purchase_paise = purchase_paise - $4,
                visits = visits - CASE WHEN $4 > 0 THEN 1 ELSE 0 END
          WHERE customer_id = $1 AND shop_id = $2`, [e.customer_id, e.shop_id, e.points, purchase],
      );
      if (lot.counted) {
        await c.query('UPDATE customers SET lifetime_points = lifetime_points - $2, lifetime_value_paise = lifetime_value_paise - $3 WHERE user_id = $1', [e.customer_id, e.points, e.value_paise]);
      }
      await bumpStats(c, e.shop_id, { bills: e.bill_id ? -1 : 0, purchase_paise: -purchase, points_issued: -e.points });
      await this.shops.audit(c, actorId ?? ({ admin: opts.adminId } as any), e.shop_id, opts.adminId ? 'admin.points.reverse' : 'points.reverse', 'ledger', e.public_id, { reason, points: e.points });
      return { reversalId: rv.public_id, balance: balanceAfter };
  }

  // ------------------------------------------------------------------ goals after a bill shrinks
  /**
   * After a bill is reversed or (partly) returned: for each goal bonus paid in the period that bill belongs to, recount the period.
   * If the goal is no longer reached, take its bonus back (from the bonus itself, then other points, the rest becomes points owed)
   * and free the goal so it can be earned again. Wallet must be locked. Returns the reversal entry ids.
   */
  async recheckGoals(c: PoolClient, shopId: number, customerId: number, billAt: Date, by: { actorId?: number | null; adminId?: number; reason: string }) {
    const awards = (await c.query(
      `SELECT a.id, a.points, a.entry_id, a.created_at, g.kind, g.target,
              (SELECT count(*)::int FROM bills b WHERE b.shop_id = a.shop_id AND b.customer_id = a.customer_id AND b.reversed_at IS NULL
                  AND b.amount_paise > b.returned_paise AND b.unlocks_at <= now() AND b.created_at >= g.starts_at
                  AND (b.created_at AT TIME ZONE 'Asia/Kolkata')::date >= g.starts_on + a.window_no * g.period_days
                  AND (b.created_at AT TIME ZONE 'Asia/Kolkata')::date <  g.starts_on + (a.window_no + 1) * g.period_days) AS visits,
              (SELECT COALESCE(sum(b.amount_paise - b.returned_paise), 0)::bigint FROM bills b WHERE b.shop_id = a.shop_id AND b.customer_id = a.customer_id
                  AND b.reversed_at IS NULL AND b.unlocks_at <= now() AND b.created_at >= g.starts_at
                  AND (b.created_at AT TIME ZONE 'Asia/Kolkata')::date >= g.starts_on + a.window_no * g.period_days
                  AND (b.created_at AT TIME ZONE 'Asia/Kolkata')::date <  g.starts_on + (a.window_no + 1) * g.period_days) AS spend_paise
         FROM goal_awards a JOIN shop_goals g ON g.id = a.goal_id
        WHERE a.shop_id = $1 AND a.customer_id = $2
          AND a.window_no = floor((( $3::timestamptz AT TIME ZONE 'Asia/Kolkata')::date - g.starts_on)::numeric / g.period_days)::int`,
      [shopId, customerId, billAt],
    )).rows;
    const ids: string[] = [];
    for (const a of awards) {
      const done = a.kind === 'visits' ? Number(a.visits) : Number(a.spend_paise);
      if (done >= Number(a.target)) continue;
      const entry = a.entry_id
        ? (await c.query('SELECT * FROM ledger_entries WHERE id = $1', [a.entry_id])).rows[0]
        : (await c.query( // awards from before entry_id existed: the bonus was written in the same transaction
            `SELECT * FROM ledger_entries WHERE shop_id = $1 AND customer_id = $2 AND type = 'earn_manual' AND reason LIKE 'Goal reached:%'
                AND created_at = $3 AND points = $4 ORDER BY id LIMIT 1`, [shopId, customerId, a.created_at, a.points])).rows[0];
      if (entry && !(await c.query('SELECT 1 FROM ledger_entries WHERE reverses_id = $1', [entry.id])).rowCount) {
        ids.push(await this.takeBackEntry(c, entry, by));
      }
      await c.query('DELETE FROM goal_awards WHERE id = $1', [a.id]);
    }
    return ids;
  }

  /** Take back a whole earn entry even if some of it was spent: its own lot first, then other points, the rest becomes points owed. */
  private async takeBackEntry(c: PoolClient, e: any, by: { actorId?: number | null; adminId?: number; reason: string }) {
    const lot = (await c.query('SELECT id, counted, points_original FROM point_lots WHERE source_entry_id = $1', [e.id])).rows[0];
    const t = await takePoints(c, e.customer_id, e.shop_id, e.points, lot?.id);
    const w = (await c.query('SELECT balance_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [e.customer_id, e.shop_id])).rows[0];
    const balanceAfter = Number(w.balance_points) - t.takenPoints;
    const rv = await writeLedger(c, {
      prefix: 'RV', shopId: e.shop_id, customerId: e.customer_id, type: 'reversal', points: -t.takenPoints, valuePaise: -t.valuePaise,
      balanceAfter, reversesId: e.id, reason: by.reason, remarks: t.short ? `${t.short} points owed` : null, createdBy: by.actorId ?? null,
    });
    await c.query(
      `UPDATE wallets SET balance_points = $3, earned_points = earned_points - $4, owed_points = owed_points + $5 WHERE customer_id = $1 AND shop_id = $2`,
      [e.customer_id, e.shop_id, balanceAfter, e.points, t.short],
    );
    if (!lot || lot.counted) {
      await c.query('UPDATE customers SET lifetime_points = lifetime_points - $2, lifetime_value_paise = lifetime_value_paise - $3 WHERE user_id = $1', [e.customer_id, e.points, e.value_paise]);
    } else {
      await c.query('UPDATE point_lots SET points_returned = points_original WHERE id = $1', [lot.id]);
    }
    await bumpStats(c, e.shop_id, { points_issued: -e.points });
    await this.shops.audit(c, by.adminId ? ({ admin: by.adminId } as any) : by.actorId ?? null, e.shop_id, by.adminId ? 'admin.points.reverse' : 'points.goal_takeback', 'ledger', e.public_id, { reason: by.reason, points: e.points, owed: t.short });
    return rv.public_id as string;
  }
}
