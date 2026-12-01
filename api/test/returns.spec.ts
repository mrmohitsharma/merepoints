import { assertLedgerInvariants, auth, bill, boot, http, login, makeAdmin, makeCustomer, makeShop, pg, shutdown, wallet } from './helpers';

let admin: { token: string };
beforeAll(async () => { await boot(); admin = await makeAdmin('owner'); });
afterAll(async () => { await assertLedgerInvariants(); await shutdown(); });

const setLock = (h: number) => pg.query(`UPDATE platform_settings SET value = $1 WHERE key = 'points_lock_hours'`, [JSON.stringify(h)]);
/** Pretend the lock period has passed for everything this customer has at this shop. */
const passLock = async (customerId: number, shopId: number) => {
  await pg.query(`UPDATE point_lots SET unlocks_at = now() - interval '1 second' WHERE customer_id = $1 AND shop_id = $2`, [customerId, shopId]);
  await pg.query(`UPDATE bills SET unlocks_at = now() - interval '1 second' WHERE customer_id = $1 AND shop_id = $2`, [customerId, shopId]);
};
const lifetime = async (id: number) => Number((await pg.query('SELECT lifetime_points FROM customers WHERE user_id = $1', [id])).rows[0].lifetime_points);

async function setup(over: Record<string, any> = {}) {
  const shop = await makeShop(admin, over);
  const c = await makeCustomer();
  return { ...shop, c, sh: auth(shop.owner.token, shop.shopId), me: auth(c.token) };
}

describe('points lock', () => {
  afterEach(() => setLock(0));

  it('new points are credited at once but cannot be redeemed until the lock ends; levels count them after unlock', async () => {
    await setLock(24);
    const s = await setup();
    const b = (await bill(s.owner.token, s.shopId, s.c.userId, 20000, 'L-1').expect(201)).body; // 5% = 1000
    expect(b.points).toBe(1000);
    expect(b.locked).toMatchObject({ points: 1000, hours: 24 });
    expect(await lifetime(s.c.userId)).toBe(0);

    const home = (await http().get('/v1/me/home').set(s.me).expect(200)).body;
    expect(home.cards[0]).toMatchObject({ points: 1000, locked: 1000, available: 0, canRedeem: false });
    const r = await http().post('/v1/shop/redemptions').set(s.sh).send({ customerId: s.c.userId, method: 'cash', points: 500 });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('POINTS_LOCKED');
    expect((await http().get('/v1/shop/redemptions/preview').query({ customerId: s.c.userId, points: 500 }).set(s.sh)).body.code).toBe('POINTS_LOCKED');

    await passLock(s.c.userId, s.shopId);
    await http().post('/v1/admin/jobs/unlock-points').set(auth(admin.token)).expect(201);
    expect(await lifetime(s.c.userId)).toBe(1000);
    await http().post('/v1/shop/redemptions').set(s.sh).send({ customerId: s.c.userId, method: 'cash', points: 500 }).expect(201);
  });

  it('Super Admin can give one shop its own lock period; goals count only unlocked bills', async () => {
    await setLock(24);
    const s = await setup();
    await http().put(`/v1/admin/shops/${s.shopId}/points-timings`).set(auth(admin.token)).send({ lockHours: 2 }).expect(200);
    const d = (await http().get(`/v1/admin/shops/${s.shopId}`).set(auth(admin.token)).expect(200)).body;
    expect(d.pointsTimings).toMatchObject({ lockHours: 2, autoConfirmHours: 24, overrides: { lockHours: 2 } });
    expect((await http().get('/v1/shop').set(s.sh).expect(200)).body.pointsRules.lockHours).toBe(2);

    await http().post('/v1/shop/perks/goals').set(s.sh).send({ kind: 'visits', target: 2, periodDays: 30, bonusPoints: 200 }).expect(201);
    await bill(s.owner.token, s.shopId, s.c.userId, 1000, 'G-1').expect(201);
    const second = (await bill(s.owner.token, s.shopId, s.c.userId, 1000, 'G-2').expect(201)).body;
    expect(second.locked.hours).toBe(2);
    expect(second.goalBonuses).toEqual([]); // bills still locked
    await passLock(s.c.userId, s.shopId);
    await http().post('/v1/admin/jobs/unlock-points').set(auth(admin.token)).expect(201);
    expect(Number((await wallet(s.c.userId, s.shopId)).balance_points)).toBe(300);
    expect(await lifetime(s.c.userId)).toBe(300);

    await http().put(`/v1/admin/shops/${s.shopId}/points-timings`).set(auth(admin.token)).send({ lockHours: null }).expect(200);
    expect((await http().get('/v1/shop').set(s.sh).expect(200)).body.pointsRules.lockHours).toBe(24);
  });
});

describe('bill returns', () => {
  it('partial return: same rule as the bill, points on hold, customer accepts', async () => {
    const s = await setup();
    const b = (await bill(s.owner.token, s.shopId, s.c.userId, 10000, 'R-1').expect(201)).body; // 500
    const pv = (await http().get(`/v1/shop/points/${b.entryId}/return-preview`).query({ amountRupees: 2000 }).set(s.sh).expect(200)).body;
    expect(pv).toMatchObject({ pointsBack: 100, billLeftRupees: 8000, fullReturn: false, billPointsAfter: 400 });

    const r = (await http().post(`/v1/shop/points/${b.entryId}/return`).set(s.sh).send({ amountRupees: 2000, note: '2 sheets back' }).expect(201)).body;
    expect(r).toMatchObject({ status: 'pending', points: 100, heldPoints: 100, returnRupees: 2000 });
    expect(await wallet(s.c.userId, s.shopId)).toMatchObject({ balance_points: 400, return_held_points: 100 });
    // second return while one is open is refused
    expect((await http().post(`/v1/shop/points/${b.entryId}/return`).set(s.sh).send({ amountRupees: 100 })).body.code).toBe('RETURN_OPEN');
    // reverse is blocked while a return is open
    expect((await http().post(`/v1/shop/points/${b.entryId}/reverse`).set(s.sh).send({ reason: 'oops' })).body.code).toBe('RETURN_OPEN');

    const home = (await http().get('/v1/me/home').set(s.me).expect(200)).body;
    expect(home.returns).toHaveLength(1);
    expect(home.returns[0]).toMatchObject({ id: r.id, status: 'pending', points: 100, shop: { id: s.shopId } });
    const hist = (await http().get('/v1/me/history').query({ shopId: s.shopId }).set(s.me).expect(200)).body.items;
    expect(hist.find((h: any) => h.type === 'earn_bill').return).toMatchObject({ id: r.id, status: 'pending' });
    const notes = (await pg.query(`SELECT title FROM notification_recipients WHERE customer_id = $1`, [s.c.userId])).rows.map((x) => x.title);
    expect(notes.some((t: string) => t.startsWith('Return at'))).toBe(true);

    await http().post(`/v1/me/returns/${r.id}/accept`).set(s.me).expect(201);
    const w = await wallet(s.c.userId, s.shopId);
    expect(w).toMatchObject({ balance_points: 400, return_held_points: 0, owed_points: 0, earned_points: 400, purchase_paise: 800000 });
    const bl = (await pg.query('SELECT returned_paise, returned_points FROM bills WHERE invoice_no = $1', ['R-1'])).rows[0];
    expect(bl).toEqual({ returned_paise: 200000, returned_points: 100 });
    expect(await lifetime(s.c.userId)).toBe(400);

    // a second partial return on the same bill works from what is left
    const pv2 = (await http().get(`/v1/shop/points/${b.entryId}/return-preview`).query({ amountRupees: 8000 }).set(s.sh).expect(200)).body;
    expect(pv2).toMatchObject({ pointsBack: 400, fullReturn: true });
    expect((await http().get(`/v1/shop/points/${b.entryId}/return-preview`).query({ amountRupees: 9000 }).set(s.sh)).body.code).toBe('ABOVE_BILL');
  });

  it('slabs: a return that drops the bill into a lower slab uses that slab; below min bill takes everything', async () => {
    const s = await setup();
    await http().put('/v1/shop/config').set(s.sh).send({
      pointValueRupees: 1, minBillRupees: 1000, minRedeemPoints: 500, expiryDays: 365,
      rewardSlabs: [{ fromRupees: 0, percent: 2 }, { fromRupees: 10000, percent: 5 }],
    }).expect(200);
    const b = (await bill(s.owner.token, s.shopId, s.c.userId, 12000, 'S-1').expect(201)).body; // 5% = 600
    expect(b.points).toBe(600);
    // rules change after the bill: return must still use the bill's own rules
    await http().put('/v1/shop/config').set(s.sh).send({ pointValueRupees: 1, rewardPercent: 10, minRedeemPoints: 500 }).expect(200);
    const pv = (await http().get(`/v1/shop/points/${b.entryId}/return-preview`).query({ amountRupees: 3000 }).set(s.sh).expect(200)).body;
    expect(pv).toMatchObject({ billPointsAfter: 180, pointsBack: 420 }); // ₹9,000 at 2%
    const pv2 = (await http().get(`/v1/shop/points/${b.entryId}/return-preview`).query({ amountRupees: 11500 }).set(s.sh).expect(200)).body;
    expect(pv2).toMatchObject({ billPointsAfter: 0, pointsBack: 600 }); // ₹500 left is under the ₹1,000 minimum
  });

  it('points already redeemed: rest taken from other points, then owed and cut from the next points', async () => {
    const s = await setup();
    const b = (await bill(s.owner.token, s.shopId, s.c.userId, 20000, 'O-1').expect(201)).body; // 1000
    const red = (await http().post('/v1/shop/redemptions').set(s.sh).send({ customerId: s.c.userId, method: 'cash', points: 800 }).expect(201)).body;
    await http().post(`/v1/shop/redemptions/${red.redemptionId}/paid`).set(s.sh).send({}).expect(201);
    await http().post(`/v1/me/redemptions/${red.redemptionId}/received`).set(s.me).expect(201);

    const r = (await http().post(`/v1/shop/points/${b.entryId}/return`).set(s.sh).send({ amountRupees: 20000 }).expect(201)).body;
    expect(r).toMatchObject({ points: 1000, heldPoints: 200 });
    await bill(s.owner.token, s.shopId, s.c.userId, 2000, 'O-2').expect(201); // +100 while the return is open
    await pg.query(`UPDATE bill_returns SET auto_apply_at = now() - interval '1 minute' WHERE public_id = $1`, [r.id]);
    expect((await http().post('/v1/admin/jobs/bill-returns').set(auth(admin.token)).expect(201)).body).toMatchObject({ applied: 1 });
    const done = (await http().get('/v1/me/returns').set(s.me).expect(200)).body.find((x: any) => x.id === r.id);
    expect(done).toMatchObject({ status: 'applied', appliedVia: 'auto', takenPoints: 100, owedPoints: 700 });
    expect(await wallet(s.c.userId, s.shopId)).toMatchObject({ balance_points: 0, owed_points: 700 });

    const next = (await bill(s.owner.token, s.shopId, s.c.userId, 10000, 'O-3').expect(201)).body; // 500, all goes to what is owed
    expect(next.owedRecovered).toBe(500);
    expect(await wallet(s.c.userId, s.shopId)).toMatchObject({ balance_points: 0, owed_points: 200 });
    await bill(s.owner.token, s.shopId, s.c.userId, 10000, 'O-4').expect(201);
    expect(await wallet(s.c.userId, s.shopId)).toMatchObject({ balance_points: 300, owed_points: 0 });
  });

  it('dispute: shop edits (timer restarts), customer escalates when the shop runs out of time, admin rejects', async () => {
    const s = await setup();
    const b = (await bill(s.owner.token, s.shopId, s.c.userId, 10000, 'D-1').expect(201)).body;
    const r = (await http().post(`/v1/shop/points/${b.entryId}/return`).set(s.sh).send({ amountRupees: 4000 }).expect(201)).body;
    const d = (await http().post(`/v1/me/returns/${r.id}/dispute`).set(s.me).send({ note: 'Only 2 sheets came back' }).expect(201)).body;
    expect(d).toMatchObject({ status: 'disputed', disputeNote: 'Only 2 sheets came back', canEscalate: false });
    expect((await http().post(`/v1/me/returns/${r.id}/escalate`).set(s.me)).body.code).toBe('TOO_EARLY');

    const e = (await http().post(`/v1/shop/returns/${r.id}/edit`).set(s.sh).send({ amountRupees: 2000 }).expect(201)).body;
    expect(e).toMatchObject({ status: 'pending', points: 100, heldPoints: 100 });
    expect(await wallet(s.c.userId, s.shopId)).toMatchObject({ balance_points: 400, return_held_points: 100 });

    await http().post(`/v1/me/returns/${r.id}/dispute`).set(s.me).send({}).expect(201);
    await pg.query(`UPDATE bill_returns SET escalate_at = now() - interval '1 minute' WHERE public_id = $1`, [r.id]);
    expect((await http().post(`/v1/me/returns/${r.id}/escalate`).set(s.me).expect(201)).body.status).toBe('escalated');
    expect((await http().post(`/v1/shop/returns/${r.id}/edit`).set(s.sh).send({ amountRupees: 1000 })).status).toBe(409);

    const q = (await http().get('/v1/admin/returns').set(auth(admin.token)).expect(200)).body;
    expect(q.map((x: any) => x.id)).toContain(r.id);
    const support = await makeAdmin('support');
    await http().post(`/v1/admin/returns/${r.id}/resolve`).set(auth(support.token)).send({ action: 'reject', note: 'Bill photo shows no return' }).expect(403);
    const out = (await http().post(`/v1/admin/returns/${r.id}/resolve`).set(auth(admin.token)).send({ action: 'reject', note: 'Bill photo shows no return' }).expect(201)).body;
    expect(out).toMatchObject({ status: 'rejected', resolutionNote: 'Bill photo shows no return' });
    expect(await wallet(s.c.userId, s.shopId)).toMatchObject({ balance_points: 500, return_held_points: 0 });
  });

  it('disputes the shop does not settle are escalated by the job; admin confirm applies', async () => {
    const s = await setup();
    const b = (await bill(s.owner.token, s.shopId, s.c.userId, 10000, 'E-1').expect(201)).body;
    const r = (await http().post(`/v1/shop/points/${b.entryId}/return`).set(s.sh).send({ amountRupees: 10000 }).expect(201)).body;
    await http().post(`/v1/me/returns/${r.id}/dispute`).set(s.me).send({}).expect(201);
    await pg.query(`UPDATE bill_returns SET escalate_at = now() - interval '1 minute' WHERE public_id = $1`, [r.id]);
    expect((await http().post('/v1/admin/jobs/bill-returns').set(auth(admin.token)).expect(201)).body.escalated).toBeGreaterThanOrEqual(1);
    await http().post(`/v1/admin/returns/${r.id}/resolve`).set(auth(admin.token)).send({ action: 'confirm', note: 'Goods received back' }).expect(201);
    expect(await wallet(s.c.userId, s.shopId)).toMatchObject({ balance_points: 0, visits: 0, purchase_paise: 0 });
    // fully returned: no more returns on this bill
    expect((await http().post(`/v1/shop/points/${b.entryId}/return`).set(s.sh).send({ amountRupees: 1 })).body.code).toBe('FULLY_RETURNED');
  });

  it('withdraw puts points back; staff need the return permission; window and reversed bills are checked', async () => {
    const s = await setup();
    const b = (await bill(s.owner.token, s.shopId, s.c.userId, 10000, 'W-1').expect(201)).body;
    const r = (await http().post(`/v1/shop/points/${b.entryId}/return`).set(s.sh).send({ amountRupees: 5000 }).expect(201)).body;
    await http().post(`/v1/shop/returns/${r.id}/withdraw`).set(s.sh).send({ note: 'Customer kept the goods' }).expect(201);
    expect(await wallet(s.c.userId, s.shopId)).toMatchObject({ balance_points: 500, return_held_points: 0 });
    expect((await http().post(`/v1/me/returns/${r.id}/accept`).set(s.me)).status).toBe(409);

    await http().post('/v1/shop/staff').set(s.sh).send({ mobile: '9822200001', name: 'Counter Staff' }).expect(201);
    const staff = await login('9822200001');
    const st = auth(staff.token, s.shopId);
    expect((await http().post(`/v1/shop/points/${b.entryId}/return`).set(st).send({ amountRupees: 100 })).status).toBe(403);
    await http().patch(`/v1/shop/staff/${staff.userId}`).set(s.sh).send({ canReturn: true }).expect(200);
    expect((await http().get('/v1/shop').set(st).expect(200)).body.me.canReturn).toBe(true);
    const tx = (await http().get('/v1/shop/transactions').set(st).expect(200)).body.items.find((x: any) => x.public_id === b.entryId);
    expect(tx.returnable).toBe(true);
    await http().post(`/v1/shop/points/${b.entryId}/return`).set(st).send({ amountRupees: 100 }).expect(201);
    const tx2 = (await http().get('/v1/shop/transactions').set(st).expect(200)).body.items.find((x: any) => x.public_id === b.entryId);
    expect(tx2).toMatchObject({ returnable: false, return_status: 'pending' });

    await http().put(`/v1/admin/shops/${s.shopId}/points-timings`).set(auth(admin.token)).send({ returnWindowDays: 0 }).expect(200);
    const b2 = (await bill(s.owner.token, s.shopId, s.c.userId, 1000, 'W-2').expect(201)).body;
    expect((await http().post(`/v1/shop/points/${b2.entryId}/return`).set(s.sh).send({ amountRupees: 100 })).body.code).toBe('RETURN_WINDOW_OVER');
  });

  it('a return that undoes a goal takes the goal bonus back', async () => {
    const s = await setup();
    await http().post('/v1/shop/perks/goals').set(s.sh).send({ kind: 'spend', target: 3000, periodDays: 30, bonusPoints: 75 }).expect(201);
    await bill(s.owner.token, s.shopId, s.c.userId, 2000, 'GB-1').expect(201); // 100
    const b2 = (await bill(s.owner.token, s.shopId, s.c.userId, 2000, 'GB-2').expect(201)).body; // 100 + goal 75
    expect(b2.goalBonuses).toHaveLength(1);
    expect(Number((await wallet(s.c.userId, s.shopId)).balance_points)).toBe(275);
    const r = (await http().post(`/v1/shop/points/${b2.entryId}/return`).set(s.sh).send({ amountRupees: 1500 }).expect(201)).body; // 2000+500 < 3000
    await http().post(`/v1/me/returns/${r.id}/accept`).set(s.me).expect(201);
    // bill 2 is now ₹500 (= min bill): 25 points, so the return takes 75; spend ₹2,500 < ₹3,000 so the 75 goal bonus goes too
    expect(r.points).toBe(75);
    expect(Number((await wallet(s.c.userId, s.shopId)).balance_points)).toBe(125);
    expect((await pg.query('SELECT count(*)::int AS n FROM goal_awards WHERE customer_id = $1', [s.c.userId])).rows[0].n).toBe(0);
    expect(await lifetime(s.c.userId)).toBe(125);
  });
});
