import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/project';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/shared/', '/api/', '/auth/'] },
    sitemap: new URL('/sitemap.xml', siteUrl).href,
  };
}
