import { expect, test } from '@playwright/test';

const PAGES = ['/', '/search', '/brands', '/parts', '/dismantlers'];

for (const path of PAGES) {
  test(`внутренние ссылки не 404: ${path}`, async ({ page, request, baseURL }) => {
    await page.goto(path);
    const accept = page.getByRole('button', { name: /Принять/i });
    if (await accept.count()) await accept.first().click();

    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')]
        .map((a) => (a as HTMLAnchorElement).getAttribute('href') ?? '')
        .filter((href) => href.startsWith('/') && !href.startsWith('//')),
    );
    const unique = [...new Set(hrefs)];
    expect(unique.length).toBeGreaterThan(0);

    for (const href of unique) {
      const url = new URL(href, baseURL).toString();
      const res = await request.get(url, { maxRedirects: 5 });
      expect(res.status(), `${path} → ${href}`).toBeLessThan(400);
    }
  });
}
