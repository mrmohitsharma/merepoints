import { segMeta, segPage, segParams } from '@/components/seo-pages';

type P = { params: Promise<{ city: string; seg: string }> };
export const dynamicParams = false;
export const generateStaticParams = segParams;
export async function generateMetadata({ params }: P) { const p = await params; return segMeta('en', p.city, p.seg); }
export default async function Page({ params }: P) { const p = await params; return segPage('en', p.city, p.seg); }
