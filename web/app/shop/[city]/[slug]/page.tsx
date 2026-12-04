import { shopMeta, shopPage, shopParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string; slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = shopParams;
export async function generateMetadata({ params }: P) { const p = await params; return shopMeta('en', p.city, p.slug); }
export default async function Page({ params }: P) { const p = await params; return shopPage('en', p.city, p.slug); }
