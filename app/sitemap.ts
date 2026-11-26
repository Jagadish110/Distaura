import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';

const base = siteUrl;
const paths = ['', '/products', '/pricing', '/find-a-solution', '/partner', '/about', '/contact', '/terms', '/privacy', '/refund-policy'];

export default function sitemap(): MetadataRoute.Sitemap {
  return paths.map((p) => ({ url: `${base}${p}`, lastModified: new Date() }));
}
