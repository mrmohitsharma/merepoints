import { leafMeta, leafPage, hiLeafParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string; seg: string; slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = hiLeafParams;
export async function generateMetadata({ params }: P) { const p = await params; return leafMeta('hi', p.city, p.seg, p.slug); }
export default async function Page({ params }: P) { const p = await params; return leafPage('hi', p.city, p.seg, p.slug); }
