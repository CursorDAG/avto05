import { NextResponse } from 'next/server';

import { renderUrlset, shardEntries, sitemapShardIds } from '@/lib/sitemap-data';

// Один шард sitemap-index. Сегмент [id] матчит и «0», и «0.xml», поэтому
// расширение отрезаем вручную — Google-краулеры ждут именно .xml.
export const revalidate = 3600;

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const raw = (await ctx.params).id.replace(/\.xml$/, '');
  const id = Number.parseInt(raw, 10);

  if (!Number.isInteger(id) || id < 0 || !(await sitemapShardIds()).includes(id)) {
    return new NextResponse('Not Found', { status: 404 });
  }

  return new NextResponse(renderUrlset(await shardEntries(id)), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });
}
