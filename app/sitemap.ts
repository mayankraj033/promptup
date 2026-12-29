import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/project';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/about', '/press', '/contributors'].map(path => ({ url: new URL(path, siteUrl).href }));
}
