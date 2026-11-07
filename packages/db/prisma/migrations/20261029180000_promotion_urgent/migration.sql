-- [contract-change 2026-10-29] Платное размещение «Срочно».
-- Добавляем значение в enum PromotionType. Отдельная миграция, потому что
-- PostgreSQL не позволяет добавлять значение enum в транзакции с другими DDL.
ALTER TYPE "PromotionType" ADD VALUE IF NOT EXISTS 'URGENT';
