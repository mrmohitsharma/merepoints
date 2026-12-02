import { cityMeta, cityPage, cityParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string }> };
export const dynamicParams = false;
export const generateStaticParams = cityParams;
export async function generateMetadata({ params }: P) { const p = await params; return cityMeta('hi', p.city); }
export default async function Page({ params }: P) { const p = await params; return cityPage('hi', p.city); }
