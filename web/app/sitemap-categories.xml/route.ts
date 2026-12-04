import { segmentSitemap } from '@/lib/sitemaps';

export const dynamic = 'force-static';
export const GET = () => segmentSitemap('categories');
