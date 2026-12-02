import type { MetadataRoute } from 'next';
import { publicSiteUrl } from '@/lib/business';

export default function robots(): MetadataRoute.Robots {
  const base = publicSiteUrl();
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/dashboard', '/team', '/admin', '/api', '/login', '/register', '/reset-password', '/verify-email'] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
