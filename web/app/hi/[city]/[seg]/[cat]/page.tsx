import { areaCatMeta, areaCatPage, areaCatParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string; seg: string; cat: string }> };
export const dynamicParams = false;
export const generateStaticParams = areaCatParams;
export async function generateMetadata({ params }: P) { const p = await params; return areaCatMeta('hi', p.city, p.seg, p.cat); }
export default async function Page({ params }: P) { const p = await params; return areaCatPage('hi', p.city, p.seg, p.cat); }
