import { NextResponse } from 'next/server';

import { siteBase, sitemapShardIds } from '@/lib/sitemap-data';

// Next не генерирует sitemap-index сам: metadata-route с generateSitemaps живёт
// по /sitemap/[id].xml, а /sitemap.xml (на него указывает robots.txt) отдавал
// пустой urlset. Поэтому индекс — отдельный route handler.
export const revalidate = 3600;

export async function GET(): Promise<NextResponse> {
  const base = siteBase();
  const lastmod = new Date().toISOString();
  const entries = (await sitemapShardIds())
    .map((id) => `  <sitemap><loc>${base}/sitemap/${id}.xml</loc><lastmod>${lastmod}</lastmod></sitemap>`)
    .join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</sitemapindex>
`;

  return new NextResponse(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });
}
