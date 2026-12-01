'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Async, Button, Empty, Field, MapBadge, Modal, Note, PageHeader, Table, Tabs, Textarea, useAsync, useToast } from '@/components/ui';
import { adminApi } from '@/lib/api';
import { useAdmin } from '@/lib/admin';
import { ago, dateTime, inr, mobile, pts, RETURN_STATUS } from '@/lib/format';

type Status = '' | 'escalated' | 'open' | 'applied' | 'all';

/** Bill returns: customer disputes the shop could not settle land here. Confirm = points taken back; Reject = points back to the customer. */
export default function Returns() {
  const toast = useToast();
  const { can, refreshCounts } = useAdmin();
  const [status, setStatus] = useState<Status>('');
  const list = useAsync(() => adminApi.get<any[]>('admin/returns', status ? { status } : {}), [status]);
  const [sel, setSel] = useState<any | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'' | 'confirm' | 'reject'>('');

  async function resolve(action: 'confirm' | 'reject') {
    setBusy(action);
    try {
      await adminApi.post(`admin/returns/${sel.id}/resolve`, { action, note: note.trim() });
      toast.ok(action === 'confirm' ? 'Return confirmed, points taken back' : 'Return rejected, points back to customer');
      setSel(null); setNote('');
      list.reload(true); refreshCounts();
    } catch (e) { toast.error(e); } finally { setBusy(''); }
  }

  const canResolve = sel && ['pending', 'disputed', 'escalated'].includes(sel.status) && can('owner', 'ops');
  return (
    <>
      <PageHeader title="Bill returns" sub="Returns shops raised on bills. Disputes the shop could not settle with the customer come here."
        actions={<Tabs value={status} onChange={setStatus} items={[
          { value: '', label: 'Needs a look' }, { value: 'escalated', label: 'With support' }, { value: 'open', label: 'All open' },
          { value: 'applied', label: 'Done' }, { value: 'all', label: 'All' },
        ]} />} />
      <Async state={list} empty={<Empty title={status === '' ? 'No disputed returns' : 'Nothing here'} sub={status === '' ? 'Shops and customers have settled every return.' : undefined} />}>
        {(rows) => (
          <Table rows={rows} rowKey={(r) => r.id} onRow={(r) => { setSel(r); setNote(''); }} cols={[
            { key: 'i', label: 'Return', render: (r) => <span className="font-mono text-xs">{r.id}</span> },
            { key: 's', label: 'Shop', render: (r) => <Link onClick={(e) => e.stopPropagation()} href={`/admin/shop/?id=${r.shop.id}`} className="font-medium text-brand hover:underline">{r.shop.name}</Link> },
            { key: 'c', label: 'Customer', render: (r) => <div><div>{r.customer.name ?? '—'}</div><div className="text-xs text-muted">{mobile(r.customer.mobile)}</div></div> },
            { key: 'a', label: 'Returned', align: 'right', render: (r) => <div><div>{inr(r.returnRupees, true)} of {inr(r.bill.amountRupees, true)}</div><div className="text-xs text-muted">{pts(r.points)} pts</div></div> },
            { key: 'st', label: 'Status', render: (r) => <MapBadge map={RETURN_STATUS} value={r.status} /> },
            { key: 'w', label: 'Raised', render: (r) => <span className="text-muted">{ago(r.createdAt)}</span> },
          ]} />
        )}
      </Async>
      <Modal open={!!sel} onClose={() => setSel(null)} title={`Return ${sel?.id ?? ''}`} wide
        footer={canResolve && <>
          <Button variant="secondary" busy={busy === 'reject'} disabled={note.trim().length < 3} onClick={() => resolve('reject')}>Reject: points back to customer</Button>
          <Button busy={busy === 'confirm'} disabled={note.trim().length < 3} onClick={() => resolve('confirm')}>Confirm return</Button>
        </>}>
        {sel && (
          <div className="space-y-4">
            {sel.disputeNote && <Note tone="bad"><b>Customer says:</b> “{sel.disputeNote}”</Note>}
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-muted">Shop</dt><dd className="font-medium">{sel.shop.name}{sel.shop.phone ? ` · ${mobile(sel.shop.phone)}` : ''}</dd></div>
              <div><dt className="text-muted">Raised by</dt><dd>{sel.createdBy ?? '—'} · {dateTime(sel.createdAt)}</dd></div>
              <div><dt className="text-muted">Customer</dt><dd className="font-medium">{sel.customer.name ?? '—'} · {mobile(sel.customer.mobile)}</dd></div>
              <div><dt className="text-muted">Status</dt><dd><MapBadge map={RETURN_STATUS} value={sel.status} /></dd></div>
              <div><dt className="text-muted">Bill</dt><dd>{inr(sel.bill.amountRupees, true)}{sel.bill.invoiceNo ? ` · invoice ${sel.bill.invoiceNo}` : ''} · {dateTime(sel.bill.at)} · {pts(sel.bill.points)} pts</dd></div>
              <div><dt className="text-muted">Already returned before</dt><dd>{inr(sel.bill.returnedRupees, true)}</dd></div>
              <div><dt className="text-muted">This return</dt><dd className="font-semibold">{inr(sel.returnRupees, true)} → {pts(sel.points)} points back</dd></div>
              <div><dt className="text-muted">On hold now</dt><dd>{pts(sel.heldPoints)} pts{sel.points > sel.heldPoints ? ` (${pts(sel.points - sel.heldPoints)} already used: taken from other points, rest owed)` : ''}</dd></div>
              {sel.note && <div className="col-span-2"><dt className="text-muted">Shop note</dt><dd>{sel.note}</dd></div>}
              {sel.escalatedAt && <div><dt className="text-muted">Sent to support</dt><dd>{dateTime(sel.escalatedAt)}</dd></div>}
              {sel.status === 'applied' && <div><dt className="text-muted">Applied</dt><dd>{sel.appliedVia} · {dateTime(sel.closedAt)}{sel.owedPoints ? ` · ${pts(sel.owedPoints)} pts owed` : ''}</dd></div>}
              {sel.resolutionNote && <div className="col-span-2"><dt className="text-muted">Resolution</dt><dd>{sel.resolutionNote}</dd></div>}
            </dl>
            {canResolve && <>
              <Note>Call both sides. Ask the shop for the return slip or a photo; ask the customer what actually came back. <b>Confirm</b> takes the points back; <b>Reject</b> gives the held points back to the customer.</Note>
              <Field label="Your note (shown to the customer and saved in the audit log)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Shop sent return slip: 2 sheets of 4 came back." /></Field>
            </>}
          </div>
        )}
      </Modal>
    </>
  );
}
