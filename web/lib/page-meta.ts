import type { Metadata } from 'next';
import { COMPANY } from '@/lib/company';

export const ORIGIN = `https://${COMPANY.domain}`;

/** Title, description, canonical and share tags for the fixed (non-directory) pages. */
export function pageMeta(path: string, title: string, description: string): Metadata {
  const url = `${ORIGIN}${path}`;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, siteName: COMPANY.brand, type: 'website', locale: 'en_IN', images: ['/brand/icon-512.png'] },
  };
}
