import { auth, bill, boot, http, makeAdmin, makeCustomer, makeShop, pg, shutdown } from './helpers';

let admin: { token: string };
beforeAll(async () => { await boot(); admin = await makeAdmin('owner'); });
afterAll(() => shutdown());
const A = () => auth(admin.token);

describe('SEO library', () => {
  it('reference data is there: Jaipur, Ajmer, areas, category links, brands', async () => {
    const m = (await http().get('/v1/admin/seo/meta').set(A()).expect(200)).body;
    expect(m.cities.map((c: any) => c.slug)).toEqual(['jaipur', 'ajmer']);
    expect(m.areas.filter((a: any) => a.city_slug === 'jaipur').length).toBeGreaterThan(20);
    expect(m.categories.find((c: any) => c.code === 'plywood')).toMatchObject({ seo_slug: 'plywood-shops', shops_label_hi: 'प्लाइवुड की दुकानें' });
    expect(m.brands.find((b: any) => b.slug === 'century-ply')).toBeTruthy();
    expect(m.services.gst_bill.hi).toBe('जीएसटी बिल');
  });

  it('admin adds an unlisted shop, publishes it; export hides its phone and drafts', async () => {
    const m = (await http().get('/v1/admin/seo/meta').set(A()).expect(200)).body;
    const area = m.areas.find((a: any) => a.city_slug === 'jaipur' && a.slug === 'malviya-nagar');
    const century = m.brands.find((b: any) => b.slug === 'century-ply');
    const l = (await http().post('/v1/admin/seo/listings').set(A()).send({
      name: 'Shree Ram Plywood', citySlug: 'jaipur', areaId: area.id, addressLine: '12, Main Market', pincode: '302017', phone: '9812345678',
      categories: ['plywood', 'hardware'], brandIds: [century.id], services: ['cutting', 'gst_bill'], hours: 'Mon–Sat 9:30 am – 8 pm',
      bio: 'Family shop since 1998 selling plywood and fittings.', googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=x&query_place_id=ChIJabcdefghijklmnopqrstu',
    }).expect(201)).body;
    expect(l).toMatchObject({ slug: 'shree-ram-plywood-malviya-nagar', status: 'draft', google_place_id: 'ChIJabcdefghijklmnopqrstu', phone: '919812345678' });
    // same name in same area gets its own link
    const l2 = (await http().post('/v1/admin/seo/listings').set(A()).send({ name: 'Shree Ram Plywood', citySlug: 'jaipur', areaId: area.id, addressLine: 'Other lane', categories: ['plywood'] }).expect(201)).body;
    expect(l2.slug).toBe('shree-ram-plywood-malviya-nagar-2');
    // bad refs refused
    expect((await http().post('/v1/admin/seo/listings').set(A()).send({ name: 'X Shop', citySlug: 'jaipur', addressLine: 'abc', categories: ['nope'] })).body.code).toBe('BAD_CATEGORY');
    const ajmerArea = m.areas.find((a: any) => a.city_slug === 'ajmer');
    expect((await http().post('/v1/admin/seo/listings').set(A()).send({ name: 'X Shop', citySlug: 'jaipur', areaId: ajmerArea.id, addressLine: 'abc', categories: ['plywood'] })).body.code).toBe('BAD_AREA');

    let ex = (await http().get('/v1/public/seo/export').expect(200)).body;
    expect(ex.listings.find((x: any) => x.slug === l.slug)).toBeUndefined(); // draft
    await http().post(`/v1/admin/seo/listings/${l.id}/status`).set(A()).send({ status: 'published' }).expect(201);
    ex = (await http().get('/v1/public/seo/export').expect(200)).body;
    const pub = ex.listings.find((x: any) => x.slug === l.slug);
    expect(pub).toMatchObject({ city: 'jaipur', area: 'malviya-nagar', phone: null, member: null, brands: ['century-ply'], services: ['cutting', 'gst_bill'] });
    expect(ex.categories.find((c: any) => c.code === 'plywood').slug).toBe('plywood-shops');
  });

  it('member shop: page from shop, phone shown, points %, verified reviews only', async () => {
    const s = await makeShop(admin, { address: { line: '5 Tonk Road', city: 'Jaipur', state: 'Rajasthan', pincode: '302015' } });
    const l = (await http().post(`/v1/admin/seo/listings/from-shop/${s.shopId}`).set(A()).expect(201)).body;
    expect(l).toMatchObject({ shop_id: s.shopId, city_slug: 'jaipur', source: 'member' });
    await http().post(`/v1/admin/seo/listings/${l.id}/status`).set(A()).send({ status: 'published' }).expect(201);

    const c = await makeCustomer();
    const me = auth(c.token);
    expect((await http().put(`/v1/me/shops/${s.shopId}/review`).set(me).send({ rating: 5, body: 'Good' })).body.code).toBe('NOT_A_BUYER');
    await bill(s.owner.token, s.shopId, c.userId, 2000, 'SEO-1').expect(201);
    expect((await http().get(`/v1/me/shops/${s.shopId}/review`).set(me).expect(200)).body.canReview).toBe(true);
    await http().put(`/v1/me/shops/${s.shopId}/review`).set(me).send({ rating: 4, body: 'Good stock of Century Ply, fair rates' }).expect(200);
    await pg.query(`UPDATE users SET name = 'Ramesh Kumar' WHERE id = $1`, [c.userId]);

    const ex = (await http().get('/v1/public/seo/export').expect(200)).body;
    const pub = ex.listings.find((x: any) => x.slug === l.slug);
    expect(pub.member).toMatchObject({ rewardPercentMin: 5, rewardPercentMax: 5 });
    expect(pub.rating).toEqual({ value: 4, count: 1 });
    expect(pub.reviews[0]).toMatchObject({ who: 'Ramesh K.', rating: 4 });

    const rv = (await http().get('/v1/admin/seo/reviews').query({ shopId: s.shopId }).set(A()).expect(200)).body[0];
    await http().post(`/v1/admin/seo/reviews/${rv.id}/visibility`).set(A()).send({ hidden: true, reason: 'spam' }).expect(201);
    const ex2 = (await http().get('/v1/public/seo/export').expect(200)).body;
    expect(ex2.listings.find((x: any) => x.slug === l.slug).rating).toBeNull();
  });

  it('CSV import: dry run reports problems, then imports and creates new areas and brands', async () => {
    const csv = [
      'Name,City,Area,Address,Pincode,Phone,Categories,Brands,Services,Hours,Bio,Status',
      '"Gupta Paints, Ajmer",Ajmer,Naya Bazar,"Shop 4, Naya Bazar",305001,9876500001,Paints,Asian Paints;Berger Paints,Delivery to home or site|gst_bill,9 am – 8 pm,"Paint shop with ""tinting"" machine",published',
      'New Area Tiles,Jaipur,Brand New Colony,Plot 9,302020,,tiles,Kajaria;Unknown Tiles Co,,,,',
      'Bad Row,Udaipur,,x,,,plywood,,,,,',
      'Bad Cat,Jaipur,,x,,,steel,,,,,',
    ].join('\n');
    const dry = (await http().post('/v1/admin/seo/import').set(A()).send({ csv, dryRun: true }).expect(201)).body;
    expect(dry).toMatchObject({ total: 4, ok: 2, failed: 2, newAreas: ['Brand New Colony (jaipur)'], newBrands: ['Unknown Tiles Co'] });
    expect(dry.rows[2].errors[0]).toContain('Udaipur');
    expect((await pg.query(`SELECT count(*)::int AS n FROM seo_listings WHERE source = 'csv'`)).rows[0].n).toBe(0);

    const done = (await http().post('/v1/admin/seo/import').set(A()).send({ csv, dryRun: false }).expect(201)).body;
    expect(done).toMatchObject({ ok: 2, failed: 2 });
    const g = (await pg.query(`SELECT * FROM seo_listings WHERE slug = 'gupta-paints-ajmer-naya-bazar'`)).rows[0];
    expect(g).toMatchObject({ status: 'published', services: ['home_delivery', 'gst_bill'], bio: 'Paint shop with "tinting" machine', categories: ['paints'] });
    expect((await pg.query(`SELECT 1 FROM seo_areas WHERE slug = 'brand-new-colony'`)).rowCount).toBe(1);
    expect((await pg.query(`SELECT categories FROM brands WHERE name = 'Unknown Tiles Co'`)).rows[0].categories).toEqual(['tiles']);
  });

  it('CSV import: a row with no pincode or landmark still goes in; new areas take the Hindi name', async () => {
    const csv = 'Name,City,Area,Area_HI,Address,Pincode,Landmark,Categories,Status\nNo Pin Hardware,Ajmer,Bihari Ganj,बिहारी गंज,Bihari Ganj,,,hardware,draft\n';
    const r = (await http().post('/v1/admin/seo/import').set(A()).send({ csv, dryRun: false }).expect(201)).body;
    expect(r).toMatchObject({ ok: 1, failed: 0 });
    // a new area gets the Hindi name from the sheet
    const m = (await http().get('/v1/admin/seo/meta').set(A()).expect(200)).body;
    expect(m.areas.find((a: any) => a.city_slug === 'ajmer' && a.name === 'Bihari Ganj').name_hi).toBe('बिहारी गंज');
  });

  it('claim: a shop registering from a page gets it linked on approval', async () => {
    const l = (await http().post('/v1/admin/seo/listings').set(A()).send({ name: 'Claim Me Hardware', citySlug: 'ajmer', addressLine: 'Kutchery Road', categories: ['hardware'], status: 'published' }).expect(201)).body;
    const s = await makeShop(admin, { claimSlug: l.slug });
    const linked = (await pg.query('SELECT shop_id FROM seo_listings WHERE id = $1', [l.id])).rows[0].shop_id;
    expect(Number(linked)).toBe(s.shopId);
    const d = (await http().get(`/v1/admin/shops/${s.shopId}`).set(A()).expect(200)).body;
    expect(d.publicPage).toMatchObject({ slug: l.slug, claim: false });
  });

  it('page texts, cities, publish queues one request for the server job', async () => {
    await http().put('/v1/admin/seo/page-texts').set(A()).send({ key: 'jaipur/plywood-shops', intro: 'Jaipur plywood market…', faq: [{ q: 'Where to buy plywood?', a: 'Tonk Road and VKI.' }] }).expect(200);
    const ex = (await http().get('/v1/public/seo/export').expect(200)).body;
    expect(ex.texts['jaipur/plywood-shops'].faq).toHaveLength(1);
    expect((await http().put('/v1/admin/seo/page-texts').set(A()).send({ key: '../x', intro: 'a' })).body.code).toBe('BAD_KEY');
    await http().put('/v1/admin/seo/cities/ajmer').set(A()).send({ name: 'Ajmer', nameHi: 'अजमेर', state: 'Rajasthan', stateHi: 'राजस्थान', intro: 'Ajmer intro' }).expect(200);
    const r = await http().post('/v1/admin/seo/publish').set(A());
    expect(r.status).toBe(201);
    expect((await http().get('/v1/admin/seo/publishes').set(A()).expect(200)).body.publishes[0]).toMatchObject({ state: 'requested', ok: false });
    expect((await http().post('/v1/admin/seo/publish').set(A())).body.code).toBe('TOO_SOON');
    const support = await makeAdmin('support');
    expect((await http().post('/v1/admin/seo/listings').set(auth(support.token)).send({})).status).toBe(403);
  });

  it('admin adds a new city with its tier; tier can be changed later and reaches the website data', async () => {
    const body = { slug: 'kishangarh', name: 'Kishangarh', nameHi: 'किशनगढ़', state: 'Rajasthan', stateHi: 'राजस्थान', active: true, tier: 2 };
    await http().post('/v1/admin/seo/cities').set(A()).send(body).expect(201);
    expect((await http().post('/v1/admin/seo/cities').set(A()).send(body)).body.code).toBe('EXISTS');
    expect((await http().post('/v1/admin/seo/cities').set(A()).send({ ...body, slug: 'admin' })).body.code).toBe('RESERVED');
    expect((await http().post('/v1/admin/seo/cities').set(A()).send({ ...body, slug: 'x2', tier: 3 })).status).toBe(400);
    await http().put('/v1/admin/seo/cities/kishangarh').set(A()).send({ name: 'Kishangarh', nameHi: 'किशनगढ़', state: 'Rajasthan', stateHi: 'राजस्थान', tier: 1 }).expect(200);
    const ex = (await http().get('/v1/public/seo/export').expect(200)).body;
    expect(ex.cities.find((c: any) => c.slug === 'kishangarh')).toMatchObject({ name: 'Kishangarh', tier: 1 });
    const support = await makeAdmin('support');
    expect((await http().post('/v1/admin/seo/cities').set(auth(support.token)).send({ ...body, slug: 'beawar' })).status).toBe(403);
  });
});

describe('verified shops, wholesale and monthly rates', () => {
  it('admin ticks verified and wholesale; a later edit that leaves them out keeps them', async () => {
    const body = { name: 'Verified Cement Mart', citySlug: 'jaipur', addressLine: '1 Ring Road', categories: ['cement'], tradeTypes: ['wholesale'], verified: true, status: 'published' };
    const l = (await http().post('/v1/admin/seo/listings').set(A()).send(body).expect(201)).body;
    expect(l.verified_at).toBeTruthy();
    const { tradeTypes, verified, ...rest } = body;
    const kept = (await http().put(`/v1/admin/seo/listings/${l.id}`).set(A()).send(rest).expect(200)).body;
    expect(kept).toMatchObject({ trade_types: ['wholesale'], verified_at: l.verified_at });
    const off = (await http().put(`/v1/admin/seo/listings/${l.id}`).set(A()).send({ ...rest, verified: false }).expect(200)).body;
    expect(off.verified_at).toBeNull();
    const ex = (await http().get('/v1/public/seo/export').expect(200)).body;
    expect(ex.listings.find((x: any) => x.slug === l.slug)).toMatchObject({ verified: false, trade: ['wholesale'] });
    expect(ex.cities.find((c: any) => c.slug === 'jaipur').nearby).toEqual([]);
  });

  it('rates: a bad row saves nothing; the website gets only the newest date', async () => {
    const head = 'city,material,brand,spec,unit,price_min,price_max,date,source\n';
    const row = (d: string, min: number) => `Jaipur,cement,Test Cement,OPC 43,per bag,${min},${min + 20},${d},dealer call\n`;
    const bad = (await http().post('/v1/admin/seo/rates/import').set(A()).send({ csv: head + row('2026-01-05', 380) + 'Jaipur,gold,X,Y,per bag,10,5,2026-02-31,\n', dryRun: false }).expect(201)).body;
    expect(bad).toMatchObject({ saved: false, ok: 1, failed: 1 });
    await http().post('/v1/admin/seo/rates/import').set(A()).send({ csv: head + row('2026-01-05', 380), dryRun: false }).expect(201);
    await http().post('/v1/admin/seo/rates/import').set(A()).send({ csv: head + row('2026-02-05', 390), dryRun: false }).expect(201);
    await http().post('/v1/admin/seo/rates/import').set(A()).send({ csv: head + row('2026-02-05', 395), dryRun: false }).expect(201);
    // The module is off until Super Admin turns it on; nothing about rates reaches the website.
    const off = (await http().get('/v1/public/seo/export').expect(200)).body;
    expect(off).toMatchObject({ ratesEnabled: false, rates: [] });
    await http().put('/v1/admin/settings').set(A()).send({ todaysRatesEnabled: 1 }).expect(200);
    expect((await http().get('/v1/admin/settings').set(A()).expect(200)).body.todaysRates).toBe(true);
    const ex = (await http().get('/v1/public/seo/export').expect(200)).body;
    expect(ex.rates).toHaveLength(1);
    expect(ex.rates[0]).toMatchObject({ city: 'jaipur', material: 'cement', min: 395, max: 415, date: '2026-02-05' });
    expect((await http().get('/v1/admin/seo/rates').set(A()).expect(200)).body).toHaveLength(2);
  });
});
