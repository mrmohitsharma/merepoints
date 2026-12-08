import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { Db } from '../db/db.service';
import { E } from '../common/errors';
import { normalizeMobile } from '../common/util';
import { config } from '../config';
import { ShopService } from '../shop/shop.service';

/** Services a shop can tick. Labels in English and Hindi go out with the website data. */
const SEO_SERVICES: Record<string, { en: string; hi: string }> = {
  home_delivery: { en: 'Delivery to home or site', hi: 'घर / साइट पर डिलीवरी' },
  cutting: { en: 'Cutting & sizing', hi: 'कटिंग और साइज़िंग' },
  credit: { en: 'Credit for regular buyers', hi: 'नियमित ग्राहकों को उधार' },
  gst_bill: { en: 'GST bill', hi: 'जीएसटी बिल' },
  upi: { en: 'UPI & card payment', hi: 'यूपीआई और कार्ड भुगतान' },
  bulk_orders: { en: 'Bulk & contractor orders', hi: 'थोक और ठेकेदार ऑर्डर' },
  installation: { en: 'Fitting / installation help', hi: 'फिटिंग / इंस्टॉलेशन में मदद' },
  samples: { en: 'Samples & catalogues', hi: 'सैंपल और कैटलॉग' },
};

/** Materials with a monthly rate page. */
const RATE_MATERIALS = ['cement', 'plywood', 'paint', 'steel'] as const;
const TRADE_TYPES = ['retail', 'wholesale'] as const;

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'shop';

/** Google Place ID from a raw id or a Maps link that carries one (place_id: / query_place_id=). */
function placeIdFrom(s?: string | null): string | null {
  if (!s) return null;
  const t = s.trim();
  if (/^[A-Za-z0-9_-]{20,}$/.test(t)) return t;
  const m = t.match(/(?:place_id[:=]|query_place_id=)([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : null;
}

const opt = (s: z.ZodString) => s.optional().nullable().transform((v) => (v == null || v.trim() === '' ? null : v.trim()));

export const ListingInput = z.object({
  name: z.string().trim().min(2).max(120),
  nameHi: opt(z.string().max(120)),
  slug: opt(z.string().max(90).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, numbers and dashes')),
  status: z.enum(['draft', 'published', 'hidden']).optional(),
  shopId: z.number().int().positive().nullable().optional(),
  citySlug: z.string().min(2),
  areaId: z.number().int().positive().nullable().optional(),
  addressLine: z.string().trim().min(3).max(300),
  landmark: opt(z.string().max(150)),
  pincode: opt(z.string().regex(/^[1-9]\d{5}$/, 'Pincode must be 6 digits')),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  phone: opt(z.string().max(20)),
  categories: z.array(z.string()).min(1, 'Pick at least one category').max(12),
  brandIds: z.array(z.number().int().positive()).max(60).default([]),
  services: z.array(z.string()).max(20).default([]),
  hours: opt(z.string().max(160)),
  bio: opt(z.string().max(3000)),
  bioHi: opt(z.string().max(3000)),
  photos: z.array(z.string().url()).max(10).default([]),
  googlePlaceId: opt(z.string().max(300)),
  googleMapsUrl: opt(z.string().max(1000)),
  sinceYear: z.number().int().min(1900).max(2100).nullable().optional(),
  tradeTypes: z.array(z.enum(TRADE_TYPES)).max(2).optional(),
  mainCategory: opt(z.string().max(20)),
  verified: z.boolean().optional(), // left out = unchanged
});
export type ListingInput = z.infer<typeof ListingInput>;

@Injectable()
export class SeoService {
  constructor(private db: Db, private shops: ShopService) {}

  // ---------------------------------------------------------------- reference data
  async meta() {
    const [cities, areas, categories, brands] = await Promise.all([
      this.db.many('SELECT * FROM seo_cities ORDER BY sort, name'),
      this.db.many(`SELECT a.*, (SELECT count(*)::int FROM seo_listings l WHERE l.area_id = a.id) AS listings FROM seo_areas a ORDER BY city_slug, name`),
      this.db.many('SELECT code, name, name_hi, seo_slug, shops_label, shops_label_hi FROM categories WHERE active ORDER BY sort'),
      this.db.many(`SELECT b.*, (SELECT count(*)::int FROM seo_listings l WHERE b.id = ANY(l.brand_ids)) AS listings FROM brands b ORDER BY sort, name`),
    ]);
    return { cities, areas, categories, brands, services: SEO_SERVICES };
  }

  async saveCity(adminId: number, slug: string, b: { name: string; nameHi: string; state: string; stateHi: string; intro?: string | null; introHi?: string | null; active?: boolean; sort?: number; nearby?: string[]; tier?: 1 | 2 }, create: boolean) {
    if (create && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw E.bad('BAD_SLUG', 'City link: small letters, numbers and dashes');
    // City pages live at merepoints.in/<city>/, next to the site's own pages.
    if (create && ['admin', 'merchant', 'shop', 'hi', 'explore', 'contact', 'terms', 'privacy', 'refunds', 'get-started', 'delete-account', 'brand', 'brands', 'about', 'methodology', 'api', 'sitemap', 'robots', 'expert', 'list-free', 'pro', 'cities'].includes(slug)) {
      throw E.bad('RESERVED', 'That link is used by the website; pick another');
    }
    // State pages live at merepoints.com/<state>/.
    if (create && slug !== slugify(b.state) && (await this.db.many('SELECT DISTINCT state FROM seo_cities')).some((x: any) => slugify(x.state) === slug)) {
      throw E.bad('RESERVED', 'That link is used by a state page; pick another');
    }
    const r = create
      ? await this.db.pool.query(
          `INSERT INTO seo_cities (slug, name, name_hi, state, state_hi, intro, intro_hi, active, sort, tier) VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8,TRUE),COALESCE($9,0),COALESCE($10,2))
           ON CONFLICT (slug) DO NOTHING RETURNING slug`, [slug, b.name, b.nameHi, b.state, b.stateHi, b.intro ?? null, b.introHi ?? null, b.active ?? null, b.sort ?? null, b.tier ?? null])
      : await this.db.pool.query(
          `UPDATE seo_cities SET name = $2, name_hi = $3, state = $4, state_hi = $5, intro = $6, intro_hi = $7, active = COALESCE($8, active), sort = COALESCE($9, sort), tier = COALESCE($10, tier)
            WHERE slug = $1 RETURNING slug`, [slug, b.name, b.nameHi, b.state, b.stateHi, b.intro ?? null, b.introHi ?? null, b.active ?? null, b.sort ?? null, b.tier ?? null]);
    if (!r.rowCount) throw create ? E.conflict('EXISTS', 'That city is already there') : E.notFound('City');
    if (b.nearby) await this.db.pool.query('UPDATE seo_cities SET nearby = ARRAY(SELECT slug FROM seo_cities WHERE slug = ANY($2) AND slug <> $1) WHERE slug = $1', [slug, b.nearby]);
    await this.audit(adminId, create ? 'seo.city.create' : 'seo.city.update', slug, b);
    return { ok: true };
  }

  async saveArea(adminId: number, id: number | null, b: { citySlug: string; name: string; nameHi: string; slug?: string | null; active?: boolean }) {
    const slug = b.slug || slugify(b.name);
    try {
      const r = id
        ? await this.db.pool.query(`UPDATE seo_areas SET name = $2, name_hi = $3, slug = $4, active = COALESCE($5, active) WHERE id = $1 RETURNING *`, [id, b.name, b.nameHi, slug, b.active ?? null])
        : await this.db.pool.query(`INSERT INTO seo_areas (city_slug, slug, name, name_hi, active) VALUES ($1,$2,$3,$4,COALESCE($5,TRUE)) RETURNING *`, [b.citySlug, slug, b.name, b.nameHi, b.active ?? null]);
      if (!r.rowCount) throw E.notFound('Area');
      await this.audit(adminId, id ? 'seo.area.update' : 'seo.area.create', String(r.rows[0].id), b);
      return r.rows[0];
    } catch (e: any) {
      if (e?.code === '23505') throw E.conflict('EXISTS', 'An area with that name is already in this city');
      throw e;
    }
  }

  async saveBrand(adminId: number, id: number | null, b: { name: string; slug?: string | null; categories: string[]; active?: boolean; sort?: number }) {
    const slug = b.slug || slugify(b.name);
    try {
      const r = id
        ? await this.db.pool.query(`UPDATE brands SET name = $2, slug = $3, categories = $4, active = COALESCE($5, active), sort = COALESCE($6, sort) WHERE id = $1 RETURNING *`,
            [id, b.name, slug, b.categories, b.active ?? null, b.sort ?? null])
        : await this.db.pool.query(`INSERT INTO brands (name, slug, categories, active, sort) VALUES ($1,$2,$3,COALESCE($4,TRUE),COALESCE($5,100)) RETURNING *`,
            [b.name, slug, b.categories, b.active ?? null, b.sort ?? null]);
      if (!r.rowCount) throw E.notFound('Brand');
      await this.audit(adminId, id ? 'seo.brand.update' : 'seo.brand.create', String(r.rows[0].id), b);
      return r.rows[0];
    } catch (e: any) {
      if (e?.code === '23505') throw E.conflict('EXISTS', 'A brand with that name is already there');
      throw e;
    }
  }

  async saveCategorySeo(adminId: number, code: string, b: { seoSlug: string; nameHi: string; shopsLabel: string; shopsLabelHi: string }) {
    if (await this.db.one('SELECT 1 AS x FROM trades WHERE slug = $1', [b.seoSlug])) throw E.conflict('EXISTS', 'That link is used by a trade page');
    const r = await this.db.pool.query(
      `UPDATE categories SET seo_slug = $2, name_hi = $3, shops_label = $4, shops_label_hi = $5 WHERE code = $1 RETURNING code`,
      [code, b.seoSlug, b.nameHi, b.shopsLabel, b.shopsLabelHi]).catch((e) => { if (e?.code === '23505') throw E.conflict('EXISTS', 'Another category uses that link'); throw e; });
    if (!r.rowCount) throw E.notFound('Category');
    await this.audit(adminId, 'seo.category.update', code, b);
    return { ok: true };
  }

  async pageText(key: string) {
    return (await this.db.one('SELECT * FROM seo_page_texts WHERE page_key = $1', [key])) ?? { page_key: key, intro: null, intro_hi: null, faq: [] };
  }

  async savePageText(adminId: number, key: string, b: { intro?: string | null; introHi?: string | null; faq?: { q: string; a: string; qHi?: string; aHi?: string }[] }) {
    if (!/^[a-z0-9-]+(\/[a-z0-9-]+){0,3}$/.test(key)) throw E.bad('BAD_KEY', 'Page key looks like jaipur/plywood-shops');
    await this.db.pool.query(
      `INSERT INTO seo_page_texts (page_key, intro, intro_hi, faq) VALUES ($1,$2,$3,$4)
       ON CONFLICT (page_key) DO UPDATE SET intro = EXCLUDED.intro, intro_hi = EXCLUDED.intro_hi, faq = EXCLUDED.faq, updated_at = now()`,
      [key, b.intro ?? null, b.introHi ?? null, JSON.stringify(b.faq ?? [])]);
    await this.audit(adminId, 'seo.page_text', key, { len: (b.intro ?? '').length });
    return this.pageText(key);
  }

  // ---------------------------------------------------------------- listings
  async listListings(f: { city?: string; status?: string; q?: string; member?: string }) {
    const p: unknown[] = [];
    let w = 'TRUE';
    if (f.city) { p.push(f.city); w += ` AND l.city_slug = $${p.length}`; }
    if (f.status) { p.push(f.status); w += ` AND l.status = $${p.length}::listing_status`; }
    if (f.member === 'yes') w += ' AND l.shop_id IS NOT NULL';
    if (f.member === 'no') w += ' AND l.shop_id IS NULL';
    if (f.q) { p.push(`%${f.q.trim()}%`); w += ` AND (l.name ILIKE $${p.length} OR l.address_line ILIKE $${p.length} OR l.slug ILIKE $${p.length})`; }
    return this.db.many(
      `SELECT l.id, l.slug, l.name, l.status, l.city_slug, l.categories, l.shop_id, l.updated_at, l.published_at, l.source,
              a.name AS area_name, (l.bio IS NOT NULL) AS has_bio, (l.bio_hi IS NOT NULL) AS has_bio_hi, cardinality(l.photos) AS photos,
              cardinality(l.brand_ids) AS brands, (l.google_place_id IS NOT NULL) AS has_place_id, s.status AS shop_status
         FROM seo_listings l LEFT JOIN seo_areas a ON a.id = l.area_id LEFT JOIN shops s ON s.id = l.shop_id
        WHERE ${w} ORDER BY l.updated_at DESC LIMIT 1000`, p);
  }

  async getListing(id: number) {
    const l = await this.db.one(
      `SELECT l.*, s.name AS shop_name, s.status AS shop_status FROM seo_listings l LEFT JOIN shops s ON s.id = l.shop_id WHERE l.id = $1`, [id]);
    if (!l) throw E.notFound('Listing');
    return l;
  }

  private async checkRefs(i: ListingInput) {
    const city = await this.db.one('SELECT slug FROM seo_cities WHERE slug = $1', [i.citySlug]);
    if (!city) throw E.bad('BAD_CITY', `Unknown city ${i.citySlug}`);
    if (i.areaId) {
      const a = await this.db.one('SELECT city_slug FROM seo_areas WHERE id = $1', [i.areaId]);
      if (!a || a.city_slug !== i.citySlug) throw E.bad('BAD_AREA', 'That area is not in this city');
    }
    const cats = await this.db.many<{ code: string }>('SELECT code FROM categories WHERE code = ANY($1)', [i.categories]);
    if (cats.length !== new Set(i.categories).size) throw E.bad('BAD_CATEGORY', 'Unknown category');
    if (i.brandIds.length) {
      const n = (await this.db.one('SELECT count(*)::int AS n FROM brands WHERE id = ANY($1)', [i.brandIds])).n;
      if (n !== new Set(i.brandIds).size) throw E.bad('BAD_BRAND', 'Unknown brand');
    }
    const bad = i.services.filter((s) => !SEO_SERVICES[s]);
    if (bad.length) throw E.bad('BAD_SERVICE', `Unknown service ${bad.join(', ')}`);
    if (i.shopId) {
      const s = await this.db.one('SELECT id FROM shops WHERE id = $1', [i.shopId]);
      if (!s) throw E.bad('BAD_SHOP', 'No Mere Points shop with that id');
    }
    if ((i.lat == null) !== (i.lng == null)) throw E.bad('BAD_PIN', 'Give both latitude and longitude, or neither');
  }

  private async uniqueSlug(base: string, exceptId?: number) {
    let slug = base, n = 1;
    while (await this.db.one('SELECT 1 AS x FROM seo_listings WHERE slug = $1 AND id <> $2', [slug, exceptId ?? 0])) slug = `${base}-${++n}`;
    return slug;
  }

  private async slugFor(i: ListingInput, exceptId?: number) {
    if (i.slug) {
      if (await this.db.one('SELECT 1 AS x FROM seo_listings WHERE slug = $1 AND id <> $2', [i.slug, exceptId ?? 0])) throw E.conflict('SLUG_TAKEN', 'Another shop page already uses that link');
      return i.slug;
    }
    const area = i.areaId ? (await this.db.one('SELECT slug FROM seo_areas WHERE id = $1', [i.areaId]))?.slug : null;
    return this.uniqueSlug(slugify([i.name, area ?? i.citySlug].join(' ')), exceptId);
  }

  private row(i: ListingInput) {
    return [
      i.name, i.nameHi ?? null, i.citySlug, i.areaId ?? null, i.addressLine, i.landmark ?? null, i.pincode ?? null, i.lat ?? null, i.lng ?? null,
      i.phone ? normalizeMobile(i.phone) : null, [...new Set(i.categories)], [...new Set(i.brandIds)], [...new Set(i.services)], i.hours ?? null,
      i.bio ?? null, i.bioHi ?? null, i.photos, placeIdFrom(i.googlePlaceId) ?? placeIdFrom(i.googleMapsUrl) ?? i.googlePlaceId ?? null,
      i.googleMapsUrl ?? null, i.sinceYear ?? null, i.shopId ?? null, i.tradeTypes ? [...new Set(i.tradeTypes)] : null, i.verified ?? null,
    ];
  }

  /** The category the shop page lives under: the one picked, else the first listed. */
  private async setMain(id: number, i: ListingInput) {
    const main = i.mainCategory && i.categories.includes(i.mainCategory) ? i.mainCategory : null;
    await this.db.pool.query(
      `UPDATE seo_listings SET main_category = COALESCE($2, CASE WHEN main_category = ANY(categories) THEN main_category END, $3) WHERE id = $1`, [id, main, i.categories[0]]);
  }

  async createListing(adminId: number | null, i: ListingInput, source = 'admin') {
    await this.checkRefs(i);
    const slug = await this.slugFor(i);
    const status = i.status ?? 'draft';
    try {
      const r = await this.db.one(
        `INSERT INTO seo_listings (name, name_hi, city_slug, area_id, address_line, landmark, pincode, lat, lng, phone, categories, brand_ids, services, hours,
                                   bio, bio_hi, photos, google_place_id, google_maps_url, since_year, shop_id, trade_types, verified_at, slug, status, source, published_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,COALESCE($22::text[],'{}'),CASE WHEN $23::boolean THEN now() END,
                 $24,$25::listing_status,$26, CASE WHEN $25 = 'published' THEN now() END)
         RETURNING id, slug`, [...this.row(i), slug, status, source]);
      await this.setMain(r.id, i);
      await this.audit(adminId, 'seo.listing.create', String(r.id), { slug, source });
      return this.getListing(r.id);
    } catch (e: any) {
      if (e?.code === '23505' && String(e?.constraint ?? '').includes('shop_id')) throw E.conflict('SHOP_HAS_PAGE', 'That Mere Points shop already has a public page');
      throw e;
    }
  }

  async updateListing(adminId: number, id: number, i: ListingInput) {
    await this.getListing(id);
    await this.checkRefs(i);
    const slug = await this.slugFor(i, id);
    try {
      await this.db.pool.query(
        `UPDATE seo_listings SET name = $1, name_hi = $2, city_slug = $3, area_id = $4, address_line = $5, landmark = $6, pincode = $7, lat = $8, lng = $9,
                phone = $10, categories = $11, brand_ids = $12, services = $13, hours = $14, bio = $15, bio_hi = $16, photos = $17, google_place_id = $18,
                google_maps_url = $19, since_year = $20, shop_id = $21, trade_types = COALESCE($22::text[], trade_types),
                verified_at = CASE WHEN $23::boolean IS NULL THEN verified_at WHEN $23 THEN COALESCE(verified_at, now()) END,
                slug = $24,
                status = COALESCE($25::listing_status, status),
                published_at = CASE WHEN $25 = 'published' AND status <> 'published' THEN now() ELSE published_at END,
                updated_at = now()
          WHERE id = $26`, [...this.row(i), slug, i.status ?? null, id]);
    } catch (e: any) {
      if (e?.code === '23505' && String(e?.constraint ?? '').includes('shop_id')) throw E.conflict('SHOP_HAS_PAGE', 'That Mere Points shop already has a public page');
      throw e;
    }
    await this.setMain(id, i);
    await this.audit(adminId, 'seo.listing.update', String(id), { slug, status: i.status });
    return this.getListing(id);
  }

  async setStatus(adminId: number, id: number, status: 'draft' | 'published' | 'hidden') {
    const r = await this.db.pool.query(
      `UPDATE seo_listings SET status = $2::listing_status, updated_at = now(), published_at = CASE WHEN $2 = 'published' AND status <> 'published' THEN now() ELSE published_at END
        WHERE id = $1 RETURNING id`, [id, status]);
    if (!r.rowCount) throw E.notFound('Listing');
    await this.audit(adminId, 'seo.listing.status', String(id), { status });
    return this.getListing(id);
  }

  async deleteListing(adminId: number, id: number) {
    await this.db.pool.query('UPDATE shops SET claim_listing_id = NULL WHERE claim_listing_id = $1', [id]);
    const r = await this.db.pool.query('DELETE FROM seo_listings WHERE id = $1 RETURNING slug', [id]);
    if (!r.rowCount) throw E.notFound('Listing');
    await this.audit(adminId, 'seo.listing.delete', String(id), { slug: r.rows[0].slug });
    return { ok: true };
  }

  /** Start a public page from a Mere Points shop's own details (admin then adds bio, brands, photos and publishes). */
  async fromShop(adminId: number, shopId: number) {
    const s = await this.db.one(
      `SELECT s.*, ARRAY(SELECT category FROM shop_categories WHERE shop_id = s.id) AS cats FROM shops s WHERE s.id = $1`, [shopId]);
    if (!s) throw E.notFound('Shop');
    const existing = await this.db.one('SELECT id FROM seo_listings WHERE shop_id = $1', [shopId]);
    if (existing) return this.getListing(existing.id);
    const city = await this.db.one(`SELECT slug FROM seo_cities WHERE lower(name) = lower($1) OR slug = $2`, [String(s.city).trim(), slugify(String(s.city))]);
    if (!city) throw E.bad('CITY_NOT_SET_UP', `Add the city "${s.city}" in SEO → Cities first`);
    return this.createListing(adminId, ListingInput.parse({
      name: s.name, citySlug: city.slug, addressLine: s.address_line, landmark: s.landmark, pincode: s.pincode, lat: s.lat, lng: s.lng,
      phone: s.phone, categories: s.cats.length ? s.cats : ['other'], shopId, photos: s.logo_url ? [s.logo_url] : [],
    }), 'member');
  }

  // ---------------------------------------------------------------- CSV import
  static CSV_COLUMNS = ['name', 'name_hi', 'city', 'area', 'address', 'landmark', 'pincode', 'phone', 'categories', 'brands', 'services', 'hours',
    'area_hi', 'bio', 'bio_hi', 'google_maps_url', 'google_place_id', 'lat', 'lng', 'photos', 'since_year', 'status', 'retail_wholesale', 'verified'];

  /**
   * Rows from a spreadsheet (CSV text). Lists inside a cell are separated by ";" or "|".
   * Categories and services take codes or names; unknown areas and brands are created (reported back) so a field team's sheet goes in as is.
   * dryRun checks everything and saves nothing.
   */
  async importCsv(adminId: number, csv: string, dryRun: boolean) {
    const rows = parseCsv(csv.replace(/^﻿/, ''));
    if (rows.length < 2) throw E.bad('EMPTY', 'The file needs a header row and at least one shop');
    const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
    if (!head.includes('name') || !head.includes('city')) throw E.bad('BAD_HEADER', `Columns needed: ${SeoService.CSV_COLUMNS.join(', ')}`);
    const meta = await this.meta();
    const catBy = new Map<string, string>();
    for (const c of meta.categories) for (const k of [c.code, c.name, c.seo_slug, c.shops_label]) if (k) catBy.set(String(k).toLowerCase(), c.code);
    const svcBy = new Map<string, string>();
    for (const [k, v] of Object.entries(SEO_SERVICES)) for (const n of [k, v.en]) svcBy.set(n.toLowerCase(), k);
    const cityBy = new Map<string, string>();
    for (const c of meta.cities) for (const k of [c.slug, c.name]) cityBy.set(String(k).toLowerCase(), c.slug);
    const areaBy = new Map<string, number>(meta.areas.map((a: any) => [`${a.city_slug}|${String(a.name).toLowerCase()}`, a.id] as [string, number]));
    for (const a of meta.areas) areaBy.set(`${a.city_slug}|${a.slug}`, a.id);
    const brandBy = new Map<string, number>();
    for (const b of meta.brands) for (const k of [b.slug, b.name]) brandBy.set(String(k).toLowerCase(), b.id);

    const list = (v?: string) => (v ?? '').split(/[;|]/).map((x) => x.trim()).filter(Boolean);
    const out: { line: number; name: string; ok: boolean; errors: string[]; slug?: string; id?: number }[] = [];
    const newAreas = new Set<string>(), newBrands = new Set<string>();

    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      if (cells.every((c) => !c.trim())) continue;
      const v: Record<string, string> = {};
      head.forEach((h, k) => { v[h] = (cells[k] ?? '').trim(); });
      const errors: string[] = [];
      const city = cityBy.get((v.city ?? '').toLowerCase());
      if (!city) errors.push(`city "${v.city}" is not set up`);
      const cats = list(v.categories).map((c) => catBy.get(c.toLowerCase()) ?? (errors.push(`unknown category "${c}"`), ''));
      if (!cats.length) errors.push('categories empty');
      const services = list(v.services).map((s) => svcBy.get(s.toLowerCase()) ?? (errors.push(`unknown service "${s}"`), ''));
      let areaId: number | null = null;
      if (v.area && city) {
        const key = `${city}|${v.area.toLowerCase()}`;
        areaId = areaBy.get(key) ?? areaBy.get(`${city}|${slugify(v.area)}`) ?? null;
        if (!areaId) {
          newAreas.add(`${v.area} (${city})`);
          if (!dryRun) {
            const a = await this.saveArea(adminId, null, { citySlug: city, name: v.area, nameHi: v.area_hi || v.area });
            areaId = Number(a.id);
            areaBy.set(key, areaId);
          }
        }
      }
      const brandIds: number[] = [];
      for (const b of list(v.brands)) {
        let id = brandBy.get(b.toLowerCase()) ?? brandBy.get(slugify(b));
        if (!id) {
          newBrands.add(b);
          if (!dryRun) {
            const nb = await this.saveBrand(adminId, null, { name: b, categories: cats.filter(Boolean) });
            id = Number(nb.id);
            brandBy.set(b.toLowerCase(), id);
          }
        }
        if (id) brandIds.push(id);
      }
      const num = (s?: string) => (s ? Number(s) : null);
      const trade = list(v.retail_wholesale).map((t) => t.toLowerCase());
      const input = ListingInput.safeParse({
        name: v.name, nameHi: v.name_hi, citySlug: city ?? '', areaId, addressLine: v.address || v.area || v.city, landmark: v.landmark || undefined, pincode: v.pincode || undefined,
        lat: num(v.lat), lng: num(v.lng), phone: v.phone, categories: cats.filter(Boolean), brandIds, services: services.filter(Boolean), hours: v.hours,
        bio: v.bio, bioHi: v.bio_hi, photos: list(v.photos), googleMapsUrl: v.google_maps_url, googlePlaceId: v.google_place_id,
        sinceYear: num(v.since_year), tradeTypes: trade.length ? trade : undefined, verified: /^(yes|true|1)$/i.test(v.verified ?? ''), status: ['draft', 'published', 'hidden'].includes(v.status) ? v.status : 'draft',
      });
      if (!input.success) errors.push(...input.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
      if (input.success && v.phone) {
        try { normalizeMobile(v.phone); } catch { errors.push(`phone "${v.phone}" is not a mobile number`); }
      }
      if (errors.length || !input.success) { out.push({ line: r + 1, name: v.name, ok: false, errors }); continue; }
      if (dryRun) { out.push({ line: r + 1, name: v.name, ok: true, errors: [] }); continue; }
      try {
        const l = await this.createListing(adminId, input.data, 'csv');
        out.push({ line: r + 1, name: v.name, ok: true, errors: [], slug: l.slug, id: Number(l.id) });
      } catch (e: any) {
        out.push({ line: r + 1, name: v.name, ok: false, errors: [e?.message ?? String(e)] });
      }
    }
    return { dryRun, total: out.length, ok: out.filter((o) => o.ok).length, failed: out.filter((o) => !o.ok).length, newAreas: [...newAreas], newBrands: [...newBrands], rows: out };
  }

  // ---------------------------------------------------------------- material rates (uploaded about once a month)
  static RATE_COLUMNS = ['city', 'material', 'brand', 'spec', 'unit', 'price_min', 'price_max', 'date', 'source'];

  listRates() {
    return this.db.many(
      `SELECT id, city_slug, material, brand, spec, unit, price_min::float AS price_min, price_max::float AS price_max, to_char(as_of, 'YYYY-MM-DD') AS as_of, source
         FROM material_rates ORDER BY as_of DESC, city_slug, material, brand, spec LIMIT 1000`);
  }

  /** One row per price. All rows must be good, otherwise nothing is saved. Uploading a city + material + date again replaces it. */
  async importRates(adminId: number, csv: string, dryRun: boolean) {
    const rows = parseCsv(csv.replace(/^\uFEFF/, ''));
    if (rows.length < 2) throw E.bad('EMPTY', 'The file needs a header row and at least one price');
    const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
    const missing = SeoService.RATE_COLUMNS.filter((c) => c !== 'source' && !head.includes(c));
    if (missing.length) throw E.bad('BAD_HEADER', `Missing columns: ${missing.join(', ')}`);
    const cities = await this.db.many<{ slug: string; name: string }>('SELECT slug, name FROM seo_cities');
    const cityBy = new Map<string, string>();
    for (const c of cities) for (const k of [c.slug, c.name]) cityBy.set(k.toLowerCase(), c.slug);
    const tomorrow = new Date(Date.now() + 36 * 3600e3).toISOString().slice(0, 10);
    const out: { line: number; ok: boolean; errors: string[]; label: string }[] = [];
    const good: unknown[][] = [];
    const seen = new Set<string>();
    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      if (cells.every((c) => !c.trim())) continue;
      const v: Record<string, string> = {};
      head.forEach((h, k) => { v[h] = (cells[k] ?? '').trim(); });
      const errors: string[] = [];
      const city = cityBy.get((v.city ?? '').toLowerCase());
      if (!city) errors.push(`city "${v.city}" is not set up`);
      const material = (v.material ?? '').toLowerCase();
      if (!(RATE_MATERIALS as readonly string[]).includes(material)) errors.push(`material must be one of ${RATE_MATERIALS.join(', ')}`);
      for (const [k, max] of [['brand', 80], ['spec', 80], ['unit', 30]] as const) if (!v[k] || v[k].length > max) errors.push(`${k} is empty or too long`);
      const min = Number(v.price_min), max = Number(v.price_max);
      if (!(min > 0) || !(max >= min) || max > 1e9) errors.push('prices must be numbers, with price_max not below price_min');
      const d = v.date ?? '';
      const real = /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
      if (!real || d > tomorrow) errors.push('date must be YYYY-MM-DD and not in the future');
      if ((v.source ?? '').length > 200) errors.push('source is too long');
      const key = [city, material, v.brand, v.spec, v.unit, d].join('|').toLowerCase();
      if (seen.has(key)) errors.push('same price line appears twice');
      seen.add(key);
      out.push({ line: r + 1, ok: !errors.length, errors, label: [v.city, v.material, v.brand, v.spec].join(' · ') });
      if (!errors.length) good.push([city, material, v.brand, v.spec, v.unit, min, max, d, v.source || null]);
    }
    const failed = out.filter((o) => !o.ok).length;
    const saved = !dryRun && !failed && good.length > 0;
    if (saved) {
      await this.db.tx(async (c) => {
        for (const k of new Set(good.map((g) => `${g[0]}|${g[1]}|${g[7]}`))) await c.query('DELETE FROM material_rates WHERE city_slug = $1 AND material = $2 AND as_of = $3', k.split('|'));
        for (const g of good) await c.query('INSERT INTO material_rates (city_slug, material, brand, spec, unit, price_min, price_max, as_of, source) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', g);
      });
      await this.audit(adminId, 'seo.rates.import', null, { rows: good.length });
    }
    return { dryRun, saved, total: out.length, ok: good.length, failed, rows: out };
  }

  async deleteRate(adminId: number, id: number) {
    const r = await this.db.pool.query('DELETE FROM material_rates WHERE id = $1 RETURNING id', [id]);
    if (!r.rowCount) throw E.notFound('Rate');
    await this.audit(adminId, 'seo.rates.delete', String(id), {});
    return { ok: true };
  }

  // ---------------------------------------------------------------- reviews
  async myReview(customerId: number, shopId: number) {
    const [r, can] = await Promise.all([
      this.db.one('SELECT rating, body, hidden, updated_at FROM shop_reviews WHERE shop_id = $1 AND customer_id = $2', [shopId, customerId]),
      this.canReview(customerId, shopId),
    ]);
    return { canReview: can, review: r ? { rating: r.rating, body: r.body, hidden: r.hidden, updatedAt: r.updated_at } : null };
  }

  private async canReview(customerId: number, shopId: number) {
    return !!(await this.db.one(
      `SELECT 1 AS x FROM bills b JOIN shops s ON s.id = b.shop_id
        WHERE b.shop_id = $1 AND b.customer_id = $2 AND b.reversed_at IS NULL AND s.status = 'approved' LIMIT 1`, [shopId, customerId]));
  }

  async saveReview(customerId: number, shopId: number, b: { rating: number; body?: string | null }) {
    if (!(await this.canReview(customerId, shopId))) throw E.forbidden('NOT_A_BUYER', 'You can review a shop after you buy there and earn points');
    await this.db.pool.query(
      `INSERT INTO shop_reviews (shop_id, customer_id, rating, body) VALUES ($1,$2,$3,$4)
       ON CONFLICT (shop_id, customer_id) DO UPDATE SET rating = EXCLUDED.rating, body = EXCLUDED.body, updated_at = now()`,
      [shopId, customerId, b.rating, b.body?.trim() || null]);
    return this.myReview(customerId, shopId);
  }

  listReviews(f: { hidden?: string; shopId?: number }) {
    const p: unknown[] = [];
    let w = 'TRUE';
    if (f.hidden === 'yes') w += ' AND r.hidden';
    if (f.hidden === 'no') w += ' AND NOT r.hidden';
    if (f.shopId) { p.push(f.shopId); w += ` AND r.shop_id = $${p.length}`; }
    return this.db.many(
      `SELECT r.*, s.name AS shop_name, u.name AS customer_name, u.mobile AS customer_mobile
         FROM shop_reviews r JOIN shops s ON s.id = r.shop_id JOIN users u ON u.id = r.customer_id
        WHERE ${w} ORDER BY r.updated_at DESC LIMIT 500`, p);
  }

  async hideReview(adminId: number, id: number, hidden: boolean, reason?: string) {
    const r = await this.db.pool.query('UPDATE shop_reviews SET hidden = $2, hidden_reason = $3 WHERE id = $1 RETURNING shop_id', [id, hidden, hidden ? reason ?? null : null]);
    if (!r.rowCount) throw E.notFound('Review');
    await this.audit(adminId, hidden ? 'review.hide' : 'review.show', String(id), { reason }, Number(r.rows[0].shop_id));
    return { ok: true };
  }

  // ---------------------------------------------------------------- website data
  /**
   * Everything the static website build needs, in one call: published listings with their city, area, categories, brands,
   * services, member status (points %, reviews) and the hand-written page texts. Only public information goes out:
   * phone numbers only for Mere Points shops.
   */
  async exportForSite() {
    const [cities, areas, categories, brands, texts, listings, reviews, rates] = await Promise.all([
      this.db.many('SELECT slug, name, name_hi, state, state_hi, intro, intro_hi, nearby, tier FROM seo_cities WHERE active ORDER BY sort, name'),
      this.db.many('SELECT id, city_slug, slug, name, name_hi FROM seo_areas WHERE active ORDER BY name'),
      this.db.many('SELECT code, name, name_hi, seo_slug, shops_label, shops_label_hi FROM categories WHERE active AND seo_slug IS NOT NULL ORDER BY sort'),
      this.db.many('SELECT id, slug, name, categories FROM brands WHERE active ORDER BY sort, name'),
      this.db.many('SELECT page_key, intro, intro_hi, faq FROM seo_page_texts'),
      this.db.many(
        `SELECT l.*, s.status = 'approved' AS member, lc.reward_bps, lc.reward_slabs, lc.point_value_paise,
                (SELECT round(avg(rating)::numeric, 1) FROM shop_reviews r WHERE r.shop_id = l.shop_id AND NOT r.hidden) AS rating,
                (SELECT count(*)::int FROM shop_reviews r WHERE r.shop_id = l.shop_id AND NOT r.hidden) AS rating_count,
                (SELECT count(DISTINCT w.customer_id)::int FROM wallets w WHERE w.shop_id = l.shop_id) AS members
           FROM seo_listings l
           JOIN seo_cities c ON c.slug = l.city_slug AND c.active
           LEFT JOIN shops s ON s.id = l.shop_id
           LEFT JOIN loyalty_configs lc ON lc.id = s.current_config_id
          WHERE l.status = 'published' ORDER BY l.name`),
      this.db.many(
        `SELECT r.shop_id, r.rating, r.body, r.updated_at,
                COALESCE(NULLIF(split_part(u.name, ' ', 1), ''), 'Customer') || CASE WHEN split_part(u.name, ' ', 2) <> '' THEN ' ' || left(split_part(u.name, ' ', 2), 1) || '.' ELSE '' END AS who
           FROM shop_reviews r JOIN users u ON u.id = r.customer_id
          WHERE NOT r.hidden AND r.body IS NOT NULL AND r.shop_id IN (SELECT shop_id FROM seo_listings WHERE status = 'published' AND shop_id IS NOT NULL)
          ORDER BY r.updated_at DESC`),
      // Newest upload for each city and material.
      this.db.many(
        `SELECT city_slug, material, brand, spec, unit, price_min::float AS min, price_max::float AS max, to_char(as_of, 'YYYY-MM-DD') AS date, source
           FROM material_rates r
          WHERE as_of = (SELECT max(as_of) FROM material_rates x WHERE x.city_slug = r.city_slug AND x.material = r.material)
          ORDER BY brand, spec`),
    ]);
    // Super Admin switch for the "Today's Rates" module on the website. Off until turned on.
    const ratesOn = (await this.db.one(`SELECT value FROM platform_settings WHERE key = 'todays_rates_enabled'`))?.value === true;
    const areaById = new Map(areas.map((a: any) => [Number(a.id), a]));
    const brandById = new Map(brands.map((b: any) => [Number(b.id), b]));
    const revBy = new Map<number, any[]>();
    for (const r of reviews) {
      const k = Number(r.shop_id);
      if (!revBy.has(k)) revBy.set(k, []);
      if (revBy.get(k)!.length < 6) revBy.get(k)!.push({ who: r.who, rating: r.rating, body: r.body, date: r.updated_at });
    }
    return {
      generatedAt: new Date().toISOString(),
      contactPhone: config.seller.phone,
      services: SEO_SERVICES,
      cities: cities.map((c: any) => ({ slug: c.slug, name: c.name, nameHi: c.name_hi, state: c.state, stateHi: c.state_hi, intro: c.intro, introHi: c.intro_hi, nearby: c.nearby, tier: Number(c.tier) })),
      ratesEnabled: ratesOn,
      rates: (ratesOn ? rates : []).map((r: any) => ({ city: r.city_slug, material: r.material, brand: r.brand, spec: r.spec, unit: r.unit, min: r.min, max: r.max, date: r.date, source: r.source })),
      areas: areas.map((a: any) => ({ id: Number(a.id), city: a.city_slug, slug: a.slug, name: a.name, nameHi: a.name_hi })),
      categories: categories.map((c: any) => ({ code: c.code, slug: c.seo_slug, name: c.name, nameHi: c.name_hi ?? c.name, label: c.shops_label ?? c.name, labelHi: c.shops_label_hi ?? c.shops_label ?? c.name })),
      brands: brands.map((b: any) => ({ id: Number(b.id), slug: b.slug, name: b.name, categories: b.categories })),
      texts: Object.fromEntries(texts.map((t: any) => [t.page_key, { intro: t.intro, introHi: t.intro_hi, faq: t.faq }])),
      listings: listings.map((l: any) => {
        const member = !!l.member;
        const slabs = Array.isArray(l.reward_slabs) ? l.reward_slabs : [];
        const pcts = [l.reward_bps, ...slabs.map((s: any) => s.bps ?? s.rewardBps)].filter((x) => x != null).map((x: number) => x / 100);
        const area = l.area_id ? areaById.get(Number(l.area_id)) : null;
        return {
          slug: l.slug, name: l.name, nameHi: l.name_hi, city: l.city_slug, area: area ? area.slug : null,
          address: l.address_line, landmark: l.landmark, pincode: l.pincode, lat: l.lat, lng: l.lng,
          phone: member ? l.phone : null,
          categories: l.categories, mainCategory: l.categories.includes(l.main_category) ? l.main_category : l.categories[0], brands: (l.brand_ids as number[]).map((id) => brandById.get(Number(id))?.slug).filter(Boolean),
          services: l.services, hours: l.hours, verified: !!l.verified_at, trade: l.trade_types, bio: l.bio, bioHi: l.bio_hi, photos: l.photos,
          googlePlaceId: l.google_place_id, googleMapsUrl: l.google_maps_url, sinceYear: l.since_year,
          member: member ? { rewardPercentMin: pcts.length ? Math.min(...pcts) : null, rewardPercentMax: pcts.length ? Math.max(...pcts) : null, customers: l.members } : null,
          rating: member && l.rating_count ? { value: Number(l.rating), count: l.rating_count } : null,
          reviews: member ? revBy.get(Number(l.shop_id)) ?? [] : [],
          updatedAt: l.updated_at,
        };
      }),
    };
  }

  // ---------------------------------------------------------------- publish
  /** Asks for the website to be rebuilt. The server's publish job (deploy/publish-web.sh) picks the request up. */
  async publish(adminId: number) {
    // A request nobody finished within 30 minutes is closed, so a stopped job cannot block publishing for ever.
    await this.db.pool.query(`UPDATE seo_publishes SET state = 'done', ok = false, message = 'The publish job on the server did not finish this request.'
                               WHERE state <> 'done' AND COALESCE(started_at, created_at) < now() - interval '30 minutes'`);
    const waiting = await this.db.one(`SELECT 1 AS x FROM seo_publishes WHERE state = 'requested'`);
    if (waiting) throw E.conflict('TOO_SOON', 'A publish is already waiting. It starts within a minute.');
    const message = 'Publish requested. New pages are live in about 5–10 minutes.';
    await this.db.pool.query(`INSERT INTO seo_publishes (admin_id, ok, state, message) VALUES ($1, false, 'requested', $2)`, [adminId, message]);
    await this.audit(adminId, 'seo.publish', null, {});
    return { ok: true, message };
  }

  async publishes() {
    const [list, counts] = await Promise.all([
      this.db.many(`SELECT p.*, a.name AS admin_name FROM seo_publishes p LEFT JOIN admin_users a ON a.id = p.admin_id ORDER BY p.id DESC LIMIT 20`),
      this.db.one(`SELECT count(*) FILTER (WHERE status = 'published')::int AS published, count(*) FILTER (WHERE status = 'draft')::int AS drafts,
                          count(*) FILTER (WHERE status = 'published' AND updated_at > COALESCE((SELECT max(created_at) FROM seo_publishes WHERE ok), 'epoch'))::int AS changed_since_publish
                     FROM seo_listings`),
    ]);
    return { publishes: list, ...counts };
  }

  private async audit(adminId: number | null, action: string, target: string | null, data: unknown, shopId: number | null = null) {
    await this.shops.audit(this.db.pool as any, adminId ? ({ admin: adminId } as any) : null, shopId, action, 'seo', target, data);
  }
}

/** Small RFC 4180 CSV reader: quoted fields, "" escapes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
