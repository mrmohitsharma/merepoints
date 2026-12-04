import { brandMeta, brandPage, brandParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string; brand: string }> };
export const dynamicParams = false;
export const generateStaticParams = brandParams;
export async function generateMetadata({ params }: P) { const p = await params; return brandMeta('hi', p.city, p.brand); }
export default async function Page({ params }: P) { const p = await params; return brandPage('hi', p.city, p.brand); }
