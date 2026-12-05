import { auth, bill, boot, http, makeAdmin, makeCustomer, makeShop, pg, shutdown } from './helpers';

let admin: { token: string };
beforeAll(async () => { await boot(); admin = await makeAdmin('owner'); });
afterAll(() => shutdown());
const A = () => auth(admin.token);
const site = async () => (await http().get('/v1/public/seo/export').expect(200)).body;
const lead = (b: Record<string, unknown>) => http().post('/v1/public/leads').send({ name: 'Asha', phone: '9811100001', ...b });
const photo = (n: number) => ({ url: `https://img.example.com/${n}.webp`, w: 800, h: 600 });
const full = (over: Record<string, unknown> = {}) => ({
  name: 'Ramesh Sharma', citySlug: 'jaipur', trade: 'carpenters', experienceYears: 8, about: 'Wardrobes and doors.', startingRate: '₹500 a visit',
  tasks: [1, 2, 3, 4, 5].map((n) => ({ name: `Job ${n}`, price: `₹${n}00` })), photos: [1, 2, 3, 4].map(photo), ...over,
});

describe('Pro profiles', () => {
  it('ten trades with the new work types', async () => {
    const ex = await site();
    expect(ex.trades.map((t: any) => t.slug)).toHaveLength(10);
    expect((await pg.query(`SELECT count(*)::int AS n FROM professions WHERE code IN ('ac_repair','ro_repair','waterproofing','pest_control')`)).rows[0].n).toBe(4);
  });

  it('hidden until approved; no phone ever; free and Pro show different amounts', async () => {
    const p = (await http().post('/v1/admin/pros').set(A()).send(full({ phone: '9812300001' })).expect(201)).body;
    expect(p).toMatchObject({ slug: 'ramesh-sharma', status: 'pending', plan: 'free' });
    expect((await site()).pros).toHaveLength(0);
    await http().post(`/v1/admin/pros/${p.id}/status`).set(A()).send({ action: 'approve' }).expect(201);
    let ex = await site();
    expect(ex.pros[0]).toMatchObject({ slug: 'ramesh-sharma', verified: false, pro: false, startingRate: null });
    expect(ex.pros[0].tasks).toHaveLength(3);
    expect(ex.pros[0].tasks[0].price).toBeNull();
    expect(ex.pros[0].photos).toHaveLength(2);
    expect(JSON.stringify(ex.pros)).not.toContain('9812300001');
    await http().put(`/v1/admin/pros/${p.id}`).set(A()).send(full({ phone: '9812300001', plan: 'pro', verified: true })).expect(200);
    ex = await site();
    expect(ex.pros[0]).toMatchObject({ pro: true, verified: true, startingRate: '₹500 a visit' });
    expect(ex.pros[0].photos).toHaveLength(4);
    expect(ex.pros[0].tasks[0].price).toBe('₹100');
    // Pro ran out: back to the free amounts, nothing deleted
    await pg.query(`UPDATE pros SET pro_until = CURRENT_DATE - 1 WHERE id = $1`, [p.id]);
    ex = await site();
    expect(ex.pros[0].pro).toBe(false);
    expect(ex.pros[0].photos).toHaveLength(2);
  });

  it('short website sign-up: six kinds of work, always waits for approval, never says who is listed', async () => {
    const o = (await http().get('/v1/public/contractor-signup').expect(200)).body;
    expect(o.trades).toHaveLength(6);
    const send = (b: Record<string, unknown>) => http().post('/v1/public/contractor-signup').send({ name: 'Mohan Lal', phone: '9812377001', citySlug: 'jaipur', trade: 'plumbers', ...b });
    await send({}).expect(201, { ok: true });
    await send({ name: 'Someone Else' }).expect(201, { ok: true });
    await send({ trade: 'pest-control' }).expect(400);
    await send({ phone: '1234567890' }).expect(400);
    await send({ website: 'http://spam', phone: '9812377002' }).expect(201);
    const rows = (await pg.query(`SELECT name, status, source, plan, verified_at FROM pros WHERE phone LIKE '%98123770%'`)).rows;
    expect(rows).toEqual([{ name: 'Mohan Lal', status: 'pending', source: 'self', plan: 'free', verified_at: null }]);
    expect(JSON.stringify(await site())).not.toContain('Mohan Lal');
    await pg.query(`DELETE FROM pros WHERE phone LIKE '%98123770%'`);
  });

  it('a typed city waits for Super Admin, then the person becomes a pending profile there', async () => {
    const send = (b: Record<string, unknown>) => http().post('/v1/public/contractor-signup').send({ name: 'Sunil Jat', phone: '9812377100', citySlug: 'other', otherCity: 'Sikar', trade: 'painters', ...b });
    await send({ otherCity: undefined }).expect(400);
    await send({}).expect(201);
    await send({}).expect(201);
    let list = (await http().get('/v1/admin/pros/city-requests').set(A()).expect(200)).body;
    expect(list.find((x: any) => x.city === 'Sikar').people).toHaveLength(1);
    const r = (await http().post('/v1/admin/pros/city-requests/approve').set(A()).send({ typed: 'Sikar', name: 'Sikar', state: 'Rajasthan' }).expect(201)).body;
    expect(r).toMatchObject({ citySlug: 'sikar', added: 1 });
    expect((await pg.query(`SELECT status, city_slug FROM pros WHERE phone LIKE '%9812377100'`)).rows).toEqual([{ status: 'pending', city_slug: 'sikar' }]);
    // A typed name that is already a city goes straight there.
    await send({ phone: '9812377101', otherCity: 'sikar' }).expect(201);
    list = (await http().get('/v1/admin/pros/city-requests').set(A())).body;
    expect(list.find((x: any) => x.city.toLowerCase() === 'sikar')).toBeUndefined();
    await pg.query(`DELETE FROM pros WHERE city_slug = 'sikar'`);
  });

  it('phone numbers are refused in public text', async () => {
    await http().post('/v1/admin/pros').set(A()).send(full({ about: 'Call me 98123 45678' })).expect(400);
  });

  it('a person creates their own profile; edits wait while the old page stays', async () => {
    const c = await makeCustomer({ city: 'Jaipur' });
    const me = auth(c.token);
    await http().put('/v1/me/pro').set(me).send(full({ name: 'Mohan Lal', trade: 'painters' })).expect(200);
    const row = (await http().get('/v1/admin/pros?status=pending').set(A()).expect(200)).body.find((x: any) => x.name === 'Mohan Lal');
    await http().post(`/v1/admin/pros/${row.id}/status`).set(A()).send({ action: 'approve' }).expect(201);
    await http().put('/v1/me/pro').set(me).send(full({ name: 'Mohan Lal Saini', trade: 'painters' })).expect(200);
    expect((await site()).pros.find((x: any) => x.slug === 'mohan-lal').name).toBe('Mohan Lal');
    await http().post(`/v1/admin/pros/${row.id}/status`).set(A()).send({ action: 'approve_edit' }).expect(201);
    expect((await site()).pros.find((x: any) => x.slug === 'mohan-lal').name).toBe('Mohan Lal Saini'); // link unchanged
    // enquiries: free goes to Mere Points only, Pro also to the person
    await lead({ proSlug: 'mohan-lal' }).expect(201);
    expect((await http().get('/v1/me/pro').set(me).expect(200)).body.leads).toHaveLength(0);
    await http().put(`/v1/admin/pros/${row.id}`).set(A()).send(full({ name: 'Mohan Lal Saini', trade: 'painters', plan: 'pro', phone: c.mobile })).expect(200);
    await lead({ proSlug: 'mohan-lal', phone: '9811100002' }).expect(201);
    await lead({ proSlug: 'mohan-lal', phone: '9811100002' }).expect(201); // repeat is merged
    expect((await http().get('/v1/me/pro').set(me).expect(200)).body.leads).toHaveLength(1);
    await lead({ proSlug: 'mohan-lal', phone: '12345' }).expect(400);
    await lead({ proSlug: 'mohan-lal', phone: '9811100003', website: 'spam' }).expect(201);
    expect((await http().get('/v1/admin/pros/leads').set(A()).expect(200)).body).toHaveLength(2);
    await http().delete('/v1/me/pro').set(me).expect(200);
    expect((await site()).pros.find((x: any) => x.slug === 'mohan-lal')).toBeUndefined();
  });

  it('only a verified shop recommends, only its own customers; account deletion erases the profile', async () => {
    const s = await makeShop(admin, { address: { line: '5 Tonk Road', city: 'Jaipur', state: 'Rajasthan', pincode: '302015' } });
    const l = (await http().post(`/v1/admin/seo/listings/from-shop/${s.shopId}`).set(A()).expect(201)).body;
    await http().post(`/v1/admin/seo/listings/${l.id}/status`).set(A()).send({ status: 'published' }).expect(201);
    const c = await makeCustomer({ city: 'Jaipur' });
    await http().put('/v1/me/pro').set(auth(c.token)).send(full({ name: 'Suresh Kumar' })).expect(200);
    const id = (await pg.query(`SELECT id FROM pros WHERE user_id = $1`, [c.userId])).rows[0].id;
    await http().post(`/v1/admin/pros/${id}/status`).set(A()).send({ action: 'approve' }).expect(201);
    await bill(s.owner.token, s.shopId, c.userId, 2000, 'PRO-1').expect(201);
    const O = auth(s.owner.token, s.shopId);
    expect((await http().put(`/v1/shop/pros/${id}`).set(O).send({ recommended: true })).body.code).toBe('NOT_VERIFIED');
    await pg.query('UPDATE seo_listings SET verified_at = now() WHERE id = $1', [l.id]);
    await http().put(`/v1/shop/pros/${id}`).set(O).send({ recommended: true }).expect(200);
    await http().put(`/v1/shop/pros/999999`).set(O).send({ recommended: true }).expect(404);
    expect((await site()).endorsements).toEqual([{ shop: l.slug, pro: 'suresh-kumar', by: 'shop', buys: true }]);
    const { eraseCustomerAccount } = await import('../src/customer/erase');
    const k = await pg.connect();
    try { await eraseCustomerAccount(k, c.userId, {}, 'test'); } finally { k.release(); }
    expect((await pg.query('SELECT 1 FROM pros WHERE id = $1', [id])).rows).toHaveLength(0);
    expect((await site()).endorsements).toHaveLength(0);
  });

  it('bulk upload: a bad row saves nothing; a repeat is skipped', async () => {
    const head = 'name,city,trade,more_trades,areas,phone,experience_years,about,starting_rate,tasks\n';
    const good = 'Imran Khan,Jaipur,Plumbers,,Malviya Nagar,,5,,,Tap repair=₹200\n';
    const bad = (await http().post('/v1/admin/pros/import').set(A()).send({ csv: head + good + 'X,Nowhere,Plumbers,,,,,,,\n', dryRun: false }).expect(201)).body;
    expect(bad).toMatchObject({ failed: 1, created: 0 });
    expect((await http().post('/v1/admin/pros/import').set(A()).send({ csv: head + good, dryRun: false }).expect(201)).body.created).toBe(1);
    expect((await http().post('/v1/admin/pros/import').set(A()).send({ csv: head + good, dryRun: false }).expect(201)).body).toMatchObject({ created: 0, skipped: 1 });
  });
});
