import { Injectable, Logger } from '@nestjs/common';
import { PoolClient } from 'pg';
import { Db } from '../db/db.service';
import { E } from '../common/errors';
import { publicId, toPaise } from '../common/util';
import { ShopCtx } from '../common/auth';
import { ShopService } from '../shop/shop.service';
import { PointsService } from '../points/points.service';
import { NotificationsService } from '../notifications/notifications.service';
import { bumpStats, lockWallet, takePoints, writeLedger } from '../points/ledger';
import { basePoints, rateBpsFor } from '../points/rate';
import { timingsFor } from './settings';

/**
 * Bill return / partial return
 *
 *   pending ──(customer Accept | no reply in N hours)──────────────> applied
 *     │  ▲
 *     │  └──(shop edits the amount: timer restarts)
 *     └──(customer Dispute)──> disputed ──(shop withdraws)──> withdrawn      (shop can withdraw from any open state)
 *                                │ ──(customer Accept)──> applied
 *                                └──(customer Escalate / N hours)──> escalated ──(Super Admin confirm)──> applied
 *                                                                              └──(Super Admin reject)──> rejected
 *
 * Points the return takes back are worked out with the same rule the bill earned with (its loyalty settings version, slab, level %,
 * offer multiplier and cap) on the bill amount left after the return. Product bonus points stay unless the whole bill comes back.
 *
 * On create, those points go on hold (out of the balance, like a payout): from the bill's own points first, then any other points.
 * On apply, whatever was not held (already spent) is taken from the customer's points at that time; what still can't be taken
 * becomes points owed, cut from future earnings at that shop. Withdraw / reject puts the held points back exactly.
 */
@Injectable()
export class ReturnsService {
  private readonly log = new Logger('returns');
  constructor(private db: Db, private shops: ShopService, private points: PointsService, private notifications: NotificationsService) {}

  // ---------------------------------------------------------------- the rule
  /** Bill points (before product bonus) for `netPaise` under the exact rule the bill was given with. */
  static billPointsFor(bill: any, cfg: any, multX100: number | null, netPaise: number) {
    if (netPaise === Number(bill.amount_paise)) return { base: Number(bill.base_points), points: Number(bill.points) };
    if (netPaise <= 0 || netPaise < Number(cfg.min_bill_paise)) return { base: 0, points: 0 };
    const slabAtBill = rateBpsFor(cfg, Number(bill.amount_paise));
    const used = Number(bill.reward_bps ?? slabAtBill);
    const levelBps = used > slabAtBill ? used : 0; // the customer's shop level gave a higher % than the slab
    const bps = Math.max(rateBpsFor(cfg, netPaise), levelBps);
    const base = basePoints(netPaise, bps);
    let points = multX100 ? Math.floor((base * multX100) / 100) : base;
    if (cfg.max_points_per_bill != null && points > cfg.max_points_per_bill) points = cfg.max_points_per_bill;
    return { base, points };
  }

  private async billCtx(q: Pick<PoolClient, 'query'>, billId: number, lock = false) {
    const bill = (await q.query(`SELECT * FROM bills WHERE id = $1 ${lock ? 'FOR UPDATE' : ''}`, [billId])).rows[0];
    if (!bill) throw E.notFound('Bill');
    const cfg = (await q.query('SELECT * FROM loyalty_configs WHERE id = $1', [bill.config_id])).rows[0];
    const offer = bill.offer_id ? (await q.query('SELECT multiplier_x100 FROM offers WHERE id = $1', [bill.offer_id])).rows[0] : null;
    const entry = (await q.query(`SELECT id, public_id FROM ledger_entries WHERE bill_id = $1 AND type = 'earn_bill' ORDER BY id LIMIT 1`, [billId])).rows[0];
    const lot = entry ? (await q.query('SELECT id, counted, point_value_paise FROM point_lots WHERE source_entry_id = $1', [entry.id])).rows[0] : null;
    return { bill, cfg, mult: offer ? Number(offer.multiplier_x100) : null, entry, lot };
  }

  /** How many points a return of `amountPaise` takes back from this bill now (after earlier returns). */
  static plan(ctx: { bill: any; cfg: any; mult: number | null }, amountPaise: number) {
    const { bill } = ctx;
    const left = Number(bill.amount_paise) - Number(bill.returned_paise);
    if (amountPaise <= 0) throw E.bad('BAD_AMOUNT', 'Enter the amount returned');
    if (amountPaise > left) throw E.bad('ABOVE_BILL', `Only ₹${left / 100} of this bill is left to return`);
    const netAfter = left - amountPaise;
    const full = netAfter === 0;
    const still = Number(bill.points) + Number(bill.bonus_points ?? 0) - Number(bill.returned_points);
    const before = ReturnsService.billPointsFor(bill, ctx.cfg, ctx.mult, left);
    const after = ReturnsService.billPointsFor(bill, ctx.cfg, ctx.mult, netAfter);
    const target = full ? 0 : after.points + Number(bill.bonus_points ?? 0);
    return {
      points: Math.max(0, still - target), netAfterPaise: netAfter, full,
      billPointsBefore: before.points, billPointsAfter: after.points, extraDelta: (before.points - before.base) - (after.points - after.base),
    };
  }

  // ---------------------------------------------------------------- shop
  private async entryForShop(q: Pick<PoolClient, 'query'>, shopId: number, entryPublicId: string) {
    const e = (await q.query(`SELECT id, public_id, type, bill_id, customer_id, shop_id FROM ledger_entries WHERE public_id = $1 AND shop_id = $2`, [entryPublicId, shopId])).rows[0];
    if (!e) throw E.notFound('Entry');
    if (e.type !== 'earn_bill' || !e.bill_id) throw E.bad('NOT_A_BILL', 'Returns can only be raised on a bill');
    return e;
  }

  private checkBill(bill: any, windowDays: number) {
    if (bill.reversed_at) throw E.conflict('BILL_REVERSED', 'This bill was cancelled');
    if (Number(bill.returned_paise) >= Number(bill.amount_paise)) throw E.conflict('FULLY_RETURNED', 'This whole bill was already returned');
    if (new Date(bill.created_at).getTime() + windowDays * 86_400_000 < Date.now()) {
      throw E.forbidden('RETURN_WINDOW_OVER', `Returns can be raised within ${windowDays} days of the bill`);
    }
  }

  /** "Returning ₹X takes back N points" before the shop confirms. */
  async preview(shop: ShopCtx, entryPublicId: string, amountRupees: number) {
    const e = await this.entryForShop(this.db.pool, shop.id, entryPublicId);
    const ctx = await this.billCtx(this.db.pool, e.bill_id);
    const t = await timingsFor(this.db.pool, shop.id);
    this.checkBill(ctx.bill, t.returnWindowDays);
    const p = ReturnsService.plan(ctx, toPaise(amountRupees));
    const open = (await this.db.pool.query(`SELECT public_id FROM bill_returns WHERE bill_id = $1 AND status IN ('pending','disputed','escalated')`, [e.bill_id])).rows[0];
    return {
      entryId: e.public_id, billAmountRupees: Number(ctx.bill.amount_paise) / 100, alreadyReturnedRupees: Number(ctx.bill.returned_paise) / 100,
      returnRupees: toPaise(amountRupees) / 100, billLeftRupees: p.netAfterPaise / 100, fullReturn: p.full,
      pointsBack: p.points, billPointsBefore: p.billPointsBefore, billPointsAfter: p.billPointsAfter,
      autoConfirmHours: t.autoConfirmHours, openReturnId: open?.public_id ?? null,
    };
  }

  async create(shop: ShopCtx, staffId: number, entryPublicId: string, input: { amountRupees: number; note?: string }) {
    const out = await this.db.tx(async (c) => {
      const e = await this.entryForShop(c, shop.id, entryPublicId);
      const { w } = await lockWallet(c, e.customer_id, shop.id, false);
      const ctx = await this.billCtx(c, e.bill_id, true);
      const t = await timingsFor(c, shop.id);
      this.checkBill(ctx.bill, t.returnWindowDays);
      if ((await c.query(`SELECT 1 FROM bill_returns WHERE bill_id = $1 AND status IN ('pending','disputed','escalated')`, [e.bill_id])).rowCount) {
        throw E.conflict('RETURN_OPEN', 'This bill already has an open return. Edit or withdraw it.');
      }
      const amountPaise = toPaise(input.amountRupees);
      const p = ReturnsService.plan(ctx, amountPaise);
      const r = (await c.query(
        `INSERT INTO bill_returns (public_id, shop_id, customer_id, bill_id, amount_paise, points, note, auto_apply_at, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7, now() + make_interval(hours => $8::int), $9) RETURNING *`,
        [publicId('RT'), shop.id, e.customer_id, e.bill_id, amountPaise, p.points, input.note ?? null, t.autoConfirmHours, staffId],
      )).rows[0];
      await this.shops.audit(c, staffId, shop.id, 'return.create', 'bill_return', r.public_id, { entry: e.public_id, amountPaise, points: p.points });
      if (p.points === 0) {
        // Nothing to take back (e.g. a small return that doesn't change the points): just record the smaller bill.
        await this.apply(c, r, 'shop', null);
        return { r: (await c.query('SELECT * FROM bill_returns WHERE id = $1', [r.id])).rows[0], notify: false };
      }
      await this.hold(c, r, Number(w.balance_points), ctx.lot?.id, staffId);
      return { r: (await c.query('SELECT * FROM bill_returns WHERE id = $1', [r.id])).rows[0], notify: true };
    });
    if (out.notify) await this.tell(out.r, 'created');
    return this.one(out.r.id);
  }

  /** Points of the return out of the balance and onto the return, own bill's lot first. */
  private async hold(c: PoolClient, r: any, balance: number, lotId: number | null | undefined, actorId: number | null) {
    const t = await takePoints(c, r.customer_id, r.shop_id, r.points, lotId);
    if (t.taken.length) {
      await c.query(
        'INSERT INTO bill_return_lots (return_id, lot_id, points) SELECT $1, x.lot, x.pts FROM unnest($2::bigint[], $3::int[]) AS x(lot, pts)',
        [r.id, t.taken.map((x) => x.lotId), t.taken.map((x) => x.points)],
      );
    }
    const balanceAfter = balance - t.takenPoints;
    await c.query('UPDATE wallets SET balance_points = $3, return_held_points = return_held_points + $4 WHERE customer_id = $1 AND shop_id = $2',
      [r.customer_id, r.shop_id, balanceAfter, t.takenPoints]);
    await c.query('UPDATE bill_returns SET held_points = $2 WHERE id = $1', [r.id, t.takenPoints]);
    await writeLedger(c, {
      prefix: 'RX', shopId: r.shop_id, customerId: r.customer_id, type: 'return_hold', points: -t.takenPoints, valuePaise: -t.valuePaise,
      balanceAfter, billId: r.bill_id, returnId: r.id, reason: `Return of ₹${Number(r.amount_paise) / 100}`, createdBy: actorId,
    });
  }

  /** Held points back to exactly the lots they came from. */
  private async release(c: PoolClient, r: any, reason: string, actorId: number | null) {
    const lots = (await c.query(
      `SELECT rl.lot_id, rl.points, l.point_value_paise FROM bill_return_lots rl JOIN point_lots l ON l.id = rl.lot_id WHERE rl.return_id = $1 FOR UPDATE OF l`, [r.id])).rows;
    const pts = lots.reduce((s, l) => s + l.points, 0);
    const val = lots.reduce((s, l) => s + l.points * l.point_value_paise, 0);
    for (const l of lots) await c.query('UPDATE point_lots SET points_remaining = points_remaining + $2 WHERE id = $1', [l.lot_id, l.points]);
    await c.query('DELETE FROM bill_return_lots WHERE return_id = $1', [r.id]);
    const w = (await c.query(
      'UPDATE wallets SET balance_points = balance_points + $3, return_held_points = return_held_points - $3 WHERE customer_id = $1 AND shop_id = $2 RETURNING balance_points',
      [r.customer_id, r.shop_id, pts])).rows[0];
    await c.query('UPDATE bill_returns SET held_points = 0 WHERE id = $1', [r.id]);
    if (pts > 0) {
      await writeLedger(c, {
        prefix: 'RB', shopId: r.shop_id, customerId: r.customer_id, type: 'return_release', points: pts, valuePaise: val,
        balanceAfter: Number(w.balance_points), billId: r.bill_id, returnId: r.id, reason, createdBy: actorId,
      });
    }
  }

  /** Make the return final. Caller holds the wallet lock and the return row. */
  private async apply(c: PoolClient, r: any, via: 'customer' | 'auto' | 'admin' | 'shop', adminId: number | null) {
    const ctx = await this.billCtx(c, r.bill_id, true);
    const left = Number(ctx.bill.amount_paise) - Number(ctx.bill.returned_paise);
    const amount = Number(r.amount_paise);
    const full = amount >= left;
    const need = r.points - r.held_points;
    const t = need > 0 ? await takePoints(c, r.customer_id, r.shop_id, need, ctx.lot?.id) : { takenPoints: 0, valuePaise: 0, short: 0, taken: [] };
    const heldVal = Number((await c.query(
      'SELECT COALESCE(sum(rl.points * l.point_value_paise), 0)::bigint AS v FROM bill_return_lots rl JOIN point_lots l ON l.id = rl.lot_id WHERE rl.return_id = $1', [r.id])).rows[0].v);
    const w = (await c.query(
      `UPDATE wallets SET balance_points = balance_points - $3, return_held_points = return_held_points - $4, owed_points = owed_points + $5,
              earned_points = earned_points - $6, purchase_paise = purchase_paise - $7, visits = visits - $8
        WHERE customer_id = $1 AND shop_id = $2 RETURNING balance_points`,
      [r.customer_id, r.shop_id, t.takenPoints, r.held_points, t.short, r.points, amount, full ? 1 : 0])).rows[0];
    await writeLedger(c, {
      prefix: 'RA', shopId: r.shop_id, customerId: r.customer_id, type: 'return_apply', points: -t.takenPoints, valuePaise: -(t.valuePaise + heldVal),
      balanceAfter: Number(w.balance_points), billId: r.bill_id, returnId: r.id,
      reason: `Return of ₹${amount / 100}: ${r.points} points taken back`,
      remarks: t.short ? `${t.short} points owed (already used), taken from future points` : null, createdBy: null,
    });
    const p = ReturnsService.plan(ctx, amount);
    await c.query('UPDATE bills SET returned_paise = returned_paise + $2, returned_points = returned_points + $3 WHERE id = $1', [r.bill_id, amount, r.points]);
    if (ctx.bill.offer_id && p.extraDelta) await c.query('UPDATE offers SET extra_points = GREATEST(0, extra_points - $2) WHERE id = $1', [ctx.bill.offer_id, p.extraDelta]);
    if (r.points > 0) {
      if (!ctx.lot || ctx.lot.counted) {
        const pv = Number(ctx.lot?.point_value_paise ?? 0);
        await c.query('UPDATE customers SET lifetime_points = GREATEST(0, lifetime_points - $2), lifetime_value_paise = GREATEST(0, lifetime_value_paise - $3) WHERE user_id = $1',
          [r.customer_id, r.points, r.points * pv]);
      } else {
        await c.query('UPDATE point_lots SET points_returned = LEAST(points_original, points_returned + $2) WHERE id = $1', [ctx.lot.id, r.points]);
      }
    }
    await bumpStats(c, r.shop_id, { purchase_paise: -amount, points_issued: -r.points, bills: full ? -1 : 0 });
    await c.query(
      `UPDATE bill_returns SET status = 'applied', applied_via = $2, closed_at = now(), closed_by_admin = $3, taken_points = $4, owed_points = $5 WHERE id = $1`,
      [r.id, via, adminId, t.takenPoints, t.short]);
    const goals = await this.points.recheckGoals(c, r.shop_id, r.customer_id, ctx.bill.created_at, { adminId: adminId ?? undefined, actorId: null, reason: `Return ${r.public_id}: goal no longer reached` });
    await this.shops.audit(c, adminId ? { admin: adminId } : null, r.shop_id, 'return.apply', 'bill_return', r.public_id, { via, points: r.points, owed: t.short, goalTakeBacks: goals });
  }

  /** Lock order: wallet first, then the return row. */
  private async lockReturn(c: PoolClient, where: string, params: unknown[]) {
    const peek = (await c.query(`SELECT id, customer_id, shop_id FROM bill_returns WHERE ${where}`, params)).rows[0];
    if (!peek) throw E.notFound('Return');
    const { w } = await lockWallet(c, peek.customer_id, peek.shop_id, false);
    const r = (await c.query('SELECT * FROM bill_returns WHERE id = $1 FOR UPDATE', [peek.id])).rows[0];
    return { r, w };
  }

  async withdraw(shop: ShopCtx, staffId: number, rid: string, note?: string) {
    const r = await this.db.tx(async (c) => {
      const { r } = await this.lockReturn(c, 'public_id = $1 AND shop_id = $2', [rid, shop.id]);
      if (!['pending', 'disputed', 'escalated'].includes(r.status)) throw E.conflict('BAD_STATE', `Return is already ${r.status}`);
      await this.release(c, r, `Return withdrawn by shop${note ? `: ${note}` : ''}`, staffId);
      await c.query(`UPDATE bill_returns SET status = 'withdrawn', resolution_note = $2, closed_at = now() WHERE id = $1`, [r.id, note ?? null]);
      await this.shops.audit(c, staffId, shop.id, 'return.withdraw', 'bill_return', rid, { note });
      return r;
    });
    await this.tell(r, 'withdrawn');
    return this.one(r.id);
  }

  /** Shop changes the returned amount (e.g. after talking to the customer). Points are worked out again and the timer restarts. */
  async edit(shop: ShopCtx, staffId: number, rid: string, input: { amountRupees: number; note?: string }) {
    const r = await this.db.tx(async (c) => {
      const { r } = await this.lockReturn(c, 'public_id = $1 AND shop_id = $2', [rid, shop.id]);
      if (!['pending', 'disputed'].includes(r.status)) throw E.conflict('BAD_STATE', r.status === 'escalated' ? 'This return is with Mere Points support now' : `Return is already ${r.status}`);
      await this.release(c, r, 'Return amount changed by shop', staffId);
      const ctx = await this.billCtx(c, r.bill_id, true);
      const amountPaise = toPaise(input.amountRupees);
      const p = ReturnsService.plan(ctx, amountPaise);
      const t = await timingsFor(c, shop.id);
      await c.query(
        `UPDATE bill_returns SET amount_paise = $2, points = $3, note = COALESCE($4, note), status = 'pending', escalate_at = NULL,
                auto_apply_at = now() + make_interval(hours => $5::int) WHERE id = $1`,
        [r.id, amountPaise, p.points, input.note ?? null, t.autoConfirmHours]);
      const fresh = (await c.query('SELECT * FROM bill_returns WHERE id = $1', [r.id])).rows[0];
      const bal = Number((await c.query('SELECT balance_points FROM wallets WHERE customer_id = $1 AND shop_id = $2', [r.customer_id, r.shop_id])).rows[0].balance_points);
      if (p.points > 0) await this.hold(c, fresh, bal, ctx.lot?.id, staffId);
      else await this.apply(c, fresh, 'shop', null);
      await this.shops.audit(c, staffId, shop.id, 'return.edit', 'bill_return', rid, { amountPaise, points: p.points });
      return (await c.query('SELECT * FROM bill_returns WHERE id = $1', [r.id])).rows[0];
    });
    await this.tell(r, r.status === 'applied' ? 'applied' : 'edited');
    return this.one(r.id);
  }

  listForShop(shopId: number, f: { status?: string; limit?: number }) {
    const open = f.status === 'open' || !f.status;
    return this.list(`r.shop_id = $1 ${open ? `AND r.status IN ('pending','disputed','escalated')` : ''}`, [shopId], f.limit ?? 50);
  }

  // ---------------------------------------------------------------- customer
  listForCustomer(customerId: number) {
    return this.list(`r.customer_id = $1 AND (r.status IN ('pending','disputed','escalated') OR r.closed_at > now() - interval '30 days')`, [customerId], 50);
  }

  async accept(customerId: number, rid: string) {
    const r = await this.db.tx(async (c) => {
      const { r } = await this.lockReturn(c, 'public_id = $1 AND customer_id = $2', [rid, customerId]);
      if (!['pending', 'disputed', 'escalated'].includes(r.status)) throw E.conflict('BAD_STATE', `Return is already ${r.status}`);
      await this.apply(c, r, 'customer', null);
      return r;
    });
    await this.tell(r, 'applied');
    return this.one(r.id);
  }

  async dispute(customerId: number, rid: string, note?: string) {
    return this.db.tx(async (c) => {
      const { r } = await this.lockReturn(c, 'public_id = $1 AND customer_id = $2', [rid, customerId]);
      if (r.status !== 'pending') throw E.conflict('BAD_STATE', `Return is ${r.status}`);
      const t = await timingsFor(c, r.shop_id);
      await c.query(
        `UPDATE bill_returns SET status = 'disputed', dispute_note = $2, disputed_at = now(), escalate_at = now() + make_interval(hours => $3::int) WHERE id = $1`,
        [r.id, note ?? 'Customer does not agree with this return', t.escalateHours]);
      await this.shops.audit(c, customerId, r.shop_id, 'return.dispute', 'bill_return', rid, { note });
      return r;
    }).then((r) => this.one(r.id));
  }

  /** Customer sends a dispute the shop hasn't settled to Mere Points support (allowed once the shop's time is up). */
  async escalate(customerId: number, rid: string) {
    return this.db.tx(async (c) => {
      const { r } = await this.lockReturn(c, 'public_id = $1 AND customer_id = $2', [rid, customerId]);
      if (r.status !== 'disputed') throw E.conflict('BAD_STATE', `Return is ${r.status}`);
      if (r.escalate_at && new Date(r.escalate_at) > new Date()) {
        throw E.forbidden('TOO_EARLY', `The shop has until ${new Date(r.escalate_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} to sort this out`);
      }
      await c.query(`UPDATE bill_returns SET status = 'escalated', escalated_at = now() WHERE id = $1`, [r.id]);
      await this.shops.audit(c, customerId, r.shop_id, 'return.escalate', 'bill_return', rid, null);
      return r;
    }).then((r) => this.one(r.id));
  }

  // ---------------------------------------------------------------- Super Admin
  listForAdmin(f: { status?: string; shopId?: number }) {
    const params: unknown[] = [];
    let where = 'TRUE';
    if (f.status && f.status !== 'all') {
      if (f.status === 'open') where += ` AND r.status IN ('pending','disputed','escalated')`;
      else { params.push(f.status); where += ` AND r.status = $${params.length}::bill_return_status`; }
    } else if (!f.status) where += ` AND r.status IN ('disputed','escalated')`;
    if (f.shopId) { params.push(f.shopId); where += ` AND r.shop_id = $${params.length}`; }
    return this.list(where, params, 300);
  }

  async resolveByAdmin(adminId: number, rid: string, action: 'confirm' | 'reject', note: string) {
    const r = await this.db.tx(async (c) => {
      const { r } = await this.lockReturn(c, 'public_id = $1', [rid]);
      if (!['disputed', 'escalated', 'pending'].includes(r.status)) throw E.conflict('BAD_STATE', `Return is already ${r.status}`);
      if (action === 'confirm') {
        await this.apply(c, r, 'admin', adminId);
        await c.query('UPDATE bill_returns SET resolution_note = $2 WHERE id = $1', [r.id, note]);
      } else {
        await this.release(c, r, `Return rejected by Mere Points: ${note}`, null);
        await c.query(`UPDATE bill_returns SET status = 'rejected', resolution_note = $2, closed_at = now(), closed_by_admin = $3 WHERE id = $1`, [r.id, note, adminId]);
        await this.shops.audit(c, { admin: adminId }, r.shop_id, 'return.reject', 'bill_return', rid, { note });
      }
      return r;
    });
    await this.tell(r, action === 'confirm' ? 'applied' : 'rejected');
    return this.one(r.id);
  }

  // ---------------------------------------------------------------- job
  /** Pending returns past their time are applied; disputes the shop didn't settle in time go to Super Admin. */
  async runDue(batch = 200) {
    let applied = 0, escalated = 0;
    const due = await this.db.many<{ id: number }>(`SELECT id FROM bill_returns WHERE status = 'pending' AND auto_apply_at <= now() ORDER BY auto_apply_at LIMIT $1`, [batch]);
    for (const d of due) {
      try {
        const r = await this.db.tx(async (c) => {
          const { r } = await this.lockReturn(c, 'id = $1', [d.id]);
          if (r.status !== 'pending' || new Date(r.auto_apply_at) > new Date()) return null;
          await this.apply(c, r, 'auto', null);
          return r;
        });
        if (r) { applied++; await this.tell(r, 'applied'); }
      } catch (e: any) {
        this.log.error(`auto-apply return ${d.id}: ${e?.message ?? e}`);
      }
    }
    const esc = await this.db.pool.query(
      `UPDATE bill_returns SET status = 'escalated', escalated_at = now() WHERE status = 'disputed' AND escalate_at <= now() RETURNING public_id`);
    escalated = esc.rowCount ?? 0;
    return { applied, escalated };
  }

  // ---------------------------------------------------------------- reading
  private static SELECT = `
    SELECT r.*, s.name AS shop_name, COALESCE(s.phone, ou.mobile) AS shop_phone, u.name AS customer_name, u.mobile AS customer_mobile,
           b.amount_paise AS bill_paise, b.returned_paise AS bill_returned_paise, b.invoice_no, b.created_at AS bill_at,
           b.points + b.bonus_points AS bill_points, le.public_id AS entry_id, cb.name AS created_by_name
      FROM bill_returns r
      JOIN shops s ON s.id = r.shop_id JOIN users ou ON ou.id = s.owner_user_id
      JOIN users u ON u.id = r.customer_id
      JOIN bills b ON b.id = r.bill_id
      LEFT JOIN LATERAL (SELECT public_id FROM ledger_entries WHERE bill_id = b.id AND type = 'earn_bill' ORDER BY id LIMIT 1) le ON TRUE
      LEFT JOIN users cb ON cb.id = r.created_by`;

  private async list(where: string, params: unknown[], limit: number) {
    params.push(limit);
    const rows = await this.db.many(
      `${ReturnsService.SELECT} WHERE ${where}
        ORDER BY CASE WHEN r.status IN ('pending','disputed','escalated') THEN 0 ELSE 1 END, r.created_at DESC LIMIT $${params.length}`, params);
    return rows.map(ReturnsService.present);
  }

  async one(id: number) {
    const r = await this.db.one(`${ReturnsService.SELECT} WHERE r.id = $1`, [id]);
    if (!r) throw E.notFound('Return');
    return ReturnsService.present(r);
  }

  static present(r: any) {
    const open = ['pending', 'disputed', 'escalated'].includes(r.status);
    return {
      id: r.public_id, status: r.status, open,
      returnRupees: Number(r.amount_paise) / 100, points: r.points, heldPoints: r.held_points,
      note: r.note, disputeNote: r.dispute_note, resolutionNote: r.resolution_note,
      autoApplyAt: r.status === 'pending' ? r.auto_apply_at : null,
      escalateAt: r.status === 'disputed' ? r.escalate_at : null,
      canEscalate: r.status === 'disputed' && (!r.escalate_at || new Date(r.escalate_at) <= new Date()),
      takenPoints: r.taken_points, owedPoints: r.owed_points, appliedVia: r.applied_via,
      createdAt: r.created_at, disputedAt: r.disputed_at, escalatedAt: r.escalated_at, closedAt: r.closed_at,
      createdBy: r.created_by_name ?? null,
      shop: { id: Number(r.shop_id), name: r.shop_name, phone: r.shop_phone },
      customer: { id: Number(r.customer_id), name: r.customer_name, mobile: r.customer_mobile },
      bill: {
        entryId: r.entry_id, amountRupees: Number(r.bill_paise) / 100, returnedRupees: Number(r.bill_returned_paise) / 100,
        invoiceNo: r.invoice_no, at: r.bill_at, points: Number(r.bill_points),
      },
    };
  }

  // ---------------------------------------------------------------- telling the customer
  private async tell(r: any, what: 'created' | 'edited' | 'withdrawn' | 'applied' | 'rejected') {
    try {
      const x = await this.db.one(
        `SELECT s.name AS shop, s.owner_user_id, COALESCE(NULLIF(split_part(u.name, ' ', 1), ''), 'ji') AS first, b.amount_paise, b.invoice_no,
                rt.amount_paise AS ret_paise, rt.points, rt.auto_apply_at, rt.owed_points
           FROM bill_returns rt JOIN shops s ON s.id = rt.shop_id JOIN users u ON u.id = rt.customer_id JOIN bills b ON b.id = rt.bill_id
          WHERE rt.id = $1`, [r.id]);
      if (!x) return;
      const shop = String(x.shop).length > 26 ? String(x.shop).slice(0, 25) + '…' : x.shop;
      const amt = `₹${(Number(x.ret_paise) / 100).toLocaleString('en-IN')}`;
      const bill = `₹${(Number(x.amount_paise) / 100).toLocaleString('en-IN')}${x.invoice_no ? ` (invoice ${x.invoice_no})` : ''}`;
      const by = new Date(x.auto_apply_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
      const msg = {
        created: [`Return at ${shop}`, `Namaste ${x.first}, ${x.shop} marked a return of ${amt} on your bill of ${bill}. ${x.points} points are on hold. Accept, or Dispute before ${by}, else it is applied.`],
        edited: [`Return changed at ${shop}`, `Namaste ${x.first}, ${x.shop} changed the return on your bill of ${bill} to ${amt}. ${x.points} points are on hold. Accept, or Dispute before ${by}.`],
        withdrawn: [`Return withdrawn at ${shop}`, `Namaste ${x.first}, ${x.shop} withdrew the return on your bill of ${bill}. Your points are back.`],
        applied: [`Return done at ${shop}`, `Namaste ${x.first}, the return of ${amt} on your bill of ${bill} is done. ${x.points} points were taken back${Number(x.owed_points) ? ` (${x.owed_points} will come from your next points there)` : ''}.`],
        rejected: [`Return cancelled`, `Namaste ${x.first}, Mere Points support cancelled the return of ${amt} at ${x.shop}. Your points are back.`],
      }[what];
      await this.notifications.notifyCustomer(r.shop_id, x.owner_user_id, r.customer_id, msg[0], msg[1]);
    } catch (e: any) {
      this.log.error(`return notification ${r.id}: ${e?.message ?? e}`);
    }
  }
}
