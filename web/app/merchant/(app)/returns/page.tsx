'use client';

import { useState } from 'react';
import { Async, Button, Empty, MapBadge, Modal, Note, PageHeader, Table, Tabs, useAsync, useToast } from '@/components/ui';
import { ReturnDialog } from '@/components/returns-merchant';
import { merchantApi } from '@/lib/api';
import { useMerchant } from '@/lib/merchant';
import { ago, dateTime, inr, mobile, pts, RETURN_STATUS } from '@/lib/format';

/** Returns raised on bills at this shop. Raise new ones from Transactions (open a bill). */
export default function Returns() {
  const { shop } = useMerchant();
  const toast = useToast();
  const [status, setStatus] = useState<'open' | 'all'>('open');
  const list = useAsync(() => merchantApi.get<any[]>('shop/returns', { status }), [status]);
  const [sel, setSel] = useState<any | null>(null);
  const [edit, setEdit] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const canReturn = shop.me.role === 'owner' || !!shop.me.canReturn;
  const r = shop.pointsRules;

  async function withdraw() {
    setBusy(true);
    try {
      await merchantApi.post(`shop/returns/${sel.id}/withdraw`, {});
      toast.ok('Return withdrawn. Points are back with the customer.');
      setSel(null); list.reload(true);
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Bill returns" sub="To raise a return, open the bill in Transactions and click Return."
        actions={<Tabs value={status} onChange={setStatus} items={[{ value: 'open', label: 'Open' }, { value: 'all', label: 'All' }]} />} />
      {r && <div className="mb-4"><Note>New points are locked for {r.lockHours} hours. Returns can be raised within {r.returnWindowDays} days of a bill. If the customer does nothing, a return is done after {r.returnAutoConfirmHours} hours. A dispute you don’t settle in {r.returnEscalateHours} hours goes to Mere Points support.</Note></div>}
      <Async state={list} empty={<Empty title={status === 'open' ? 'No open returns' : 'No returns yet'} />}>
        {(rows) => (
          <Table rows={rows} rowKey={(x) => x.id} onRow={setSel} cols={[
            { key: 'c', label: 'Customer', render: (x) => <div><div className="font-medium">{x.customer.name ?? '—'}</div><div className="text-xs text-muted">{mobile(x.customer.mobile)}</div></div> },
            { key: 'b', label: 'Bill', render: (x) => <span>{inr(x.bill.amountRupees)}{x.bill.invoiceNo ? ` · #${x.bill.invoiceNo}` : ''}</span> },
            { key: 'a', label: 'Returned', align: 'right', render: (x) => <div><div>{inr(x.returnRupees)}</div><div className="text-xs text-muted">{pts(x.points)} pts</div></div> },
            { key: 's', label: 'Status', render: (x) => <MapBadge map={RETURN_STATUS} value={x.status} /> },
            { key: 'w', label: 'Raised', render: (x) => <span className="text-muted">{ago(x.createdAt)}</span> },
          ]} />
        )}
      </Async>
      <Modal open={!!sel && !edit} onClose={() => setSel(null)} title={`Return ${sel?.id ?? ''}`}
        footer={sel?.open && canReturn && <>
          <Button variant="secondary" busy={busy} onClick={withdraw}>Withdraw</Button>
          {sel.status !== 'escalated' && <Button onClick={() => setEdit(sel)}>Change amount</Button>}
        </>}>
        {sel && (
          <div className="space-y-3 text-sm">
            {sel.disputeNote && <Note tone="bad"><b>Customer says:</b> “{sel.disputeNote}”</Note>}
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-muted">Customer</dt><dd className="font-medium">{sel.customer.name ?? '—'} · {mobile(sel.customer.mobile)}</dd></div>
              <div><dt className="text-muted">Status</dt><dd><MapBadge map={RETURN_STATUS} value={sel.status} /></dd></div>
              <div><dt className="text-muted">Bill</dt><dd>{inr(sel.bill.amountRupees)} · {dateTime(sel.bill.at)}</dd></div>
              <div><dt className="text-muted">This return</dt><dd className="font-semibold">{inr(sel.returnRupees)} → {pts(sel.points)} points</dd></div>
              {sel.status === 'pending' && sel.autoApplyAt && <div className="col-span-2"><dt className="text-muted">Done by itself on</dt><dd>{dateTime(sel.autoApplyAt)}, if the customer does nothing</dd></div>}
              {sel.status === 'disputed' && sel.escalateAt && <div className="col-span-2"><dt className="text-muted">Settle with the customer before</dt><dd>{dateTime(sel.escalateAt)}, else it goes to Mere Points support</dd></div>}
              {sel.owedPoints > 0 && <div className="col-span-2"><dt className="text-muted">Already used</dt><dd>{pts(sel.owedPoints)} points come from the customer’s next points here</dd></div>}
              {sel.note && <div className="col-span-2"><dt className="text-muted">Note</dt><dd>{sel.note}</dd></div>}
              {sel.resolutionNote && <div className="col-span-2"><dt className="text-muted">Support</dt><dd>{sel.resolutionNote}</dd></div>}
            </dl>
          </div>
        )}
      </Modal>
      {edit && <ReturnDialog entryId={edit.bill.entryId} billRupees={edit.bill.amountRupees} editing={edit} onClose={() => { setEdit(null); setSel(null); }} onDone={() => list.reload(true)} />}
    </>
  );
}
