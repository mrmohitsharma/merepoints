import { leafMeta, leafPage, leafParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string; seg: string; slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = leafParams;
export async function generateMetadata({ params }: P) { const p = await params; return leafMeta('en', p.city, p.seg, p.slug); }
export default async function Page({ params }: P) { const p = await params; return leafPage('en', p.city, p.seg, p.slug); }
