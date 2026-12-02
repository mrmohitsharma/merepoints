import { brandMeta, brandPage, brandParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string; brand: string }> };
export const dynamicParams = false;
export const generateStaticParams = brandParams;
export async function generateMetadata({ params }: P) { const p = await params; return brandMeta('en', p.city, p.brand); }
export default async function Page({ params }: P) { const p = await params; return brandPage('en', p.city, p.brand); }
