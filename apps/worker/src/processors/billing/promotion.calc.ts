// [contract-change 2026-10-31] Тонкий re-export доменной логики продвижений
// из @avto05/validators. API (бонусные кредиты) и воркер (оплата тарифа)
// обязаны считать одинаково: «Срочно» и «ТОП» независимы, у каждого свой срок.
//
// Старые shouldOverride/mergePromotion удалены — они реализовывали
// взаимоисключающую «ступень». Пакетный экспорт
// `@avto05/worker/processors/billing/promotion-calc` сохранён как точка входа.

export {
  activePromotions,
  computePromotionEffect,
  mergePromotions,
  promotionRank,
  PROMOTION_RANK,
} from '@avto05/validators';
export type { PromotionEffect, PromotionLike, PromotionState } from '@avto05/validators';
