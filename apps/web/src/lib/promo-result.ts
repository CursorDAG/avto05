import { z } from 'zod';

// [promotion 2026-10-31] Результат применения бонусных кредитов при публикации.
// CreateListingForm публикует объявление и уводит пользователя на /me/listings,
// поэтому итог (что списалось, что нет) передаём через sessionStorage: он живёт
// в пределах вкладки, не протекает в ссылку и читается сразу на новой странице.

export const PROMO_RESULT_STORAGE_KEY = 'avto05:promo-apply-result';

const PromoCreditTypeSchema = z.enum(['TOP', 'URGENT']);
export type PromoCreditType = z.infer<typeof PromoCreditTypeSchema>;

export const PromoApplyResultSchema = z.object({
  shortId: z.string().min(1),
  /** Объявление не опубликовано — кредиты не списывались. */
  skipped: z.boolean(),
  requested: z.array(PromoCreditTypeSchema),
  applied: z.array(PromoCreditTypeSchema),
  failed: z.array(PromoCreditTypeSchema),
});
export type PromoApplyResult = z.infer<typeof PromoApplyResultSchema>;

export function savePromoApplyResult(result: PromoApplyResult): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PROMO_RESULT_STORAGE_KEY, JSON.stringify(result));
  } catch {
    // Приватный режим или переполненное хранилище: публикация важнее баннера.
  }
}

export function consumePromoApplyResult(): PromoApplyResult | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PROMO_RESULT_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PROMO_RESULT_STORAGE_KEY);
    const parsed = PromoApplyResultSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
