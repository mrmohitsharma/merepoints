import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/seo-data';

export const dynamic = 'force-static';

const PRIVATE = ['/admin/', '/merchant/', '/expert/'];
/** Search and answer engines we welcome by name, with the same rules as everyone else. */
const AI = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot', 'Google-Extended', 'ClaudeBot', 'Claude-SearchBot'];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: PRIVATE }, { userAgent: AI, allow: '/', disallow: PRIVATE }],
    sitemap: `${SITE}/sitemap-index.xml`,
  };
}
