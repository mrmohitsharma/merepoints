'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ListingEditor } from '@/components/seo-admin';

function Inner() {
  const id = useSearchParams().get('id') ?? 'new';
  return (
    <>
      <Link href="/admin/seo/" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Shop pages</Link>
      <ListingEditor key={id} id={id} />
    </>
  );
}

export default function ListingPage() {
  return <Suspense><Inner /></Suspense>;
}
