'use client';

import { useEffect, useState } from 'react';
import { Button, Field, Input, Modal, Note, Textarea, useToast } from '@/components/ui';
import { merchantApi } from '@/lib/api';
import { inr, pts } from '@/lib/format';

/**
 * Raise a return on a bill (or change the amount of an open one). Shows how many points come back,
 * worked out by the server with the same rules the bill earned with.
 */
export function ReturnDialog({ entryId, billRupees, editing, onClose, onDone }: {
  entryId: string; billRupees: number; editing?: { id: string; returnRupees: number }; onClose: () => void; onDone: () => void;
}) {
  const toast = useToast();
  const [amount, setAmount] = useState(editing ? String(editing.returnRupees) : '');
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<any | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const a = Number(amount);
    if (!a || a <= 0) { setPreview(null); setErr(''); return; }
    const t = setTimeout(() => {
      merchantApi.get(`shop/points/${entryId}/return-preview`, { amountRupees: a })
        .then((p) => { setPreview(p); setErr(''); })
        .catch((e) => { setPreview(null); setErr(String(e?.message ?? e)); });
    }, 350);
    return () => clearTimeout(t);
  }, [amount, entryId]);

  async function save() {
    setBusy(true);
    try {
      const a = Number(amount);
      if (editing) await merchantApi.post(`shop/returns/${editing.id}/edit`, { amountRupees: a });
      else await merchantApi.post(`shop/points/${entryId}/return`, { amountRupees: a, note: note.trim() || undefined });
      toast.ok(editing ? 'Return changed. The customer is told.' : 'Return raised. The customer is told.');
      onDone();
      onClose();
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }

  return (
    <Modal open onClose={onClose} title={editing ? 'Change return amount' : `Return on bill ${inr(billRupees)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" busy={busy} disabled={!preview} onClick={save}>{editing ? 'Save new amount' : 'Raise return'}</Button></>}>
      <div className="space-y-4">
        <Field label="Total amount of goods returned on this bill (₹)">
          <Input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} />
        </Field>
        {!editing && <Field label="What came back (optional)"><Textarea rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
        {preview && (
          <Note tone="amber">
            <b>{pts(preview.pointsBack)} points will be taken back.</b>{' '}
            {preview.fullReturn ? 'Whole bill returned.' : `Bill becomes ${inr(preview.billLeftRupees)} and earns ${pts(preview.billPointsAfter)} points under the same rules it was given with.`}
            {' '}The points go on hold now. The customer can accept or dispute; with no reply it is done in {preview.autoConfirmHours} hours.
          </Note>
        )}
        {err && <Note tone="bad">{err}</Note>}
      </div>
    </Modal>
  );
}
