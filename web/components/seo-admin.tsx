'use client';

import { MIN_CONTENT_WORDS, slugOf, wordCount } from '@/lib/place-rules';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, ImagePlus, Rocket, Trash2, Upload, X } from 'lucide-react';
import { Async, Badge, Button, Card, Empty, Field, Input, Modal, Note, PageHeader, Select, Table, Tabs, Textarea, Toggle, useAsync, useToast } from '@/components/ui';
import { adminApi } from '@/lib/api';
import { useAdmin } from '@/lib/admin';
import { uploadPhoto } from '@/lib/upload';
import { ago, dateTime, mobile } from '@/lib/format';

const SITE = 'https://merepoints.com';
const LISTING_STATUS = {
  draft: { label: 'Draft', tone: 'muted' as const },
  published: { label: 'Live', tone: 'ok' as const },
  hidden: { label: 'Hidden', tone: 'bad' as const },
};
const shopUrl = (city: string, category: string, slug: string) => `${SITE}/${city}/${category}/${slug}/`;

function useSeoMeta() {
  return useAsync(() => adminApi.get<any>('admin/seo/meta'));
}

/** Header strip on every SEO page: what changed since the last publish, and the Publish button. */
export function PublishBar() {
  const toast = useToast();
  const { can } = useAdmin();
  const s = useAsync(() => adminApi.get<any>('admin/seo/publishes'));
  const [busy, setBusy] = useState(false);
  const running = !!s.data?.publishes?.[0] && s.data.publishes[0].state !== 'done';
  useEffect(() => { if (!running) return; const t = setInterval(() => s.reload(true), 15000); return () => clearInterval(t); }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
  async function publish() {
    setBusy(true);
    try {
      const r = await adminApi.post<any>('admin/seo/publish', {});
      toast.ok(r.message);
    } catch (e) { toast.error(e); } finally { setBusy(false); s.reload(true); }
  }
  const last = s.data?.publishes?.[0];
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-5 py-3">
      <div className="text-sm">
        <b>{s.data?.published ?? '…'}</b> live shop pages · <b>{s.data?.drafts ?? '…'}</b> drafts
        {s.data?.changed_since_publish ? <> · <span className="font-semibold text-[#7A5000]">{s.data.changed_since_publish} changed since last publish</span></> : null}
        <span className="ml-2 text-muted">{!last ? 'Never published' : last.state === 'requested' ? 'Publish waiting to start' : last.state === 'building' ? 'Publishing now…' : `Last publish ${ago(last.created_at)}${last.ok ? '' : ' (failed)'}`}</span>
      </div>
      {can('owner', 'ops') && <Button busy={busy} onClick={publish}><Rocket size={16} /> Publish website</Button>}
    </div>
  );
}

// ---------------------------------------------------------------- listings
export function ListingsTab() {
  const router = useRouter();
  const { can } = useAdmin();
  const meta = useSeoMeta();
  const [f, setF] = useState({ city: '', status: '', member: '', q: '' });
  const list = useAsync(() => adminApi.get<any[]>('admin/seo/listings', Object.fromEntries(Object.entries(f).filter(([, v]) => v))), [f.city, f.status, f.member, f.q]);
  const cats = useMemo(() => new Map<string, string>((meta.data?.categories ?? []).map((c: any) => [c.code, c.name])), [meta.data]);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="City"><Select value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}><option value="">All</option>{meta.data?.cities.map((c: any) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></Field>
        <Field label="Status"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">All</option><option value="published">Live</option><option value="draft">Draft</option><option value="hidden">Hidden</option></Select></Field>
        <Field label="Shop"><Select value={f.member} onChange={(e) => setF({ ...f, member: e.target.value })}><option value="">All</option><option value="yes">On Mere Points</option><option value="no">Not on Mere Points</option></Select></Field>
        <Field label="Search"><Input placeholder="Name, address, link" defaultValue={f.q} onKeyDown={(e) => e.key === 'Enter' && setF({ ...f, q: (e.target as HTMLInputElement).value })} /></Field>
        <div className="flex-1" />
        {can('owner', 'ops') && <Button onClick={() => router.push('/admin/seo/listing/?id=new')}>+ Add shop page</Button>}
      </div>
      <Async state={list} empty={<Empty title="No shop pages yet" sub="Add one, import a CSV, or open a Mere Points shop and click “Create public page”." />}>
        {(rows) => (
          <Table rows={rows} rowKey={(r) => r.id} onRow={(r) => router.push(`/admin/seo/listing/?id=${r.id}`)} cols={[
            { key: 'n', label: 'Shop', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted">{r.area_name ? `${r.area_name}, ` : ''}{r.city_slug}</div></div> },
            { key: 'c', label: 'Categories', render: (r) => <span className="text-muted">{r.categories.map((c: string) => cats.get(c) ?? c).join(', ')}</span> },
            { key: 'm', label: 'Mere Points', render: (r) => (r.shop_id ? <Badge tone="brand">Member</Badge> : <span className="text-muted">—</span>) },
            { key: 'q', label: 'Filled in', render: (r) => <span className="text-xs text-muted">{[r.has_bio && 'bio', r.has_bio_hi && 'हिंदी', r.brands && `${r.brands} brands`, r.photos && `${r.photos} photos`, r.has_place_id && 'Google'].filter(Boolean).join(' · ') || 'basic only'}</span> },
            { key: 's', label: 'Status', render: (r) => <Badge tone={LISTING_STATUS[r.status as keyof typeof LISTING_STATUS].tone}>{LISTING_STATUS[r.status as keyof typeof LISTING_STATUS].label}</Badge> },
            { key: 'u', label: 'Updated', render: (r) => <span className="text-muted">{ago(r.updated_at)}</span> },
          ]} />
        )}
      </Async>
    </>
  );
}

// ---------------------------------------------------------------- one listing
const blank = { name: '', nameHi: '', slug: '', citySlug: 'jaipur', areaId: '', addressLine: '', landmark: '', pincode: '', lat: '', lng: '', phone: '', categories: [] as string[],
  brandIds: [] as number[], services: [] as string[], tradeTypes: [] as string[], verified: false, hours: '', bio: '', bioHi: '', photos: [] as string[], googlePlaceId: '', googleMapsUrl: '', sinceYear: '', shopId: '', status: 'draft', mainCategory: '' };

function fromRow(l: any) {
  return {
    name: l.name ?? '', nameHi: l.name_hi ?? '', slug: l.slug ?? '', citySlug: l.city_slug, areaId: l.area_id ? String(l.area_id) : '', addressLine: l.address_line ?? '',
    landmark: l.landmark ?? '', pincode: l.pincode ?? '', lat: l.lat != null ? String(l.lat) : '', lng: l.lng != null ? String(l.lng) : '', phone: l.phone ? String(l.phone).replace(/^91/, '') : '',
    tradeTypes: l.trade_types ?? [], verified: !!l.verified_at, categories: l.categories ?? [], brandIds: (l.brand_ids ?? []).map(Number), services: l.services ?? [], hours: l.hours ?? '', bio: l.bio ?? '', bioHi: l.bio_hi ?? '',
    photos: l.photos ?? [], googlePlaceId: l.google_place_id ?? '', googleMapsUrl: l.google_maps_url ?? '', sinceYear: l.since_year ? String(l.since_year) : '',
    shopId: l.shop_id ? String(l.shop_id) : '', status: l.status, mainCategory: l.main_category ?? '',
  };
}

function toBody(f: typeof blank) {
  const n = (s: string) => (s.trim() === '' ? null : Number(s));
  return {
    name: f.name, nameHi: f.nameHi || null, slug: f.slug || null, citySlug: f.citySlug, areaId: n(f.areaId), addressLine: f.addressLine, landmark: f.landmark || null,
    pincode: f.pincode || null, lat: n(f.lat), lng: n(f.lng), phone: f.phone || null, categories: f.categories, brandIds: f.brandIds, services: f.services,
    hours: f.hours || null, bio: f.bio || null, bioHi: f.bioHi || null, photos: f.photos, googlePlaceId: f.googlePlaceId || null, googleMapsUrl: f.googleMapsUrl || null,
    sinceYear: n(f.sinceYear), shopId: n(f.shopId), tradeTypes: f.tradeTypes, verified: f.verified, mainCategory: f.categories.includes(f.mainCategory) ? f.mainCategory : f.categories[0] ?? null,
  };
}

export function ListingEditor({ id }: { id: string }) {
  const isNew = id === 'new';
  const router = useRouter();
  const toast = useToast();
  const { can } = useAdmin();
  const meta = useSeoMeta();
  const [f, setF] = useState<typeof blank | null>(isNew ? { ...blank } : null);
  const [row, setRow] = useState<any>(null);
  const [busy, setBusy] = useState('');
  const loaded = useAsync(async () => {
    if (isNew) return null;
    const l = await adminApi.get<any>(`admin/seo/listings/${id}`);
    setRow(l); setF(fromRow(l));
    return l;
  }, [id]);
  const set = (p: Partial<typeof blank>) => setF((x) => ({ ...(x as typeof blank), ...p }));
  const edit = can('owner', 'ops');

  async function save(status?: string) {
    if (!f) return;
    setBusy(status ?? 'save');
    try {
      const body = { ...toBody(f), ...(status ? { status } : {}) };
      const l = isNew ? await adminApi.post<any>('admin/seo/listings', body) : await adminApi.put<any>(`admin/seo/listings/${id}`, body);
      toast.ok(status === 'published' ? 'Saved and marked live. Press “Publish website” to put it online.' : 'Saved');
      if (isNew) router.replace(`/admin/seo/listing/?id=${l.id}`);
      else { setRow(l); setF(fromRow(l)); }
    } catch (e) { toast.error(e); } finally { setBusy(''); }
  }
  async function remove() {
    if (!confirm('Delete this shop page? This cannot be undone.')) return;
    try { await adminApi.del(`admin/seo/listings/${id}`); toast.ok('Deleted'); router.push('/admin/seo/'); } catch (e) { toast.error(e); }
  }
  async function addPhoto(file?: File) {
    if (!file || !f) return;
    setBusy('photo');
    try { const url = await uploadPhoto('admin', file, 'logo'); set({ photos: [...f.photos, url].slice(0, 10) }); } catch (e) { toast.error(e); } finally { setBusy(''); }
  }

  if (meta.loading || (!isNew && loaded.loading) || !f) return <Async state={isNew ? meta : loaded}>{() => null}</Async>;
  const m = meta.data;
  const areas = m.areas.filter((a: any) => a.city_slug === f.citySlug);
  const brands = m.brands.filter((b: any) => !f.categories.length || b.categories.some((c: string) => f.categories.includes(c)) || f.brandIds.includes(Number(b.id)));
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <>
      <PageHeader title={isNew ? 'New shop page' : f.name}
        sub={row ? <span className="flex flex-wrap items-center gap-2"><Badge tone={LISTING_STATUS[row.status as keyof typeof LISTING_STATUS].tone}>{LISTING_STATUS[row.status as keyof typeof LISTING_STATUS].label}</Badge>
          <a href={shopUrl(row.city_slug, (m.categories.find((c: any) => c.code === (row.main_category ?? row.categories?.[0]))?.seo_slug ?? 'shops'), row.slug)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-brand hover:underline">{shopUrl(row.city_slug, (m.categories.find((c: any) => c.code === (row.main_category ?? row.categories?.[0]))?.seo_slug ?? 'shops'), row.slug).replace('https://', '')}<ExternalLink size={13} /></a>
          {row.shop_id && <Link href={`/admin/shop/?id=${row.shop_id}`} className="text-brand hover:underline">Mere Points shop: {row.shop_name}</Link>}</span> : 'Fill in what you know; it can be completed later. Only “Live” pages go on the website.'}
        actions={edit && <div className="flex flex-wrap gap-2">
          {!isNew && can('owner') && <Button variant="ghost" onClick={remove}><Trash2 size={16} /></Button>}
          {row?.status === 'published' && <Button variant="secondary" busy={busy === 'hidden'} onClick={() => save('hidden')}>Hide</Button>}
          <Button variant="secondary" busy={busy === 'save'} onClick={() => save()}>Save</Button>
          {row?.status !== 'published' && <Button busy={busy === 'published'} onClick={() => save('published')}>Save & make live</Button>}
        </div>} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Shop">
          <div className="space-y-3">
            <Field label="Shop name (English)"><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Shop name in Hindi (optional)"><Input value={f.nameHi} onChange={(e) => set({ nameHi: e.target.value })} placeholder="श्री राम प्लाइवुड" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="City"><Select value={f.citySlug} onChange={(e) => set({ citySlug: e.target.value, areaId: '' })}>{m.cities.map((c: any) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></Field>
              <Field label="Area"><Select value={f.areaId} onChange={(e) => set({ areaId: e.target.value })}><option value="">—</option>{areas.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            </div>
            <Field label="Address"><Input value={f.addressLine} onChange={(e) => set({ addressLine: e.target.value })} placeholder="Shop no., building, road" /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Landmark"><Input value={f.landmark} onChange={(e) => set({ landmark: e.target.value })} /></Field>
              <Field label="Pincode"><Input inputMode="numeric" value={f.pincode} onChange={(e) => set({ pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></Field>
              <Field label="Since (year)"><Input inputMode="numeric" value={f.sinceYear} onChange={(e) => set({ sinceYear: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></Field>
            </div>
            <Field label="Phone" hint={f.shopId ? 'Shown on the page (Mere Points shop).' : 'Not shown on the page until the shop joins Mere Points; used when the owner claims it.'}>
              <Input inputMode="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
            </Field>
            <Field label="Opening hours"><Input value={f.hours} onChange={(e) => set({ hours: e.target.value })} placeholder="Mon–Sat 9:30 am – 8:30 pm, Sunday closed" /></Field>
            <Field label="Mere Points shop ID (if this shop is on Mere Points)"><Input inputMode="numeric" value={f.shopId} onChange={(e) => set({ shopId: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Page link" hint={`${SITE}/shop/${f.citySlug}/${f.slug || 'made-from-name-and-area'}/ · leave empty to make it from the name and area. Changing it later breaks old links.`}>
              <Input value={f.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} />
            </Field>
          </div>
        </Card>

        <Card title="What they sell">
          <p className="mb-2 text-sm font-medium">Categories</p>
          <div className="flex flex-wrap gap-2">
            {m.categories.map((c: any) => (
              <button key={c.code} type="button" onClick={() => set({ categories: toggle(f.categories, c.code) })}
                className={`rounded-full px-3 py-1 text-sm ring-1 ${f.categories.includes(c.code) ? 'bg-brand text-white ring-brand' : 'bg-white ring-line hover:bg-page'}`}>{c.name}</button>
            ))}
          </div>
          {f.categories.length > 1 && <div className="mt-3 max-w-sm"><Field label="Main category" hint="The shop page link sits under it. Changing it changes the link."><Select value={f.categories.includes(f.mainCategory) ? f.mainCategory : f.categories[0]} onChange={(e) => set({ mainCategory: e.target.value })}>{m.categories.filter((c: any) => f.categories.includes(c.code)).map((c: any) => <option key={c.code} value={c.code}>{c.name}</option>)}</Select></Field></div>}
          <p className="mb-2 mt-5 text-sm font-medium">Brands in stock</p>
          <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
            {brands.map((b: any) => (
              <button key={b.id} type="button" onClick={() => set({ brandIds: toggle(f.brandIds, Number(b.id)) })}
                className={`rounded-full px-3 py-1 text-sm ring-1 ${f.brandIds.includes(Number(b.id)) ? 'bg-brand text-white ring-brand' : 'bg-white ring-line hover:bg-page'}`}>{b.name}</button>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">Missing a brand? Add it under Areas & brands.</p>
          <p className="mb-1 mt-5 text-sm font-medium">Sells</p>
          <Toggle label="Retail" sub="Sells to home owners and walk-in buyers" checked={f.tradeTypes.includes('retail')} onChange={() => set({ tradeTypes: toggle(f.tradeTypes, 'retail') })} />
          <Toggle label="Wholesale" sub="Listed on the city's wholesale market pages" checked={f.tradeTypes.includes('wholesale')} onChange={() => set({ tradeTypes: toggle(f.tradeTypes, 'wholesale') })} />
          <p className="mb-1 mt-5 text-sm font-medium">Verification</p>
          <Toggle label="Verified shop" sub="Tick only after you have checked the shop. Shows the Verified badge." checked={f.verified} onChange={(v: boolean) => set({ verified: v })} />
          <p className="mb-1 mt-5 text-sm font-medium">Services</p>
          {Object.entries(m.services).map(([k, v]: [string, any]) => (
            <Toggle key={k} label={v.en} sub={v.hi} checked={f.services.includes(k)} onChange={() => set({ services: toggle(f.services, k) })} />
          ))}
        </Card>

        <Card title="About the shop (shown on the page)" className="lg:col-span-2">
          <Note>Write 2–4 short paragraphs in your own words: what they sell, who buys there, what is special (stock, cutting, delivery, years in business). Every shop's text must be different. If empty, the page shows a short summary made from the details above.</Note>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Field label={`English (${f.bio.length}/3000)`}><Textarea rows={9} value={f.bio} onChange={(e) => set({ bio: e.target.value.slice(0, 3000) })} /></Field>
            <Field label={`हिंदी (${f.bioHi.length}/3000)`}><Textarea rows={9} value={f.bioHi} onChange={(e) => set({ bioHi: e.target.value.slice(0, 3000) })} /></Field>
          </div>
        </Card>

        <Card title="Photos">
          <div className="flex flex-wrap gap-3">
            {f.photos.map((p) => (
              <div key={p} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" className="h-24 w-32 rounded-lg object-cover ring-1 ring-line" />
                <button type="button" onClick={() => set({ photos: f.photos.filter((x) => x !== p) })} className="absolute -right-2 -top-2 rounded-full bg-white p-1 shadow ring-1 ring-line"><X size={12} /></button>
              </div>
            ))}
            {f.photos.length < 10 && (
              <label className="flex h-24 w-32 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-line text-sm text-muted hover:bg-page">
                <ImagePlus size={20} />{busy === 'photo' ? 'Uploading…' : 'Add photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => addPhoto(e.target.files?.[0])} />
              </label>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">Shop front first. JPG/PNG/WebP under 2 MB. Use your own photos, not ones copied from Google.</p>
        </Card>

        <Card title="Location & Google">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Latitude"><Input value={f.lat} onChange={(e) => set({ lat: e.target.value })} placeholder="26.8530" /></Field>
              <Field label="Longitude"><Input value={f.lng} onChange={(e) => set({ lng: e.target.value })} placeholder="75.8047" /></Field>
            </div>
            <Field label="Google Maps link of the shop" hint="Shown as “See on Google Maps”."><Input value={f.googleMapsUrl} onChange={(e) => set({ googleMapsUrl: e.target.value })} /></Field>
            <Field label="Google Place ID" hint={<>For the live Google rating and map. Find it with Google's <a className="text-brand underline" href="https://developers.google.com/maps/documentation/places/web-service/place-id#find-id" target="_blank" rel="noopener">Place ID finder</a> (starts with ChIJ…).</>}>
              <Input value={f.googlePlaceId} onChange={(e) => set({ googlePlaceId: e.target.value })} />
            </Field>
          </div>
        </Card>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- CSV import
const SAMPLE = 'name,name_hi,city,area,area_hi,address,landmark,pincode,phone,categories,brands,services,hours,bio,bio_hi,google_maps_url,google_place_id,lat,lng,photos,since_year,status,retail_wholesale,verified\n'
  + '"Shree Ram Plywood",,Jaipur,Malviya Nagar,मालवीय नगर,"12, Main Market",Near Gaurav Tower,302017,9812345678,plywood;hardware,Century Ply;Greenply;Hettich,cutting;gst_bill;home_delivery,"Mon–Sat 9:30 am – 8:30 pm","Family shop since 1998…",,,,26.8530,75.8047,,1998,draft,retail;wholesale,no\n';

export function ImportTab() {
  const toast = useToast();
  const [csv, setCsv] = useState('');
  const [name, setName] = useState('');
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState('');
  async function run(dryRun: boolean) {
    setBusy(dryRun ? 'check' : 'import');
    try {
      const r = await adminApi.post<any>('admin/seo/import', { csv, dryRun });
      setRes(r);
      if (!dryRun) toast.ok(`${r.ok} shop pages added${r.failed ? `, ${r.failed} rows skipped` : ''}`);
    } catch (e) { toast.error(e); } finally { setBusy(''); }
  }
  return (
    <div className="space-y-5">
      <Card title="Import shops from a spreadsheet">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Download the template, fill one shop per row in Excel or Google Sheets, and save as <b>CSV</b>.</li>
          <li>Lists inside a cell (categories, brands, services, photos) are separated by <b>;</b></li>
          <li>Categories and services take names or codes. New areas and brands are added for you (check their Hindi names after).</li>
          <li>Status: <b>draft</b> (default) or <b>published</b>. Phone numbers of shops not on Mere Points are never shown.</li>
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a className="text-sm font-semibold text-brand hover:underline" download="shop-pages-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`}>Download template</a>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-page">
            <Upload size={16} />{name || 'Choose CSV file'}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { setName(file.name); setCsv(await file.text()); setRes(null); } }} />
          </label>
          <Button variant="secondary" disabled={!csv} busy={busy === 'check'} onClick={() => run(true)}>Check file</Button>
          <Button disabled={!csv || !res?.dryRun || res.ok === 0} busy={busy === 'import'} onClick={() => run(false)}>Import {res?.dryRun ? res.ok : ''} shops</Button>
        </div>
      </Card>
      {res && (
        <Card title={res.dryRun ? `Check: ${res.ok} ready, ${res.failed} with problems` : `Imported ${res.ok}, skipped ${res.failed}`}>
          {(res.newAreas.length > 0 || res.newBrands.length > 0) && <Note tone="amber">{res.dryRun ? 'Will add' : 'Added'} {res.newAreas.length ? <>areas: <b>{res.newAreas.join(', ')}</b></> : null}{res.newAreas.length && res.newBrands.length ? '; ' : ''}{res.newBrands.length ? <>brands: <b>{res.newBrands.join(', ')}</b></> : null}</Note>}
          <div className="mt-3 max-h-96 overflow-y-auto text-sm">
            {res.rows.map((r: any) => (
              <div key={r.line} className="flex gap-3 border-b border-line py-1.5">
                <span className="w-14 shrink-0 text-muted">Row {r.line}</span>
                <span className="w-56 shrink-0 font-medium">{r.name}</span>
                {r.ok ? <span className="text-ok">OK{r.slug ? ` · ${r.slug}` : ''}</span> : <span className="text-bad">{r.errors.join('; ')}</span>}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- monthly material rates
const RATE_SAMPLE = 'city,material,brand,spec,unit,price_min,price_max,date,source\n';

export function RatesTab() {
  const toast = useToast();
  const { can } = useAdmin();
  const list = useAsync(() => adminApi.get<any[]>('admin/seo/rates'));
  const [csv, setCsv] = useState('');
  const [name, setName] = useState('');
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState('');
  async function run(dryRun: boolean) {
    setBusy(dryRun ? 'check' : 'import');
    try {
      const r = await adminApi.post<any>('admin/seo/rates/import', { csv, dryRun });
      setRes(r);
      if (r.saved) { toast.ok(`${r.ok} prices saved. Press “Publish website” to put them online.`); list.reload(true); }
    } catch (e) { toast.error(e); } finally { setBusy(''); }
  }
  async function remove(id: number) {
    if (!confirm('Delete this price?')) return;
    try { await adminApi.del(`admin/seo/rates/${id}`); list.reload(true); } catch (e) { toast.error(e); }
  }
  return (
    <div className="space-y-5">
      <Card title="Upload this month's rates">
        <Note>One row per price. material: <b>cement</b>, <b>plywood</b>, <b>paint</b> or <b>steel</b>. date: YYYY-MM-DD. Write where the price came from in <b>source</b>. A rate page goes to Google only while its newest date is under 45 days old and the page has 3 verified dealers.</Note>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a className="text-sm font-semibold text-brand hover:underline" download="rates-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(RATE_SAMPLE)}`}>Download template</a>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-page">
            <Upload size={16} />{name || 'Choose CSV file'}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { setName(file.name); setCsv(await file.text()); setRes(null); } }} />
          </label>
          <Button variant="secondary" disabled={!csv || !can('owner', 'ops')} busy={busy === 'check'} onClick={() => run(true)}>Check file</Button>
          <Button disabled={!res?.dryRun || res.failed > 0 || res.ok === 0} busy={busy === 'import'} onClick={() => run(false)}>Save prices</Button>
        </div>
        {res && <div className="mt-3 max-h-60 overflow-y-auto text-sm">
          <p className="font-medium">{res.ok} good, {res.failed} with problems{res.failed ? '. Fix the file; nothing is saved until every row is good.' : ''}</p>
          {res.rows.filter((r: any) => !r.ok).map((r: any) => <div key={r.line} className="border-b border-line py-1">Row {r.line}: <span className="text-bad">{r.errors.join('; ')}</span></div>)}
        </div>}
      </Card>
      <Async state={list} empty={<Empty title="No rates uploaded yet" />}>
        {(rows) => (
          <Table rows={rows} rowKey={(r) => r.id} cols={[
            { key: 'd', label: 'Date', render: (r) => r.as_of },
            { key: 'c', label: 'City', render: (r) => r.city_slug },
            { key: 'm', label: 'Material', render: (r) => r.material },
            { key: 'b', label: 'Brand and spec', render: (r) => <div><div className="font-medium">{r.brand}</div><div className="text-xs text-muted">{r.spec}</div></div> },
            { key: 'p', label: 'Price (₹)', render: (r) => <span>{r.price_min} – {r.price_max} <span className="text-muted">{r.unit}</span></span> },
            { key: 's', label: 'Source', render: (r) => <span className="text-muted">{r.source ?? '—'}</span> },
            { key: 'x', label: '', render: (r) => (can('owner', 'ops') ? <Button size="sm" variant="secondary" onClick={() => remove(r.id)}>Delete</Button> : null) },
          ]} />
        )}
      </Async>
    </div>
  );
}

// ---------------------------------------------------------------- areas & brands
export function AreasBrandsTab() {
  const toast = useToast();
  const { can } = useAdmin();
  const meta = useSeoMeta();
  const [city, setCity] = useState('jaipur');
  const [area, setArea] = useState<any>(null);
  const [brand, setBrand] = useState<any>(null);
  async function saveArea() {
    try {
      const b = { citySlug: city, name: area.name, nameHi: area.name_hi, slug: area.slug || null, active: area.active ?? true };
      if (area.id) await adminApi.put(`admin/seo/areas/${area.id}`, b); else await adminApi.post('admin/seo/areas', b);
      toast.ok('Saved'); setArea(null); meta.reload(true);
    } catch (e) { toast.error(e); }
  }
  async function saveBrand() {
    try {
      const b = { name: brand.name, slug: brand.slug || null, categories: brand.categories ?? [], active: brand.active ?? true };
      if (brand.id) await adminApi.put(`admin/seo/brands/${brand.id}`, b); else await adminApi.post('admin/seo/brands', b);
      toast.ok('Saved'); setBrand(null); meta.reload(true);
    } catch (e) { toast.error(e); }
  }
  return (
    <Async state={meta}>
      {(m) => (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Areas" action={<div className="flex gap-2"><Select value={city} onChange={(e) => setCity(e.target.value)}>{m.cities.map((c: any) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select>{can('owner', 'ops') && <Button size="sm" onClick={() => setArea({ name: '', name_hi: '' })}>+ Area</Button>}</div>}>
            <Note>Areas are filters on the city and category pages, and the localities a contractor serves.</Note>
            <div className="mt-3 max-h-[520px] divide-y divide-line overflow-y-auto text-sm">
              {m.areas.filter((a: any) => a.city_slug === city).map((a: any) => (
                <button key={a.id} type="button" onClick={() => can('owner', 'ops') && setArea(a)} className="flex w-full items-center justify-between py-2 text-left hover:bg-page">
                  <span><b>{a.name}</b> <span className="text-muted">{a.name_hi} · /{a.slug}/</span>{!a.active && <Badge tone="bad">off</Badge>}</span><span className="text-muted">{a.listings} shops</span>
                </button>
              ))}
            </div>
          </Card>
          <Card title="Brands" action={can('owner', 'ops') && <Button size="sm" onClick={() => setBrand({ name: '', categories: [] })}>+ Brand</Button>}>
            <Note>A brand page like “Century Ply dealers in Jaipur” goes to Google once it has 3 or more verified shops.</Note>
            <div className="mt-3 max-h-[520px] divide-y divide-line overflow-y-auto text-sm">
              {m.brands.map((b: any) => (
                <button key={b.id} type="button" onClick={() => can('owner', 'ops') && setBrand(b)} className="flex w-full items-center justify-between py-2 text-left hover:bg-page">
                  <span><b>{b.name}</b> <span className="text-muted">{b.categories.join(', ')}</span>{!b.active && <Badge tone="bad">off</Badge>}</span><span className="text-muted">{b.listings} shops</span>
                </button>
              ))}
            </div>
          </Card>
          <Modal open={!!area} onClose={() => setArea(null)} title={area?.id ? 'Edit area' : 'New area'} footer={<Button onClick={saveArea}>Save</Button>}>
            {area && <div className="space-y-3">
              <Field label="Name (English)"><Input value={area.name} onChange={(e) => setArea({ ...area, name: e.target.value })} /></Field>
              <Field label="Name (Hindi)"><Input value={area.name_hi} onChange={(e) => setArea({ ...area, name_hi: e.target.value })} /></Field>
              <Field label="Link" hint="Empty = made from the name. Changing it breaks old links."><Input value={area.slug ?? ''} onChange={(e) => setArea({ ...area, slug: e.target.value })} /></Field>
              {area.id && <Toggle label="Active" checked={area.active !== false} onChange={(v) => setArea({ ...area, active: v })} />}
            </div>}
          </Modal>
          <Modal open={!!brand} onClose={() => setBrand(null)} title={brand?.id ? 'Edit brand' : 'New brand'} footer={<Button onClick={saveBrand}>Save</Button>}>
            {brand && <div className="space-y-3">
              <Field label="Brand name"><Input value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value })} /></Field>
              <Field label="Link" hint="Empty = made from the name."><Input value={brand.slug ?? ''} onChange={(e) => setBrand({ ...brand, slug: e.target.value })} /></Field>
              <p className="text-sm font-medium">Categories</p>
              <div className="flex flex-wrap gap-2">{m.categories.map((c: any) => {
                const on = (brand.categories ?? []).includes(c.code);
                return <button key={c.code} type="button" onClick={() => setBrand({ ...brand, categories: on ? brand.categories.filter((x: string) => x !== c.code) : [...(brand.categories ?? []), c.code] })}
                  className={`rounded-full px-3 py-1 text-sm ring-1 ${on ? 'bg-brand text-white ring-brand' : 'bg-white ring-line'}`}>{c.name}</button>;
              })}</div>
              {brand.id && <Toggle label="Active" checked={brand.active !== false} onChange={(v) => setBrand({ ...brand, active: v })} />}
            </div>}
          </Modal>
        </div>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- cities, categories, page texts
/** The long English text of a city or state page, with a live word count. */
function LongText({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const n = wordCount(value);
  return (
    <Field label="Page content (English), about 800 words" hint="First 120 words show; the rest opens with Read more. Leave a blank line between paragraphs. Start a line with ## for a sub-heading.">
      <Textarea rows={12} value={value} onChange={(e) => onChange(e.target.value)} />
      <p className={`mt-1 text-sm font-semibold ${n >= MIN_CONTENT_WORDS ? 'text-ok' : 'text-bad'}`}>{n} / {MIN_CONTENT_WORDS} words{n >= MIN_CONTENT_WORDS ? '' : ': Google will not index the page yet'}</p>
    </Field>
  );
}

function StatesCard({ cities }: { cities: any[] }) {
  const toast = useToast();
  const [open, setOpen] = useState<any>(null);
  const states = [...new Set<string>(cities.map((c) => c.state))].sort();
  async function load(name: string) {
    const key = slugOf(name);
    if (cities.some((c) => c.slug === key)) return toast.error(new Error(`"${name}" has no separate state page: a city already uses that link.`));
    try { const t = await adminApi.get<any>('admin/seo/page-texts', { key }); setOpen({ key, name, intro: t.intro ?? '', introHi: t.intro_hi, faq: t.faq ?? [] }); } catch (e) { toast.error(e); }
  }
  async function save() {
    try { await adminApi.put('admin/seo/page-texts', { key: open.key, intro: open.intro || null, introHi: open.introHi ?? null, faq: open.faq }); toast.ok('Saved'); setOpen(null); } catch (e) { toast.error(e); }
  }
  return (
    <Card title="State pages">
      {states.map((s) => <button key={s} type="button" onClick={() => load(s)} className="flex w-full justify-between border-b border-line py-2 text-left text-sm hover:bg-page"><b>{s}</b><span className="text-muted">/{slugOf(s)}/</span></button>)}
      <Modal wide open={!!open} onClose={() => setOpen(null)} title={`State: ${open?.name ?? ''}`} footer={<Button onClick={save}>Save</Button>}>
        {open && <LongText value={open.intro} onChange={(intro) => setOpen({ ...open, intro })} />}
      </Modal>
    </Card>
  );
}

export function TextsTab() {
  const toast = useToast();
  const { can } = useAdmin();
  const meta = useSeoMeta();
  const [city, setCity] = useState<any>(null);
  const [cat, setCat] = useState<any>(null);
  const [key, setKey] = useState('jaipur/plywood-shops');
  const [txt, setTxt] = useState<any>(null);
  const pros = useAsync(() => adminApi.get<any>('admin/pros/options'));
  const [pickCity, setPickCity] = useState('jaipur');
  async function loadText(k = key) {
    try { const t = await adminApi.get<any>('admin/seo/page-texts', { key: k.replace(/^\/|\/$/g, '') }); setTxt({ intro: t.intro ?? '', introHi: t.intro_hi ?? '', faq: t.faq ?? [] }); } catch (e) { toast.error(e); }
  }
  async function saveText() {
    try { await adminApi.put('admin/seo/page-texts', { key: key.replace(/^\/|\/$/g, ''), intro: txt.intro || null, introHi: txt.introHi || null, faq: txt.faq.filter((x: any) => x.q && x.a) }); toast.ok('Saved'); } catch (e) { toast.error(e); }
  }
  async function saveCity() {
    const body = { name: city.name.trim(), nameHi: city.name_hi.trim(), state: city.state.trim(), stateHi: city.state_hi.trim(), intro: city.intro || null, introHi: city.intro_hi || null, active: city.active, nearby: city.nearby ?? [], tier: Number(city.tier ?? 2) };
    try {
      if (city.isNew) await adminApi.post('admin/seo/cities', { ...body, slug: city.slug.trim() });
      else await adminApi.put(`admin/seo/cities/${city.slug}`, body);
      toast.ok(city.isNew ? 'City added' : 'Saved'); setCity(null); meta.reload(true);
    } catch (e) { toast.error(e); }
  }
  async function saveCat() {
    try { await adminApi.put(`admin/seo/categories/${cat.code}`, { seoSlug: cat.seo_slug, nameHi: cat.name_hi, shopsLabel: cat.shops_label, shopsLabelHi: cat.shops_label_hi }); toast.ok('Saved'); setCat(null); meta.reload(true); } catch (e) { toast.error(e); }
  }
  return (
    <Async state={meta}>
      {(m) => (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Page intro & FAQ" className="lg:col-span-2">
            <Note>Your own words at the top of a page, before the text made from the shop data. Page key = the page link without the language, e.g. <b>jaipur</b>, <b>jaipur/plywood-shops</b>, <b>jaipur/malviya-nagar/plywood-shops</b>, <b>jaipur/century-ply-dealers</b>.</Note>
            <div className="mt-3 flex gap-2"><Input value={key} onChange={(e) => { setKey(e.target.value); setTxt(null); }} /><Button variant="secondary" onClick={() => loadText()}>Open</Button></div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Or pick a city"><Select value={pickCity} onChange={(e) => setPickCity(e.target.value)}>{m.cities.map((c: any) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></Field>
              <Field label="and a page to write a short introduction for"><Select value="" onChange={(e) => { if (!e.target.value) return; const k = `${pickCity}/${e.target.value}`; setKey(k); setTxt(null); loadText(k); }}>
                <option value="">Choose a page</option>
                <optgroup label="Contractors">{(pros.data?.trades ?? []).map((t: any) => <option key={t.slug} value={t.slug}>{t.name}</option>)}</optgroup>
                <optgroup label="Shop types">{m.categories.filter((c: any) => c.seo_slug).map((c: any) => <option key={c.code} value={c.seo_slug}>{c.shops_label}</option>)}</optgroup>
              </Select></Field>
            </div>
            {txt && <div className="mt-4 space-y-3">
              <div className="grid gap-3 lg:grid-cols-2">
                <Field label="Intro (English)"><Textarea rows={5} value={txt.intro} onChange={(e) => setTxt({ ...txt, intro: e.target.value })} /></Field>
                <Field label="Intro (Hindi)"><Textarea rows={5} value={txt.introHi} onChange={(e) => setTxt({ ...txt, introHi: e.target.value })} /></Field>
              </div>
              {txt.faq.map((q: any, i: number) => (
                <div key={i} className="grid gap-2 rounded-lg border border-line p-3 lg:grid-cols-2">
                  <Input placeholder="Question" value={q.q} onChange={(e) => { const faq = [...txt.faq]; faq[i] = { ...q, q: e.target.value }; setTxt({ ...txt, faq }); }} />
                  <Input placeholder="सवाल (Hindi)" value={q.qHi ?? ''} onChange={(e) => { const faq = [...txt.faq]; faq[i] = { ...q, qHi: e.target.value }; setTxt({ ...txt, faq }); }} />
                  <Textarea rows={2} placeholder="Answer" value={q.a} onChange={(e) => { const faq = [...txt.faq]; faq[i] = { ...q, a: e.target.value }; setTxt({ ...txt, faq }); }} />
                  <Textarea rows={2} placeholder="जवाब (Hindi)" value={q.aHi ?? ''} onChange={(e) => { const faq = [...txt.faq]; faq[i] = { ...q, aHi: e.target.value }; setTxt({ ...txt, faq }); }} />
                  <button type="button" className="text-left text-sm text-bad" onClick={() => setTxt({ ...txt, faq: txt.faq.filter((_: any, j: number) => j !== i) })}>Remove</button>
                </div>
              ))}
              <div className="flex gap-2"><Button variant="secondary" onClick={() => setTxt({ ...txt, faq: [...txt.faq, { q: '', a: '' }] })}>+ Question</Button><Button onClick={saveText}>Save page text</Button></div>
            </div>}
          </Card>
          <Card title="Cities" action={can('owner', 'ops') && <Button size="sm" onClick={() => setCity({ isNew: true, slug: '', name: '', name_hi: '', state: 'Rajasthan', state_hi: 'राजस्थान', intro: '', intro_hi: '', active: false, nearby: [], tier: 2 })}>+ City</Button>}>
            {m.cities.map((c: any) => (
              <button key={c.slug} type="button" onClick={() => setCity(c)} className="flex w-full justify-between border-b border-line py-2 text-left text-sm hover:bg-page">
                <span><b>{c.name}</b> <span className="text-muted">{c.name_hi} · /{c.slug}/</span></span><span className="flex gap-1">{Number(c.tier) === 1 && <Badge>metro</Badge>}{!c.active && <Badge tone="bad">off</Badge>}</span>
              </button>
            ))}
          </Card>
          <StatesCard cities={m.cities} />
          <Card title="Category pages">
            {m.categories.map((c: any) => (
              <button key={c.code} type="button" onClick={() => setCat(c)} className="flex w-full justify-between border-b border-line py-2 text-left text-sm hover:bg-page">
                <span><b>{c.shops_label}</b> <span className="text-muted">{c.shops_label_hi} · /{c.seo_slug}/</span></span>
              </button>
            ))}
          </Card>
          <Modal wide open={!!city} onClose={() => setCity(null)} title={city?.isNew ? 'New city' : `City: ${city?.name ?? ''}`} footer={<Button onClick={saveCity}>{city?.isNew ? 'Add city' : 'Save'}</Button>}>
            {city && <div className="space-y-3">
              {city.isNew && <Field label="Page link (merepoints.in/…/)"><Input placeholder="kishangarh" value={city.slug} onChange={(e) => setCity({ ...city, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></Field>}
              {city.isNew && <Note>The link can't be changed later. Keep the city off until its shops are in, then switch it on and publish.</Note>}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name"><Input value={city.name} onChange={(e) => setCity({ ...city, name: e.target.value })} /></Field>
                <Field label="Name (Hindi)"><Input value={city.name_hi} onChange={(e) => setCity({ ...city, name_hi: e.target.value })} /></Field>
                <Field label="State"><Input value={city.state} onChange={(e) => setCity({ ...city, state: e.target.value })} /></Field>
                <Field label="State (Hindi)"><Input value={city.state_hi} onChange={(e) => setCity({ ...city, state_hi: e.target.value })} /></Field>
              </div>
              <LongText value={city.intro ?? ''} onChange={(intro) => setCity({ ...city, intro })} />
              <Field label="City page intro (Hindi)"><Textarea rows={4} value={city.intro_hi ?? ''} onChange={(e) => setCity({ ...city, intro_hi: e.target.value })} /></Field>
              <Field label="Nearby cities (up to 5)" hint="Linked at the bottom of trade pages. None picked = other cities in the same state.">
                <div className="flex flex-wrap gap-2">{m.cities.filter((x: any) => x.slug !== city.slug).map((x: any) => { const on = (city.nearby ?? []).includes(x.slug); return <button key={x.slug} type="button" onClick={() => setCity({ ...city, nearby: on ? city.nearby.filter((y: string) => y !== x.slug) : [...(city.nearby ?? []), x.slug].slice(0, 5) })} className={`rounded-full px-3 py-1 text-sm ring-1 ${on ? 'bg-brand text-white ring-brand' : 'bg-white ring-line'}`}>{x.name}</button>; })}</div>
              </Field>
              <Field label="City size"><Select value={String(city.tier ?? 2)} onChange={(e) => setCity({ ...city, tier: Number(e.target.value) })}><option value="1">Metro (tier 1)</option><option value="2">Town (tier 2)</option></Select></Field>
              <Toggle label="City pages on the website" checked={city.active} onChange={(v) => setCity({ ...city, active: v })} />
            </div>}
          </Modal>
          <Modal open={!!cat} onClose={() => setCat(null)} title={`Category: ${cat?.name ?? ''}`} footer={<Button onClick={saveCat}>Save</Button>}>
            {cat && <div className="space-y-3">
              <Field label="Page heading word (English)" hint="Used as “Plywood shops in Jaipur”."><Input value={cat.shops_label ?? ''} onChange={(e) => setCat({ ...cat, shops_label: e.target.value })} /></Field>
              <Field label="Page heading word (Hindi)" hint="Used as “जयपुर में प्लाइवुड की दुकानें”."><Input value={cat.shops_label_hi ?? ''} onChange={(e) => setCat({ ...cat, shops_label_hi: e.target.value })} /></Field>
              <Field label="Category name (Hindi)"><Input value={cat.name_hi ?? ''} onChange={(e) => setCat({ ...cat, name_hi: e.target.value })} /></Field>
              <Field label="Link" hint="Changing it breaks old links."><Input value={cat.seo_slug ?? ''} onChange={(e) => setCat({ ...cat, seo_slug: e.target.value })} /></Field>
            </div>}
          </Modal>
        </div>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- reviews
export function ReviewsTab() {
  const toast = useToast();
  const [hidden, setHidden] = useState<'no' | 'yes' | ''>('');
  const list = useAsync(() => adminApi.get<any[]>('admin/seo/reviews', hidden ? { hidden } : {}), [hidden]);
  async function vis(r: any, h: boolean) {
    const reason = h ? prompt('Why hide this review?') ?? undefined : undefined;
    if (h && !reason) return;
    try { await adminApi.post(`admin/seo/reviews/${r.id}/visibility`, { hidden: h, reason }); list.reload(true); } catch (e) { toast.error(e); }
  }
  return (
    <>
      <div className="mb-4"><Tabs value={hidden} onChange={setHidden} items={[{ value: '', label: 'All' }, { value: 'no', label: 'Shown' }, { value: 'yes', label: 'Hidden' }]} /></div>
      <Note>Only customers who bought at the shop (earned points on a bill) can review it, from the app. Hide abusive or fake reviews; don't hide honest bad ones.</Note>
      <div className="mt-4">
        <Async state={list} empty={<Empty title="No reviews yet" />}>
          {(rows) => (
            <Table rows={rows} rowKey={(r) => r.id} cols={[
              { key: 's', label: 'Shop', render: (r) => <Link href={`/admin/shop/?id=${r.shop_id}`} className="font-medium text-brand hover:underline">{r.shop_name}</Link> },
              { key: 'c', label: 'Customer', render: (r) => <div><div>{r.customer_name ?? '—'}</div><div className="text-xs text-muted">{mobile(r.customer_mobile)}</div></div> },
              { key: 'r', label: 'Rating', render: (r) => <b>{'★'.repeat(r.rating)}<span className="text-line">{'★'.repeat(5 - r.rating)}</span></b> },
              { key: 'b', label: 'Review', render: (r) => <span className="text-muted">{r.body ?? '—'}{r.hidden && r.hidden_reason ? <span className="block text-bad">Hidden: {r.hidden_reason}</span> : null}</span> },
              { key: 'd', label: 'Date', render: (r) => <span className="text-muted">{dateTime(r.updated_at)}</span> },
              { key: 'a', label: '', render: (r) => <Button size="sm" variant="secondary" onClick={() => vis(r, !r.hidden)}>{r.hidden ? 'Show' : 'Hide'}</Button> },
            ]} />
          )}
        </Async>
      </div>
    </>
  );
}
