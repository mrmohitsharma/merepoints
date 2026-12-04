import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/seo-data';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin/', '/merchant/'] }],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
