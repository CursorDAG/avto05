import { expect, test } from '@playwright/test';

test.describe('Подача объявления', () => {
  test('шаг выбора типа открывается со стилями и переключается', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto('/listing/new');
    await expect(page.getByTestId('kind-selector')).toBeVisible();
    await expect(page.getByRole('radio', { name: /Авто/ })).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => document.styleSheets.length)).toBeGreaterThan(0);

    await page.getByRole('radio', { name: /Запчасть/ }).click();
    // Анонимного пользователя форма запчасти уводит на логин с возвратом.
    await expect(page).toHaveURL(/\/login\?next=.*kind%3Dpart/);
    expect(errors.filter((text) => /MIME|Refused to apply style/.test(text))).toEqual([]);
  });
});
