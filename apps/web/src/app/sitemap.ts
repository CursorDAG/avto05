import type { MetadataRoute } from 'next';

import { publicEnv } from '@/lib/env';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  const now = new Date();
  const pages = [
    { path: '/', changeFrequency: 'daily' as const, priority: 1 },
    { path: '/search', changeFrequency: 'daily' as const, priority: 0.9 },
    { path: '/parts', changeFrequency: 'weekly' as const, priority: 0.7 },
    { path: '/dismantlers', changeFrequency: 'weekly' as const, priority: 0.6 },
    { path: '/about', changeFrequency: 'monthly' as const, priority: 0.4 },
    { path: '/contacts', changeFrequency: 'monthly' as const, priority: 0.4 },
    { path: '/rules', changeFrequency: 'monthly' as const, priority: 0.3 },
    { path: '/privacy', changeFrequency: 'yearly' as const, priority: 0.2 },
    { path: '/legal/cookies', changeFrequency: 'yearly' as const, priority: 0.2 },
  ];

  return pages.map(({ path, changeFrequency, priority }) => ({
    url: `${base}${path}`,
    lastModified: now,
    changeFrequency,
    priority,
  }));
}
