'use client';

import { Async, Button, Card, Empty, Note, PageHeader, useAsync, useToast } from '@/components/ui';
import { merchantApi } from '@/lib/api';

export default function RecommendPros() {
  const toast = useToast();
  const s = useAsync(() => merchantApi.get<any>('shop/pros'));
  async function set(p: any, recommended: boolean) {
    try { await merchantApi.put(`shop/pros/${p.id}`, { recommended }); s.reload(true); toast.ok(recommended ? 'Recommended' : 'Removed'); } catch (e) { toast.error(e); }
  }
  return (
    <>
      <PageHeader title="Recommend Contractors" sub="Vouch for tradespeople who are your customers. It shows on their profile and your shop page after the next website update." />
      <Async state={s}>
        {(d) => (
          <>
            {!d.canRecommend && <Note tone="amber">{d.hasPage ? 'You can recommend once Mere Points has verified your shop page.' : 'Your shop does not have a public page yet. Contact Mere Points to set it up.'}</Note>}
            <div className="mt-4">
              {d.pros.length === 0 ? <Empty title="No one to recommend yet" sub="Your customers appear here once they have an approved contractor profile in your city." /> : (
                <Card>
                  {d.pros.map((p: any) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5">
                      <span><b>{p.name}</b> <span className="text-muted">{p.trade}</span></span>
                      <Button size="sm" variant={p.recommended ? 'secondary' : 'primary'} disabled={!p.recommended && !d.canRecommend} onClick={() => set(p, !p.recommended)}>{p.recommended ? 'Remove recommendation' : 'Recommend'}</Button>
                    </div>
                  ))}
                </Card>
              )}
            </div>
          </>
        )}
      </Async>
    </>
  );
}
