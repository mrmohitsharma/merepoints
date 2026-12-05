'use client';

/** The fields of a Pro profile, shared by Super Admin and the person's own screen. */
import { useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { Button, Field, Input, Select, Textarea, useToast } from '@/components/ui';
import { getApiUrl, session, type Portal } from '@/lib/api';

export type Photo = { url: string; w: number; h: number };
export type ProValues = {
  name: string; citySlug: string; trade: string; moreTrades: string[]; areaIds: number[]; experienceYears: string; about: string; startingRate: string;
  tasks: { name: string; price: string }[]; photos: Photo[];
};
export const blankPro: ProValues = { name: '', citySlug: '', trade: '', moreTrades: [], areaIds: [], experienceYears: '', about: '', startingRate: '', tasks: [], photos: [] };

export function fromRow(p: any): ProValues {
  const e = p?.pending_edit;
  if (e) return { ...blankPro, ...e, experienceYears: e.experienceYears == null ? '' : String(e.experienceYears), about: e.about ?? '', startingRate: e.startingRate ?? '', tasks: (e.tasks ?? []).map((t: any) => ({ name: t.name, price: t.price ?? '' })) };
  return {
    name: p.name, citySlug: p.city_slug, trade: p.trade_slug, moreTrades: p.trades.filter((t: string) => t !== p.trade_slug), areaIds: (p.area_ids ?? []).map(Number),
    experienceYears: p.experience_years == null ? '' : String(p.experience_years), about: p.about ?? '', startingRate: p.starting_rate ?? '',
    tasks: (p.tasks ?? []).map((t: any) => ({ name: t.name, price: t.price ?? '' })), photos: p.photos ?? [],
  };
}
export const toBody = (v: ProValues) => ({
  ...v, experienceYears: v.experienceYears === '' ? null : Number(v.experienceYears), about: v.about || null, startingRate: v.startingRate || null,
  tasks: v.tasks.filter((t) => t.name.trim()).map((t) => ({ name: t.name, price: t.price || null })),
});

/** Shrinks a photo in the browser and saves it as WebP, remembering its size so pages do not jump while loading. */
async function uploadWebp(portal: Portal, file: File): Promise<Photo> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.8));
  if (!blob || blob.type !== 'image/webp') throw new Error('This browser cannot save WebP photos. Use Chrome.');
  const res = await fetch(`${getApiUrl()}/${portal === 'admin' ? 'admin/uploads' : 'uploads'}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token(portal)}` },
    body: JSON.stringify({ purpose: 'pro', contentType: 'image/webp', size: blob.size }),
  });
  const slot = await res.json();
  if (!res.ok) throw new Error(slot.message ?? 'Upload failed');
  const put = await fetch(slot.uploadUrl, { method: 'PUT', headers: slot.headers, body: blob });
  if (!put.ok) throw new Error('Upload failed. Please try again.');
  return { url: slot.url, w, h };
}

export function ProFormFields({ v, set, options, portal }: { v: ProValues; set: (p: Partial<ProValues>) => void; options: any; portal: Portal }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const areas = options.areas.filter((a: any) => a.city === v.citySlug);
  const toggle = <T,>(list: T[], x: T, max: number) => (list.includes(x) ? list.filter((y) => y !== x) : list.length < max ? [...list, x] : list);
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-sm ring-1 ${on ? 'bg-brand text-white ring-brand' : 'bg-white ring-line hover:bg-page'}`;
  async function add(file?: File) {
    if (!file) return;
    setBusy(true);
    try { const p = await uploadWebp(portal, file); set({ photos: [...v.photos, p] }); } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name or team name"><Input value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="City"><Select value={v.citySlug} onChange={(e) => set({ citySlug: e.target.value, areaIds: [] })}><option value="">Choose…</option>{options.cities.map((c: any) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select></Field>
        <Field label="Main trade" hint="The profile page lives under this trade."><Select value={v.trade} onChange={(e) => set({ trade: e.target.value, moreTrades: v.moreTrades.filter((t) => t !== e.target.value) })}><option value="">Choose…</option>{options.trades.map((t: any) => <option key={t.slug} value={t.slug}>{t.name}</option>)}</Select></Field>
        <Field label="Years of experience"><Input inputMode="numeric" value={v.experienceYears} onChange={(e) => set({ experienceYears: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></Field>
      </div>
      <Field label="Also does (up to 2)"><div className="flex flex-wrap gap-2">{options.trades.filter((t: any) => t.slug !== v.trade).map((t: any) => <button key={t.slug} type="button" className={chip(v.moreTrades.includes(t.slug))} onClick={() => set({ moreTrades: toggle(v.moreTrades, t.slug, 2) })}>{t.name}</button>)}</div></Field>
      {areas.length > 0 && <Field label="Localities served (up to 15)"><div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">{areas.map((a: any) => <button key={a.id} type="button" className={chip(v.areaIds.includes(a.id))} onClick={() => set({ areaIds: toggle(v.areaIds, a.id, 15) })}>{a.name}</button>)}</div></Field>}
      <Field label="About the work" hint="No phone numbers: customers reach you through Mere Points."><Textarea rows={4} value={v.about} onChange={(e) => set({ about: e.target.value })} /></Field>
      <Field label="Starting price" hint="Shown on Pro profiles. For example ₹12 per sq. ft. or ₹299 per visit."><Input value={v.startingRate} onChange={(e) => set({ startingRate: e.target.value })} /></Field>
      <Field label="Jobs you do" hint="Free profiles show 3 jobs without prices; Pro shows all, with prices.">
        <div className="space-y-2">
          {v.tasks.map((t, i) => (
            <div key={i} className="flex gap-2">
              <Input placeholder="Job" value={t.name} onChange={(e) => set({ tasks: v.tasks.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <Input placeholder="Price (optional)" value={t.price} onChange={(e) => set({ tasks: v.tasks.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)) })} />
              <button type="button" aria-label="Remove job" onClick={() => set({ tasks: v.tasks.filter((_, j) => j !== i) })}><Trash2 size={16} className="text-bad" /></button>
            </div>
          ))}
          {v.tasks.length < 20 && <Button type="button" size="sm" variant="secondary" onClick={() => set({ tasks: [...v.tasks, { name: '', price: '' }] })}>+ Job</Button>}
        </div>
      </Field>
      <Field label="Work photos" hint="Free profiles show 2; Pro shows up to 6.">
        <div className="flex flex-wrap gap-2">
          {v.photos.map((p, i) => (
            <div key={p.url} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`Work photo ${i + 1}`} className="h-20 w-20 rounded-lg object-cover ring-1 ring-line" />
              <button type="button" aria-label="Remove photo" className="absolute -right-1 -top-1 rounded-full bg-white p-0.5 shadow" onClick={() => set({ photos: v.photos.filter((_, j) => j !== i) })}><X size={14} /></button>
            </div>
          ))}
          {v.photos.length < 6 && <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-lg border border-dashed border-line text-muted">{busy ? '…' : <ImagePlus size={20} />}<input type="file" accept="image/*" className="hidden" onChange={(e) => { add(e.target.files?.[0]); e.target.value = ''; }} /></label>}
        </div>
      </Field>
    </div>
  );
}
