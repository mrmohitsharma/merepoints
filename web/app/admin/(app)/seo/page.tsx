'use client';

import { useState } from 'react';
import { PageHeader, Tabs } from '@/components/ui';
import { AreasBrandsTab, ImportTab, ListingsTab, PublishBar, RatesTab, ReviewsTab, TextsTab } from '@/components/seo-admin';

type Tab = 'listings' | 'rates' | 'import' | 'areas' | 'texts' | 'reviews';

/** Local shop SEO library: public shop pages and the city / area / category / brand pages built from them. */
export default function Seo() {
  const [tab, setTab] = useState<Tab>('listings');
  return (
    <>
      <PageHeader title="Shop pages (SEO)" sub="Public pages for every shop, on Mere Points or not. Mark pages live, then Publish website to put changes online (5–10 minutes)."
        actions={<a href="https://merepoints.com/explore/" target="_blank" rel="noopener" className="text-sm font-semibold text-brand hover:underline">Open shop directory ↗</a>} />
      <PublishBar />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} items={[
        { value: 'listings', label: 'Shop pages' }, { value: 'import', label: 'Import CSV' }, { value: 'rates', label: 'Material rates' }, { value: 'areas', label: 'Areas & brands' },
        { value: 'texts', label: 'Cities, categories & page text' }, { value: 'reviews', label: 'Reviews' },
      ]} /></div>
      {tab === 'listings' && <ListingsTab />}
      {tab === 'import' && <ImportTab />}
      {tab === 'rates' && <RatesTab />}
      {tab === 'areas' && <AreasBrandsTab />}
      {tab === 'texts' && <TextsTab />}
      {tab === 'reviews' && <ReviewsTab />}
    </>
  );
}
