import { segMeta, segPage, hiSegParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string; seg: string }> };
export const dynamicParams = false;
export const generateStaticParams = hiSegParams;
export async function generateMetadata({ params }: P) { const p = await params; return segMeta('hi', p.city, p.seg); }
export default async function Page({ params }: P) { const p = await params; return segPage('hi', p.city, p.seg); }
