import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { Db } from '../db/db.service';
import { E } from '../common/errors';
import { normalizeMobile } from '../common/util';
import { ShopService } from '../shop/shop.service';
import { SeoService, parseCsv, slugify } from '../seo/seo.service';

/** What each plan shows on the website. */
const PLAN_LIMITS = { free: { photos: 2, tasks: 3, prices: false }, pro: { photos: 6, tasks: 20, prices: true } };
const proActive = (t = 'p') => `(${t}.plan = 'pro' AND (${t}.pro_until IS NULL OR ${t}.pro_until >= CURRENT_DATE))`;

const text = (max: number) => z.string().max(max).nullable().optional().transform((v) => (v == null || !v.trim() ? null : v.trim()));
/** Free text goes on a public page, so phone numbers are refused there. */
const PHONE_IN_TEXT = /(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}/;
const publicText = (max: number) => text(max).refine((v) => !v || !PHONE_IN_TEXT.test(v), 'Do not write phone numbers here. Customers reach you through Mere Points.');

const Task = z.object({
  name: z.string().trim().min(2).max(80).refine((v) => !PHONE_IN_TEXT.test(v), 'Do not write phone numbers here'),
  price: publicText(60),
});
const Photo = z.object({ url: z.string().url().max(500), w: z.number().int().min(1).max(10000), h: z.number().int().min(1).max(10000) });

export const ProFields = z.object({
  name: z.string().trim().min(2).max(80).refine((v) => !PHONE_IN_TEXT.test(v), 'Do not put a phone number in the name'),
  citySlug: z.string().min(2).max(40),
  trade: z.string().min(2).max(40),
  moreTrades: z.array(z.string().max(40)).max(2).default([]),
  areaIds: z.array(z.number().int().positive()).max(15).default([]),
  experienceYears: z.number().int().min(0).max(70).nullable().optional(),
  about: publicText(1500),
  startingRate: publicText(60),
  tasks: z.array(Task).max(20).default([]),
  photos: z.array(Photo).max(6).default([]),
});
export type ProFields = z.infer<typeof ProFields>;
export const AdminProInput = ProFields.extend({
  phone: text(20), verified: z.boolean().optional(),
  plan: z.enum(['free', 'pro']).optional(), proUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});
export type AdminProInput = z.infer<typeof AdminProInput>;
/** The short website sign-up. Everything else is added by the Mere Points team after calling the person. */
const QUICK_TRADES = ['painters', 'carpenters', 'plumbers', 'electricians', 'building-contractors', 'ac-repair'];
export const QuickInput = z.object({
  name: ProFields.shape.name,
  phone: z.string().trim().min(10).max(20),
  citySlug: z.string().min(2).max(40),
  trade: z.enum(QUICK_TRADES as [string, ...string[]]),
  otherCity: z.string().trim().min(2).max(60).regex(/^[^0-9<>]+$/, 'Type only the city name').optional(), // used when citySlug is "other"
  website: z.string().max(200).optional(), // hidden field: only robots fill it
});
export const CityApproval = z.object({
  typed: z.string().trim().min(2).max(60),
  citySlug: z.string().max(40).optional(), // put them in a city that already exists
  name: z.string().trim().min(2).max(60).optional(), nameHi: z.string().trim().max(60).optional(),
  state: z.string().trim().min(2).max(60).optional(), stateHi: z.string().trim().max(60).optional(),
});
export const LeadInput = z.object({
  kind: z.enum(['lead', 'contact', 'removal']).default('lead'),
  proSlug: z.string().max(90).nullable().optional(),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(40),
  message: text(1000),
  website: z.string().max(200).optional(), // hidden field: only robots fill it
});

@Injectable()
export class ProsService {
  private hits = new Map<string, number[]>();
  constructor(private db: Db, private shops: ShopService, private seo: SeoService) {}

  // ---------------------------------------------------------------- shared
  async options() {
    const [cities, areas, trades] = await Promise.all([
      this.db.many('SELECT slug, name FROM seo_cities WHERE active ORDER BY sort, name'),
      this.db.many('SELECT id, city_slug, name FROM seo_areas WHERE active ORDER BY name'),
      this.db.many('SELECT slug, name, singular FROM trades WHERE active ORDER BY sort'),
    ]);
    return { cities, areas: areas.map((a: any) => ({ id: Number(a.id), city: a.city_slug, name: a.name })), trades };
  }

  async quickOptions() {
    const [cities, trades] = await Promise.all([
      this.db.many('SELECT slug, name FROM seo_cities WHERE active ORDER BY sort, name'),
      this.db.many(
        `SELECT t.slug, t.singular, w.icon FROM trades t JOIN professions w ON w.code = t.work_code
          WHERE t.active AND t.slug = ANY($1) ORDER BY t.sort`, [QUICK_TRADES]),
    ]);
    return { cities, trades };
  }

  /** Anyone can send it, so it only ever creates a "pending" profile. The answer is the same for a number already listed. */
  async quickSignup(ip: string, b: z.infer<typeof QuickInput>) {
    if (b.website) return { ok: true };
    this.limit(`signup:${ip}`, 10, 10 * 60_000);
    this.limit('signup', 60, 60_000);
    const phone = normalizeMobile(b.phone);
    let citySlug = b.citySlug;
    if (citySlug === 'other') {
      if (!b.otherCity) throw E.bad('NO_CITY', 'Type the name of your city');
      const known = await this.db.one('SELECT slug FROM seo_cities WHERE active AND (lower(name) = lower($1) OR slug = $2)', [b.otherCity, slugify(b.otherCity)]);
      if (!known) {
        await this.db.pool.query('INSERT INTO city_requests (city_name, name, phone, trade_slug) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [b.otherCity, b.name, phone, b.trade]);
        return { ok: true };
      }
      citySlug = known.slug;
    }
    await this.addSignup({ name: b.name, citySlug, trade: b.trade, phone });
    return { ok: true };
  }

  private async addSignup(s: { name: string; citySlug: string; trade: string; phone: string }) {
    try {
      await this.insert(ProFields.parse({ name: s.name, citySlug: s.citySlug, trade: s.trade }), { phone: s.phone, source: 'self', status: 'pending' });
    } catch (e: any) {
      if (e?.code !== 'PRO_EXISTS') throw e;
    }
  }

  // ---------------------------------------------------------------- cities people asked for
  /** Typed by contractors at sign-up, or written on a registered shop, and not yet set up as a city. */
  async cityRequests() {
    const [people, shops] = await Promise.all([
      this.db.many('SELECT city_name, name, phone, trade_slug, created_at FROM city_requests ORDER BY id'),
      this.db.many(
        `SELECT trim(s.city) AS city_name, s.name, s.state FROM shops s
          WHERE s.status IN ('pending', 'approved') AND trim(coalesce(s.city, '')) <> ''
            AND NOT EXISTS (SELECT 1 FROM seo_cities c WHERE lower(c.name) = lower(trim(s.city)) OR c.slug = lower(trim(s.city)))
          ORDER BY s.name`),
    ]);
    const map = new Map<string, { city: string; state: string; people: any[]; shops: string[] }>();
    const at = (city: string) => {
      const k = city.toLowerCase();
      if (!map.has(k)) map.set(k, { city, state: '', people: [], shops: [] });
      return map.get(k)!;
    };
    for (const p of people) at(p.city_name).people.push({ name: p.name, phone: p.phone, trade: p.trade_slug });
    for (const s of shops) { const r = at(s.city_name); r.shops.push(s.name); r.state ||= s.state ?? ''; }
    return [...map.values()];
  }

  /** Adds the city (or uses an existing one); waiting contractors become pending profiles there. */
  async approveCity(adminId: number, b: z.infer<typeof CityApproval>) {
    let slug = b.citySlug;
    if (!slug) {
      if (!b.name || !b.state) throw E.bad('CITY_DETAILS', 'Give the city name and state');
      slug = slugify(b.name);
      if (!(await this.db.one('SELECT 1 AS x FROM seo_cities WHERE slug = $1', [slug]))) {
        await this.seo.saveCity(adminId, slug, { name: b.name, nameHi: b.nameHi || b.name, state: b.state, stateHi: b.stateHi || b.state }, true);
      }
    } else if (!(await this.db.one('SELECT 1 AS x FROM seo_cities WHERE slug = $1', [slug]))) throw E.notFound('City');
    const waiting = await this.db.many('SELECT id, name, phone, trade_slug FROM city_requests WHERE lower(city_name) = lower($1)', [b.typed]);
    for (const w of waiting) {
      await this.addSignup({ name: w.name, citySlug: slug, trade: w.trade_slug, phone: w.phone });
      await this.db.pool.query('DELETE FROM city_requests WHERE id = $1', [w.id]);
    }
    await this.audit(adminId, 'pro.city.approve', slug, { typed: b.typed, people: waiting.length });
    return { ok: true, citySlug: slug, added: waiting.length };
  }

  async dismissCity(adminId: number, typed: string) {
    const r = await this.db.pool.query('DELETE FROM city_requests WHERE lower(city_name) = lower($1)', [typed]);
    await this.audit(adminId, 'pro.city.dismiss', typed.slice(0, 40), { people: r.rowCount });
    return { ok: true };
  }

  private async checkRefs(i: ProFields) {
    if (!(await this.db.one('SELECT 1 AS x FROM seo_cities WHERE slug = $1', [i.citySlug]))) throw E.bad('BAD_CITY', `Unknown city ${i.citySlug}`);
    const trades = [...new Set([i.trade, ...i.moreTrades])];
    if (trades.length > 3) throw E.bad('TOO_MANY_TRADES', 'Pick at most 3 trades');
    const n = (await this.db.one('SELECT count(*)::int AS n FROM trades WHERE slug = ANY($1) AND active', [trades])).n;
    if (n !== trades.length) throw E.bad('BAD_TRADE', 'Unknown trade');
    if (i.areaIds.length) {
      const a = (await this.db.one('SELECT count(*)::int AS n FROM seo_areas WHERE id = ANY($1) AND city_slug = $2', [i.areaIds, i.citySlug])).n;
      if (a !== new Set(i.areaIds).size) throw E.bad('BAD_AREA', 'Pick areas of the same city');
    }
    return trades;
  }

  private async newSlug(name: string, city: string) {
    const base = slugify(name) === 'shop' ? `pro-${city}` : slugify(name);
    let slug = base, n = 1;
    while (await this.db.one('SELECT 1 AS x FROM pros WHERE slug = $1', [slug])) slug = `${base}-${++n}`;
    return slug;
  }

  private values(i: ProFields, trades: string[]) {
    return [i.name, i.citySlug, i.trade, trades, [...new Set(i.areaIds)], i.experienceYears ?? null, i.about ?? null, i.startingRate ?? null, JSON.stringify(i.tasks), JSON.stringify(i.photos)];
  }

  private async insert(i: ProFields, extra: { userId?: number | null; phone: string | null; source: string; status: string }) {
    const trades = await this.checkRefs(i);
    const slug = await this.newSlug(i.name, i.citySlug);
    try {
      return await this.db.one(
        `INSERT INTO pros (name, city_slug, trade_slug, trades, area_ids, experience_years, about, starting_rate, tasks, photos, slug, user_id, phone, source, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
        [...this.values(i, trades), slug, extra.userId ?? null, extra.phone, extra.source, extra.status]);
    } catch (e: any) {
      if (e?.code === '23505') throw E.conflict('PRO_EXISTS', 'A profile with this number already exists in this city. Contact Mere Points to link it to your account.');
      throw e;
    }
  }

  private async write(id: number, i: ProFields) {
    const trades = await this.checkRefs(i);
    await this.db.pool.query(
      `UPDATE pros SET name = $1, city_slug = $2, trade_slug = $3, trades = $4, area_ids = $5, experience_years = $6, about = $7, starting_rate = $8,
              tasks = $9, photos = $10, pending_edit = NULL, updated_at = now() WHERE id = $11`, [...this.values(i, trades), id]);
    // Recommendations only count inside one city.
    await this.db.pool.query('DELETE FROM shop_endorsements e USING seo_listings l WHERE e.pro_id = $1 AND l.id = e.listing_id AND l.city_slug <> $2', [id, i.citySlug]);
  }

  // ---------------------------------------------------------------- the person's own profile
  async mine(userId: number) {
    const p = await this.db.one(`SELECT p.*, ${proActive()} AS pro_active FROM pros p WHERE user_id = $1`, [userId]);
    if (!p) return { profile: null, leads: [], leadCount: 0 };
    const leads = await this.db.many('SELECT id, name, phone, message, created_at FROM pro_leads WHERE pro_id = $1 AND for_pro ORDER BY id DESC LIMIT 200', [p.id]);
    const { phone, ...rest } = p;
    return { profile: rest, leads: p.pro_active ? leads : [], leadCount: p.pro_active ? leads.length : 0 };
  }

  /** First save asks for approval. Later changes wait for approval too, while the approved page stays as it is. */
  async saveMine(userId: number, i: ProFields) {
    const u = await this.db.one('SELECT mobile FROM users WHERE id = $1', [userId]);
    const p = await this.db.one('SELECT id, status FROM pros WHERE user_id = $1', [userId]);
    if (!p) {
      // A profile the team already uploaded for this number is not taken over by signing in: Mere Points links it.
      await this.insert(i, { userId, phone: u.mobile, source: 'self', status: 'pending' });
    } else if (p.status === 'approved') {
      await this.checkRefs(i);
      await this.db.pool.query('UPDATE pros SET pending_edit = $2, updated_at = now() WHERE id = $1', [p.id, JSON.stringify(i)]);
    } else {
      await this.write(p.id, i);
      await this.db.pool.query(`UPDATE pros SET status = 'pending', reject_reason = NULL WHERE id = $1`, [p.id]);
    }
    return this.mine(userId);
  }

  async removeMine(userId: number) {
    const r = await this.db.pool.query(`UPDATE pros SET status = 'removed', pending_edit = NULL, updated_at = now() WHERE user_id = $1 RETURNING id`, [userId]);
    if (!r.rowCount) throw E.notFound('Profile');
    await this.db.pool.query('DELETE FROM shop_endorsements WHERE pro_id = $1', [r.rows[0].id]);
    return this.mine(userId);
  }

  // ---------------------------------------------------------------- website forms
  private limit(key: string, max: number, windowMs: number) {
    const now = Date.now();
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= max) throw E.bad('TOO_MANY', 'Too many requests. Please try again later or call Mere Points.');
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 5000) this.hits.clear();
  }

  async createLead(ip: string, b: z.infer<typeof LeadInput>) {
    if (b.website) return { ok: true };
    this.limit(`ip:${ip}`, 8, 10 * 60_000);
    this.limit('all', 120, 60_000);
    // The contact form also takes an email address; the others need a mobile number.
    const phone = b.kind === 'contact' && b.phone.includes('@') ? b.phone.toLowerCase() : normalizeMobile(b.phone);
    let pro: any = null;
    if (b.proSlug) {
      pro = await this.db.one(`SELECT p.id, ${proActive()} AS pro_active FROM pros p WHERE slug = $1 AND status = 'approved'`, [b.proSlug]);
      if (!pro) throw E.notFound('Profile');
    } else if (b.kind === 'lead') throw E.bad('NO_PRO', 'Pick a profile');
    const same = await this.db.one(
      `SELECT 1 AS x FROM pro_leads WHERE phone = $1 AND kind = $2 AND pro_id IS NOT DISTINCT FROM $3 AND created_at > now() - interval '24 hours'`, [phone, b.kind, pro?.id ?? null]);
    if (same) return { ok: true };
    const today = (await this.db.one(`SELECT count(*)::int AS n FROM pro_leads WHERE phone = $1 AND created_at > now() - interval '24 hours'`, [phone])).n;
    if (today >= 5) throw E.bad('TOO_MANY', 'Too many requests from this number today.');
    await this.db.pool.query('INSERT INTO pro_leads (pro_id, kind, name, phone, message, for_pro) VALUES ($1,$2,$3,$4,$5,$6)',
      [pro?.id ?? null, b.kind, b.name, phone, b.message ?? null, b.kind === 'lead' && !!pro?.pro_active]);
    return { ok: true };
  }

  async purgeOldLeads() {
    await this.db.pool.query(`DELETE FROM city_requests WHERE created_at < now() - interval '365 days'`);
    return (await this.db.pool.query(`DELETE FROM pro_leads WHERE created_at < now() - interval '365 days'`)).rowCount ?? 0;
  }

  // ---------------------------------------------------------------- shop recommendations
  private async listingOf(shopId: number) {
    return this.db.one(`SELECT id, city_slug, verified_at, status FROM seo_listings WHERE shop_id = $1`, [shopId]);
  }

  /** The shop's own customers who have an approved profile in the shop's city. */
  async shopPros(shopId: number) {
    const l = await this.listingOf(shopId);
    const canRecommend = !!l?.verified_at && l.status === 'published';
    const pros = l ? await this.db.many(
      `SELECT p.id, p.name, p.trade_slug, t.singular AS trade, (e.pro_id IS NOT NULL) AS recommended, e.added_by
         FROM pros p JOIN trades t ON t.slug = p.trade_slug
         LEFT JOIN shop_endorsements e ON e.pro_id = p.id AND e.listing_id = $1
        WHERE p.status = 'approved' AND p.city_slug = $2
          AND (e.pro_id IS NOT NULL OR EXISTS (SELECT 1 FROM wallets w WHERE w.shop_id = $3 AND w.customer_id = p.user_id))
          AND p.user_id IS DISTINCT FROM (SELECT owner_user_id FROM shops WHERE id = $3)
        ORDER BY p.name`, [l.id, l.city_slug, shopId]) : [];
    return { hasPage: !!l, canRecommend, pros: pros.map((p: any) => ({ ...p, id: Number(p.id) })) };
  }

  async recommend(shopId: number, proId: number, on: boolean) {
    const cur = await this.shopPros(shopId);
    const l = await this.listingOf(shopId);
    if (on && !cur.canRecommend) throw E.bad('NOT_VERIFIED', 'Only shops with a published, verified page can recommend');
    if (!cur.pros.some((p) => p.id === proId)) throw E.notFound('Profile');
    if (on) await this.db.pool.query(`INSERT INTO shop_endorsements (listing_id, pro_id, added_by) VALUES ($1,$2,'shop') ON CONFLICT DO NOTHING`, [l.id, proId]);
    else await this.db.pool.query('DELETE FROM shop_endorsements WHERE listing_id = $1 AND pro_id = $2', [l.id, proId]);
    return this.shopPros(shopId);
  }

  // ---------------------------------------------------------------- Super Admin
  async list(f: { status?: string; city?: string; q?: string }) {
    const p: unknown[] = [];
    let w = 'TRUE';
    if (f.status === 'edits') w += ' AND p.pending_edit IS NOT NULL';
    else if (f.status) { p.push(f.status); w += ` AND p.status = $${p.length}`; }
    if (f.city) { p.push(f.city); w += ` AND p.city_slug = $${p.length}`; }
    if (f.q) { p.push(`%${f.q.trim()}%`); w += ` AND (p.name ILIKE $${p.length} OR p.phone LIKE $${p.length})`; }
    return this.db.many(
      `SELECT p.id, p.slug, p.name, p.city_slug, p.trade_slug, p.status, p.source, p.plan, p.pro_until, ${proActive()} AS pro_active, p.phone,
              (p.verified_at IS NOT NULL) AS verified, (p.pending_edit IS NOT NULL) AS has_edit, p.user_id, p.updated_at,
              (p.about IS NULL AND p.tasks = '[]'::jsonb AND p.photos = '[]'::jsonb) AS needs_details,
              (SELECT count(*)::int FROM pro_leads x WHERE x.pro_id = p.id) AS leads
         FROM pros p WHERE ${w} ORDER BY (p.status = 'pending' OR p.pending_edit IS NOT NULL) DESC, p.updated_at DESC LIMIT 1000`, p);
  }

  async get(id: number) {
    const p = await this.db.one(`SELECT p.*, to_char(p.pro_until, 'YYYY-MM-DD') AS pro_until_date, ${proActive()} AS pro_active FROM pros p WHERE id = $1`, [id]);
    if (!p) throw E.notFound('Profile');
    const endorsements = await this.db.many(
      `SELECT l.id AS listing_id, l.name, e.added_by FROM shop_endorsements e JOIN seo_listings l ON l.id = e.listing_id WHERE e.pro_id = $1 ORDER BY l.name`, [id]);
    const shops = await this.db.many(
      `SELECT id, name FROM seo_listings WHERE city_slug = $1 AND status = 'published' AND verified_at IS NOT NULL ORDER BY name LIMIT 500`, [p.city_slug]);
    return { ...p, endorsements, shops };
  }

  private async setExtras(id: number, i: AdminProInput) {
    try {
      await this.db.pool.query(
        `UPDATE pros SET phone = $2,
                verified_at = CASE WHEN $3::boolean IS NULL THEN verified_at WHEN $3 THEN COALESCE(verified_at, now()) END,
                plan = COALESCE($4, plan), pro_until = $5::date WHERE id = $1`,
        [id, i.phone ? normalizeMobile(i.phone) : null, i.verified ?? null, i.plan ?? null, i.proUntil ?? null]);
    } catch (e: any) {
      if (e?.code === '23505') throw E.conflict('PRO_EXISTS', 'Another profile in this city uses that number');
      throw e;
    }
  }

  async create(adminId: number, i: AdminProInput, source = 'admin') {
    const phone = i.phone ? normalizeMobile(i.phone) : null;
    const p = await this.insert(i, { phone, source, status: 'pending' });
    await this.setExtras(p.id, i);
    await this.audit(adminId, 'pro.create', p.id, { slug: p.slug, source });
    return this.get(p.id);
  }

  async update(adminId: number, id: number, i: AdminProInput) {
    await this.get(id);
    await this.write(id, i);
    await this.setExtras(id, i);
    await this.audit(adminId, 'pro.update', id, { plan: i.plan, verified: i.verified });
    return this.get(id);
  }

  async setStatus(adminId: number, id: number, action: 'approve' | 'reject' | 'remove' | 'approve_edit' | 'reject_edit', reason?: string) {
    const p = await this.get(id);
    if (action === 'approve') {
      await this.db.pool.query(`UPDATE pros SET status = 'approved', reject_reason = NULL, approved_at = COALESCE(approved_at, now()), updated_at = now() WHERE id = $1`, [id]);
    } else if (action === 'reject' || action === 'remove') {
      await this.db.pool.query('UPDATE pros SET status = $2, reject_reason = $3, pending_edit = NULL, updated_at = now() WHERE id = $1', [id, action === 'reject' ? 'rejected' : 'removed', reason ?? null]);
      await this.db.pool.query('DELETE FROM shop_endorsements WHERE pro_id = $1', [id]);
    } else {
      if (!p.pending_edit) throw E.bad('NO_EDIT', 'There is no change waiting');
      if (action === 'approve_edit') await this.write(id, ProFields.parse(p.pending_edit));
      else await this.db.pool.query('UPDATE pros SET pending_edit = NULL, reject_reason = $2 WHERE id = $1', [id, reason ?? null]);
    }
    await this.audit(adminId, `pro.${action}`, id, { reason });
    return this.get(id);
  }

  /** Link an uploaded profile to the person's own account, after the team has confirmed it is them. */
  async link(adminId: number, id: number, mobile: string) {
    const u = await this.db.one('SELECT id FROM users WHERE mobile = $1 AND deleted_at IS NULL', [normalizeMobile(mobile)]);
    if (!u) throw E.notFound('Account with that number');
    try {
      await this.db.pool.query('UPDATE pros SET user_id = $2, updated_at = now() WHERE id = $1', [id, u.id]);
    } catch (e: any) {
      if (e?.code === '23505') throw E.conflict('ALREADY_LINKED', 'That account already has a profile. Remove one of the two first.');
      throw e;
    }
    await this.audit(adminId, 'pro.link', id, { userId: u.id });
    return this.get(id);
  }

  async adminRecommend(adminId: number, id: number, listingId: number, on: boolean) {
    const p = await this.get(id);
    if (on) {
      if (!p.shops.some((s: any) => Number(s.id) === listingId)) throw E.bad('BAD_SHOP', 'Pick a published, verified shop in the same city');
      await this.db.pool.query(`INSERT INTO shop_endorsements (listing_id, pro_id, added_by) VALUES ($1,$2,'admin') ON CONFLICT DO NOTHING`, [listingId, id]);
    } else await this.db.pool.query('DELETE FROM shop_endorsements WHERE listing_id = $1 AND pro_id = $2', [listingId, id]);
    await this.audit(adminId, on ? 'pro.recommend.add' : 'pro.recommend.remove', id, { listingId });
    return this.get(id);
  }

  static CSV_COLUMNS = ['name', 'city', 'trade', 'more_trades', 'areas', 'phone', 'experience_years', 'about', 'starting_rate', 'tasks'];

  /** Bulk upload. Rows arrive as "pending"; approving them is a separate step. A repeated person is skipped, not copied. */
  async importCsv(adminId: number, csv: string, dryRun: boolean) {
    const rows = parseCsv(csv.replace(/^﻿/, ''));
    if (rows.length < 2) throw E.bad('EMPTY', 'The file needs a header row and at least one person');
    const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
    if (!['name', 'city', 'trade'].every((k) => head.includes(k))) throw E.bad('BAD_HEADER', `Columns needed: ${ProsService.CSV_COLUMNS.join(', ')}`);
    const o = await this.options();
    const find = (list: { slug: string; name: string; singular?: string }[], v: string) =>
      list.find((x) => [x.slug, x.name, x.singular].some((k) => k?.toLowerCase() === v.trim().toLowerCase()))?.slug;
    const split = (v?: string) => (v ?? '').split(/[;|]/).map((x) => x.trim()).filter(Boolean);
    const out: { line: number; name: string; ok: boolean; errors: string[]; skipped?: boolean }[] = [];
    const seen = new Set<string>();
    const todo: { i: AdminProInput; at: number }[] = [];
    for (let n = 1; n < rows.length; n++) {
      if (!rows[n].some((c) => c.trim())) continue;
      const r = Object.fromEntries(head.map((h, k) => [h, (rows[n][k] ?? '').trim()]));
      const errors: string[] = [];
      const city = find(o.cities, r.city ?? ''), trade = find(o.trades, r.trade ?? '');
      if (!city) errors.push(`Unknown city "${r.city}"`);
      if (!trade) errors.push(`Unknown trade "${r.trade}"`);
      const more = split(r.more_trades).map((v) => find(o.trades, v) ?? (errors.push(`Unknown trade "${v}"`), ''));
      const areaIds = split(r.areas).map((v) => o.areas.find((a) => a.city === city && a.name.toLowerCase() === v.toLowerCase())?.id ?? (errors.push(`Unknown area "${v}"`), 0));
      const parsed = AdminProInput.safeParse({
        name: r.name, citySlug: city ?? 'x', trade: trade ?? 'x', moreTrades: more.filter(Boolean), areaIds: areaIds.filter(Boolean),
        phone: r.phone || null, experienceYears: r.experience_years ? Number(r.experience_years) : null, about: r.about || null,
        startingRate: r.starting_rate || null,
        // tasks: "Interior painting=₹12/sq. ft.; Putty"
        tasks: split(r.tasks).map((t) => { const [name, price] = t.split('='); return { name: name.trim(), price: price?.trim() ?? null }; }),
      });
      if (!parsed.success) errors.push(...parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`));
      let phone: string | null = null;
      if (r.phone) try { phone = normalizeMobile(r.phone); } catch { errors.push('Phone is not a valid mobile number'); }
      let skipped = false;
      if (!errors.length) {
        const key = phone ? `${city}|${phone}` : `${city}|${trade}|${r.name.toLowerCase()}`;
        const dup = phone
          ? await this.db.one(`SELECT 1 AS x FROM pros WHERE city_slug = $1 AND phone = $2 AND status <> 'removed'`, [city, phone])
          : await this.db.one(`SELECT 1 AS x FROM pros WHERE city_slug = $1 AND trade_slug = $2 AND lower(name) = lower($3)`, [city, trade, r.name]);
        skipped = !!dup || seen.has(key);
        seen.add(key);
        if (!skipped) todo.push({ i: parsed.data!, at: n });
      }
      out.push({ line: n + 1, name: r.name, ok: !errors.length, errors, skipped });
    }
    const failed = out.filter((x) => !x.ok).length;
    let created = 0;
    if (!dryRun && !failed) for (const t of todo) { await this.create(adminId, t.i, 'csv'); created++; }
    return { dryRun, rows: out, failed, ready: todo.length, skipped: out.filter((x) => x.skipped).length, created };
  }

  async leads(f: { kind?: string; status?: string }) {
    const p: unknown[] = [];
    let w = 'TRUE';
    if (f.kind) { p.push(f.kind); w += ` AND x.kind = $${p.length}`; }
    if (f.status) { p.push(f.status); w += ` AND x.status = $${p.length}`; }
    return this.db.many(
      `SELECT x.*, p.name AS pro_name, p.slug AS pro_slug, p.city_slug, p.trade_slug, p.phone AS pro_phone
         FROM pro_leads x LEFT JOIN pros p ON p.id = x.pro_id WHERE ${w} ORDER BY x.id DESC LIMIT 500`, p);
  }

  async setLeadStatus(adminId: number, id: number, status: 'new' | 'contacted' | 'closed') {
    const r = await this.db.pool.query('UPDATE pro_leads SET status = $2 WHERE id = $1 RETURNING id', [id, status]);
    if (!r.rowCount) throw E.notFound('Enquiry');
    await this.audit(adminId, 'pro.lead', id, { status });
    return { ok: true };
  }

  // ---------------------------------------------------------------- website data
  /** Only approved profiles of live accounts, cut to what their plan shows. No phone numbers. */
  async exportForSite() {
    const [trades, pros, ends] = await Promise.all([
      this.db.many('SELECT slug, name, singular, schema_type, shop_category FROM trades WHERE active ORDER BY sort'),
      this.db.many(
        `SELECT p.id, p.slug, p.name, p.city_slug, p.trade_slug, p.trades, p.experience_years, p.about, p.starting_rate, p.tasks, p.photos,
                p.verified_at IS NOT NULL AS verified, ${proActive()} AS pro, p.updated_at,
                ARRAY(SELECT a.slug FROM seo_areas a WHERE a.id = ANY(p.area_ids) AND a.active ORDER BY a.name) AS areas
           FROM pros p JOIN seo_cities c ON c.slug = p.city_slug AND c.active LEFT JOIN users u ON u.id = p.user_id
          WHERE p.status = 'approved' AND u.deleted_at IS NULL AND u.deactivated_at IS NULL
          ORDER BY p.name`),
      this.db.many(
        `SELECT l.slug AS shop, p.slug AS pro, e.added_by,
                EXISTS (SELECT 1 FROM bills b WHERE b.shop_id = l.shop_id AND b.customer_id = p.user_id AND b.reversed_at IS NULL) AS buys
           FROM shop_endorsements e
           JOIN seo_listings l ON l.id = e.listing_id AND l.status = 'published' AND l.verified_at IS NOT NULL
           LEFT JOIN shops s ON s.id = l.shop_id
           JOIN pros p ON p.id = e.pro_id AND p.status = 'approved' AND p.city_slug = l.city_slug
          WHERE s.id IS NULL OR s.status = 'approved'
          ORDER BY e.created_at DESC`),
    ]);
    return {
      trades: trades.map((t: any) => ({ slug: t.slug, name: t.name, singular: t.singular, schema: t.schema_type, shopCategory: t.shop_category })),
      pros: pros.map((p: any) => {
        const lim = PLAN_LIMITS[p.pro ? 'pro' : 'free'];
        return {
          slug: p.slug, name: p.name, city: p.city_slug, trade: p.trade_slug, trades: p.trades, areas: p.areas,
          experienceYears: p.experience_years, about: p.about, startingRate: lim.prices ? p.starting_rate : null,
          tasks: (p.tasks as any[]).slice(0, lim.tasks).map((t) => ({ name: t.name, price: lim.prices ? t.price ?? null : null })),
          photos: (p.photos as any[]).slice(0, lim.photos), verified: p.verified, pro: p.pro, updatedAt: p.updated_at,
        };
      }),
      endorsements: ends.map((e: any) => ({ shop: e.shop, pro: e.pro, by: e.added_by, buys: e.buys })),
    };
  }

  private async audit(adminId: number, action: string, target: number | string, data: unknown) {
    await this.shops.audit(this.db.pool as any, { admin: adminId } as any, null, action, 'pro', String(target), data);
  }
}
