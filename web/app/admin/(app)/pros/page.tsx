'use client';

import { useState } from 'react';
import { PublishBar } from '@/components/seo-admin';
import { Async, Badge, Button, Card, Empty, Field, Input, Modal, Note, PageHeader, Select, Table, Tabs, Textarea, Toggle, useAsync, useToast } from '@/components/ui';
import { ProFormFields, ProValues, blankPro, fromRow, toBody } from '@/components/pro-form';
import { adminApi, exportRows } from '@/lib/api';
import { useAdmin } from '@/lib/admin';
import { dateTime, mobile } from '@/lib/format';

const TONE = { draft: 'muted', pending: 'amber', approved: 'ok', rejected: 'bad', removed: 'bad' } as const;

function Editor({ id, options, onClose }: { id: number | 'new'; options: any; onClose: () => void }) {
  const toast = useToast();
  const { can } = useAdmin();
  const edit = can('owner', 'ops');
  const [row, setRow] = useState<any>(null);
  const [v, setV] = useState<ProValues>(blankPro);
  const [extra, setExtra] = useState({ phone: '', verified: false, plan: 'free', proUntil: '' });
  const [link, setLink] = useState('');
  const [shop, setShop] = useState('');
  const [busy, setBusy] = useState(false);
  const show = (p: any) => { setRow(p); setV(fromRow(p)); setExtra({ phone: p.phone ?? '', verified: !!p.verified_at, plan: p.plan, proUntil: p.pro_until_date ?? '' }); };
  useAsync(async () => { if (id !== 'new') show(await adminApi.get(`admin/pros/${id}`)); return true; }, [id]);
  async function run(f: () => Promise<any>, msg: string) {
    setBusy(true);
    try { show(await f()); toast.ok(msg); } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  const save = () => run(() => {
    const body = { ...toBody(v), phone: extra.phone || null, verified: extra.verified, plan: extra.plan, proUntil: extra.proUntil || null };
    return row ? adminApi.put(`admin/pros/${row.id}`, body) : adminApi.post('admin/pros', body);
  }, 'Saved');
  const status = (action: string) => {
    const reason = action.startsWith('reject') || action === 'remove' ? prompt('Reason (kept on record)') ?? undefined : undefined;
    if ((action.startsWith('reject') || action === 'remove') && reason === undefined) return;
    run(() => adminApi.post(`admin/pros/${row.id}/status`, { action, reason }), 'Done');
  };
  return (
    <Modal wide open onClose={onClose} title={row ? row.name : 'New profile'} footer={edit && <div className="flex flex-wrap gap-2">
      {row?.pending_edit && <><Button variant="amber" busy={busy} onClick={() => status('approve_edit')}>Approve their change</Button><Button variant="secondary" onClick={() => status('reject_edit')}>Reject change</Button></>}
      {row && row.status !== 'approved' && <Button variant="amber" busy={busy} onClick={() => status('approve')}>Approve</Button>}
      {row?.status === 'pending' && <Button variant="secondary" onClick={() => status('reject')}>Reject</Button>}
      {row?.status === 'approved' && <Button variant="danger" onClick={() => status('remove')}>Remove from website</Button>}
      <Button busy={busy} onClick={save}>Save</Button>
    </div>}>
      <div className="space-y-4">
        {row && <p className="text-sm"><Badge tone={TONE[row.status as keyof typeof TONE]}>{row.status}</Badge> <span className="text-muted">/{row.city_slug}/{row.trade_slug}/{row.slug}/ · source: {row.source}{row.user_id ? ' · linked to an account' : ''}</span></p>}
        {row?.source === 'self' && row.status === 'pending' && <Note tone="amber">They registered with only name, number, city and work. Call them, add the details below, tick Verified if you checked, then Save and Approve.</Note>}
        {row?.pending_edit && <Note tone="amber">The person changed their profile. The fields below show the new version; the website keeps the old one until you approve. Saving here also replaces it.</Note>}
        <ProFormFields v={v} set={(p) => setV((x) => ({ ...x, ...p }))} options={options} portal="admin" />
        <Card title="Mere Points only">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Their mobile (never shown on the website)"><Input value={extra.phone} onChange={(e) => setExtra({ ...extra, phone: e.target.value })} /></Field>
            <Field label="Plan" hint="Free at launch: grant Pro by hand."><Select value={extra.plan} onChange={(e) => setExtra({ ...extra, plan: e.target.value })}><option value="free">Free</option><option value="pro">Pro</option></Select></Field>
            <Field label="Pro ends on" hint="Empty = no end date"><Input type="date" value={extra.proUntil} onChange={(e) => setExtra({ ...extra, proUntil: e.target.value })} /></Field>
          </div>
          <div className="mt-3"><Toggle label="Verified" sub="Tick only after checking their phone, identity and city. Payment never gives this." checked={extra.verified} onChange={(x) => setExtra({ ...extra, verified: x })} /></div>
        </Card>
        {row && edit && <Card title="Link to their own account">
          <div className="flex gap-2"><Input placeholder="Mobile number of their Mere Points account" value={link} onChange={(e) => setLink(e.target.value)} /><Button variant="secondary" onClick={() => run(() => adminApi.post(`admin/pros/${row.id}/link`, { mobile: link }), 'Linked')}>Link</Button></div>
        </Card>}
        {row?.status === 'approved' && <Card title="Recommended by shops">
          {row.endorsements.map((e: any) => <div key={e.listing_id} className="flex justify-between border-b border-line py-1.5 text-sm"><span>{e.name} <span className="text-muted">({e.added_by === 'shop' ? 'by the shop' : 'added by Mere Points'})</span></span>{edit && <button type="button" className="text-bad" onClick={() => run(() => adminApi.post(`admin/pros/${row.id}/recommendations`, { listingId: Number(e.listing_id), recommended: false }), 'Removed')}>Remove</button>}</div>)}
          {edit && <div className="mt-3 flex gap-2"><Select value={shop} onChange={(e) => setShop(e.target.value)}><option value="">Verified shop in the same city…</option>{row.shops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select><Button variant="secondary" disabled={!shop} onClick={() => run(() => adminApi.post(`admin/pros/${row.id}/recommendations`, { listingId: Number(shop), recommended: true }), 'Added')}>Add</Button></div>}
        </Card>}
      </div>
    </Modal>
  );
}

function Profiles({ options }: { options: any }) {
  const { can } = useAdmin();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<number | 'new' | null>(null);
  const list = useAsync(() => adminApi.get<any[]>('admin/pros', { status, q }), [status, q]);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={status} onChange={setStatus} items={[{ value: '', label: 'All' }, { value: 'pending', label: 'To approve' }, { value: 'edits', label: 'Changes waiting' }, { value: 'approved', label: 'Live' }]} />
        <div className="flex gap-2"><Input placeholder="Search name or mobile" value={q} onChange={(e) => setQ(e.target.value)} />{can('owner', 'ops') && <Button onClick={() => setOpen('new')}>+ Profile</Button>}</div>
      </div>
      <Async state={list} empty={<Empty title="No profiles yet" sub="Add one, or use Bulk upload." />}>
        {(rows) => <Table rows={rows} rowKey={(r) => r.id} onRow={(r) => setOpen(Number(r.id))} cols={[
          { key: 'n', label: 'Name', render: (r) => <div><b>{r.name}</b><div className="text-xs text-muted">{r.phone ? mobile(r.phone) : 'no phone'}</div></div> },
          { key: 'c', label: 'City / trade', render: (r) => <span className="text-muted">{r.city_slug} · {r.trade_slug}</span> },
          { key: 's', label: 'Status', render: (r) => <span className="flex flex-wrap gap-1"><Badge tone={TONE[r.status as keyof typeof TONE]}>{r.status}</Badge>{r.has_edit && <Badge tone="amber">change waiting</Badge>}{r.verified && <Badge tone="ok">verified</Badge>}{r.pro_active && <Badge tone="amber">Pro</Badge>}{r.needs_details && <Badge tone="brand">add details</Badge>}</span> },
          { key: 'l', label: 'Enquiries', render: (r) => r.leads },
        ]} />}
      </Async>
      {open !== null && <Editor id={open} options={options} onClose={() => { setOpen(null); list.reload(true); }} />}
    </>
  );
}

const SAMPLE = 'name,city,trade,more_trades,areas,phone,experience_years,about,starting_rate,tasks\nRamesh Sharma,Jaipur,Painters,Waterproofing Contractors,Malviya Nagar;Mansarovar,,8,Interior and exterior painting,,Interior painting=₹12 per sq. ft.;Wall putty\n';

function Bulk() {
  const toast = useToast();
  const [csv, setCsv] = useState('');
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  async function run(dryRun: boolean) {
    setBusy(true);
    try { const r = await adminApi.post<any>('admin/pros/import', { csv, dryRun }); setRes(r); if (!dryRun && !r.failed) toast.ok(`${r.created} profiles added`); } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  return (
    <Card title="Bulk upload">
      <Note>Phone is optional and never shown on the website. Lists inside a cell are separated by <b>;</b> and a job price is written as <b>Job=price</b>. Rows arrive as <b>To approve</b>; a person already listed is skipped.</Note>
      <div className="mt-3 flex gap-2">
        <Button variant="secondary" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + SAMPLE], { type: 'text/csv' })); a.download = 'pros-template.csv'; a.click(); }}>Download template</Button>
        <input type="file" accept=".csv,text/csv" className="text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCsv(await f.text()); setRes(null); } }} />
      </div>
      <div className="mt-3"><Textarea rows={8} value={csv} onChange={(e) => { setCsv(e.target.value); setRes(null); }} placeholder="Or paste the CSV here" /></div>
      <div className="mt-3 flex gap-2"><Button variant="secondary" busy={busy} disabled={!csv} onClick={() => run(true)}>Check</Button><Button busy={busy} disabled={!res || !!res.failed || !res.ready} onClick={() => run(false)}>Upload {res?.ready ?? ''}</Button></div>
      {res && <div className="mt-4 text-sm">
        <p><b>{res.ready}</b> ready · <b>{res.skipped}</b> already listed · <b className={res.failed ? 'text-bad' : ''}>{res.failed}</b> with problems{res.failed ? ' (nothing is saved until fixed)' : ''}</p>
        {res.rows.filter((r: any) => !r.ok).map((r: any) => <p key={r.line} className="text-bad">Line {r.line} {r.name}: {r.errors.join('; ')}</p>)}
      </div>}
    </Card>
  );
}

function CityRequests({ options }: { options: any }) {
  const toast = useToast();
  const { can } = useAdmin();
  const list = useAsync(() => adminApi.get<any[]>('admin/pros/city-requests'));
  return (
    <>
      <Note>Cities typed by contractors, or written on registered shops, that are not set up yet. Check the spelling and state, then add. Waiting contractors move to <b>To approve</b>. The city appears on the website once a shop or contractor in it is approved and you publish.</Note>
      <div className="mt-3"><Async state={list} empty={<Empty title="No new cities asked for" />}>
        {(rows) => <div className="space-y-3">{rows.map((r) => <CityRow key={r.city} r={r} cities={options.cities} edit={can('owner', 'ops')} done={(msg) => { toast.ok(msg); list.reload(true); }} />)}</div>}
      </Async></div>
    </>
  );
}

function CityRow({ r, cities, edit, done }: { r: any; cities: any[]; edit: boolean; done: (msg: string) => void }) {
  const toast = useToast();
  const [f, setF] = useState({ name: r.city as string, state: (r.state ?? '') as string, citySlug: '' });
  const [busy, setBusy] = useState(false);
  async function run(path: string, body: unknown, msg: string) {
    setBusy(true);
    try { await adminApi.post(`admin/pros/city-requests/${path}`, body); done(msg); } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  return (
    <Card title={`“${r.city}”`}>
      <p className="text-sm">{r.people.map((p: any) => `${p.name} (${mobile(p.phone)}, ${p.trade})`).join(' · ')}{r.shops.length ? `${r.people.length ? ' · ' : ''}Shops: ${r.shops.join(', ')}` : ''}</p>
      {edit && <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Same as an existing city?"><Select value={f.citySlug} onChange={(e) => setF({ ...f, citySlug: e.target.value })}><option value="">No, add a new city</option>{cities.map((c: any) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></Field>
        {!f.citySlug && <Field label="City name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>}
        {!f.citySlug && <Field label="State"><Input value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} placeholder="Rajasthan" /></Field>}
      </div>}
      {edit && <div className="mt-3 flex gap-2">
        <Button busy={busy} onClick={() => run('approve', f.citySlug ? { typed: r.city, citySlug: f.citySlug } : { typed: r.city, name: f.name, state: f.state }, 'City added')}>Approve</Button>
        {r.people.length > 0 && <Button variant="secondary" onClick={() => window.confirm('Delete these contractor requests?') && run('dismiss', { typed: r.city }, 'Removed')}>Dismiss</Button>}
      </div>}
    </Card>
  );
}

const KIND: Record<string, string> = { lead: 'Wants this person', contact: 'Contact page', removal: 'Remove a profile' };

function Leads() {
  const toast = useToast();
  const [kind, setKind] = useState('');
  const list = useAsync(() => adminApi.get<any[]>('admin/pros/leads', { kind }), [kind]);
  async function mark(r: any, status: string) { try { await adminApi.post(`admin/pros/leads/${r.id}/status`, { status }); list.reload(true); } catch (e) { toast.error(e); } }
  return (
    <>
      <div className="mb-4 flex flex-wrap justify-between gap-3">
        <Tabs value={kind} onChange={setKind} items={[{ value: '', label: 'All' }, { value: 'lead', label: 'For a person' }, { value: 'contact', label: 'Contact page' }, { value: 'removal', label: 'Removal requests' }]} />
        <Button variant="secondary" onClick={() => exportRows('enquiries.csv', list.data ?? [])}>Download CSV</Button>
      </div>
      <Note>Forms filled on the website. Removal requests: confirm it is the person, then remove the profile and publish, within 24 hours. Enquiries are deleted after 12 months.</Note>
      <div className="mt-3"><Async state={list} empty={<Empty title="No enquiries yet" />}>
        {(rows) => <Table rows={rows} rowKey={(r) => r.id} cols={[
          { key: 'd', label: 'When', render: (r) => <span className="text-muted">{dateTime(r.created_at)}</span> },
          { key: 'k', label: 'Type', render: (r) => <span>{KIND[r.kind]}{r.pro_name && <div className="text-xs text-muted">{r.pro_name} · {r.trade_slug}{r.pro_phone ? ` · ${mobile(r.pro_phone)}` : ''}{r.for_pro ? ' · Pro sees it' : ''}</div>}</span> },
          { key: 'f', label: 'From', render: (r) => <div><b>{r.name}</b><div>{r.phone.includes('@') ? r.phone : mobile(r.phone)}</div></div> },
          { key: 'm', label: 'Message', render: (r) => <span className="text-muted">{r.message ?? '—'}</span> },
          { key: 's', label: 'Status', render: (r) => <Select value={r.status} onChange={(e) => mark(r, e.target.value)}><option value="new">New</option><option value="contacted">Contacted</option><option value="closed">Closed</option></Select> },
        ]} />}
      </Async></div>
    </>
  );
}

export default function ProsAdmin() {
  const [tab, setTab] = useState<'profiles' | 'cities' | 'bulk' | 'leads'>('profiles');
  const options = useAsync(() => adminApi.get<any>('admin/pros/options'));
  return (
    <>
      <PageHeader title="Contractors (Site Experts)" sub="Public profiles of tradespeople. Changes show on the website after you publish." />
      <PublishBar />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} items={[{ value: 'profiles', label: 'Profiles' }, { value: 'cities', label: 'New cities' }, { value: 'bulk', label: 'Bulk upload' }, { value: 'leads', label: 'Enquiries' }]} /></div>
      <Async state={options}>{(o) => (tab === 'profiles' ? <Profiles options={o} /> : tab === 'cities' ? <CityRequests options={o} /> : tab === 'bulk' ? <Bulk /> : <Leads />)}</Async>
    </>
  );
}
