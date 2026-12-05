import { cityMeta, cityPage, placeParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string }> };
export const dynamicParams = false;
export const generateStaticParams = placeParams;
export async function generateMetadata({ params }: P) { const p = await params; return cityMeta('en', p.city); }
export default async function Page({ params }: P) { const p = await params; return cityPage('en', p.city); }
