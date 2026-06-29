-- Track B (Catalog & Geo): включаем расширение pg_trgm для автокомплита
-- (Brand / Model / City) через триграммную similarity. GIN-индексы покрывают
-- запросы вида `name % :q` и `similarity(name, :q) > 0.1` за O(log n).

CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Brand
CREATE INDEX IF NOT EXISTS "Brand_name_idx" ON "Brand" ("name");
CREATE INDEX IF NOT EXISTS "Brand_name_trgm_idx" ON "Brand" USING GIN ("name" gin_trgm_ops);

-- Model
CREATE INDEX IF NOT EXISTS "Model_name_idx" ON "Model" ("name");
CREATE INDEX IF NOT EXISTS "Model_name_trgm_idx" ON "Model" USING GIN ("name" gin_trgm_ops);

-- City (B-tree уже есть из 0001_init под именем "City_name_idx", не дублируем).
CREATE INDEX IF NOT EXISTS "City_name_trgm_idx" ON "City" USING GIN ("name" gin_trgm_ops);
