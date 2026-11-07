-- Seed дерева категорий запчастей (track W11/W13).
-- Production bootstrap создавал только cars-new/cars-used, из-за чего
-- /parts показывал «Категории не найдены». Идемпотентно по slug.
DO $$
BEGIN
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('services'), 'services', 'Автосервисы', NULL, '{"fields":[]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts'), 'parts', 'Запчасти', NULL, '{"fields":[]}'::jsonb, true, 100, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/engine'), 'parts/engine', 'Двигатель и компоненты', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 10, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/engine/engine-assy'), 'parts/engine/engine-assy', 'Двигатель в сборе', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/engine'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 10, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/engine/heads'), 'parts/engine/heads', 'Головки блока', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/engine'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 20, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/engine/turbo'), 'parts/engine/turbo', 'Турбины и компрессоры', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/engine'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/engine/timing'), 'parts/engine/timing', 'ГРМ и приводы', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/engine'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 40, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/engine/blocks'), 'parts/engine/blocks', 'Блоки и поршневая', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/engine'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 50, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/transmission'), 'parts/transmission', 'Трансмиссия (КПП, сцепление, карданы)', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 20, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/suspension'), 'parts/suspension', 'Подвеска', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/brakes'), 'parts/brakes', 'Тормозная система', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 40, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/brakes/pads'), 'parts/brakes/pads', 'Колодки', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/brakes'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 10, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/brakes/discs'), 'parts/brakes/discs', 'Диски и барабаны', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/brakes'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 20, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/brakes/calipers'), 'parts/brakes/calipers', 'Суппорты', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/brakes'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/brakes/abs'), 'parts/brakes/abs', 'Блоки ABS и датчики', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/brakes'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 40, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/body'), 'parts/body', 'Кузовные детали', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 50, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/body/bumpers'), 'parts/body/bumpers', 'Бамперы', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/body'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 10, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/body/doors'), 'parts/body/doors', 'Двери', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/body'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 20, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/body/hoods'), 'parts/body/hoods', 'Капоты', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/body'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/body/fenders'), 'parts/body/fenders', 'Крылья', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/body'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 40, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/body/mirrors'), 'parts/body/mirrors', 'Зеркала', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/body'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 50, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/electrical'), 'parts/electrical', 'Электрика', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 60, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/electrical/starters'), 'parts/electrical/starters', 'Стартеры', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/electrical'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 10, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/electrical/alternators'), 'parts/electrical/alternators', 'Генераторы', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/electrical'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 20, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/electrical/batteries'), 'parts/electrical/batteries', 'Аккумуляторы', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/electrical'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/electrical/sensors'), 'parts/electrical/sensors', 'Датчики и ЭБУ', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/electrical'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 40, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/interior'), 'parts/interior', 'Салон', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 70, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/interior/seats'), 'parts/interior/seats', 'Сиденья', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/interior'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 10, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/interior/steering'), 'parts/interior/steering', 'Рули и колонки', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/interior'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 20, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/interior/dashboards'), 'parts/interior/dashboards', 'Торпедо и панели', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/interior'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/lighting'), 'parts/lighting', 'Освещение и оптика', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 80, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/lighting/headlights'), 'parts/lighting/headlights', 'Фары', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/lighting'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 10, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/lighting/tail-lights'), 'parts/lighting/tail-lights', 'Задние фонари', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/lighting'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 20, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/lighting/bulbs'), 'parts/lighting/bulbs', 'Лампы', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/lighting'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/exhaust'), 'parts/exhaust', 'Выхлопная система', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 90, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/cooling'), 'parts/cooling', 'Охлаждение (радиаторы, помпы)', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 100, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/fuel'), 'parts/fuel', 'Топливная система', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 110, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/filters-fluids'), 'parts/filters-fluids', 'Фильтры и жидкости', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 120, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/wheels-tires'), 'parts/wheels-tires', 'Колёса, шины и диски', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64},{"name":"diameter","type":"number","label":"Диаметр (R)","required":true,"min":10,"max":24},{"name":"width","type":"number","label":"Ширина, мм","required":true,"min":100,"max":355},{"name":"profile","type":"number","label":"Профиль, %","min":25,"max":85},{"name":"loadIndex","type":"number","label":"Индекс нагрузки","min":50,"max":150},{"name":"speedIndex","type":"string","label":"Индекс скорости","maxLength":2},{"name":"season","type":"enum","label":"Сезонность","enum":"WheelTireSeason"},{"name":"pcd","type":"string","label":"Сверловка (PCD)","maxLength":16},{"name":"offset","type":"number","label":"Вылет (ET)","min":-50,"max":100}]}'::jsonb, true, 130, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/wheels-tires/tires-summer'), 'parts/wheels-tires/tires-summer', 'Шины летние', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/wheels-tires'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64},{"name":"diameter","type":"number","label":"Диаметр (R)","required":true,"min":10,"max":24},{"name":"width","type":"number","label":"Ширина, мм","required":true,"min":100,"max":355},{"name":"profile","type":"number","label":"Профиль, %","min":25,"max":85},{"name":"loadIndex","type":"number","label":"Индекс нагрузки","min":50,"max":150},{"name":"speedIndex","type":"string","label":"Индекс скорости","maxLength":2},{"name":"season","type":"enum","label":"Сезонность","enum":"WheelTireSeason"},{"name":"pcd","type":"string","label":"Сверловка (PCD)","maxLength":16},{"name":"offset","type":"number","label":"Вылет (ET)","min":-50,"max":100}]}'::jsonb, true, 10, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/wheels-tires/tires-winter'), 'parts/wheels-tires/tires-winter', 'Шины зимние', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/wheels-tires'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64},{"name":"diameter","type":"number","label":"Диаметр (R)","required":true,"min":10,"max":24},{"name":"width","type":"number","label":"Ширина, мм","required":true,"min":100,"max":355},{"name":"profile","type":"number","label":"Профиль, %","min":25,"max":85},{"name":"loadIndex","type":"number","label":"Индекс нагрузки","min":50,"max":150},{"name":"speedIndex","type":"string","label":"Индекс скорости","maxLength":2},{"name":"season","type":"enum","label":"Сезонность","enum":"WheelTireSeason"},{"name":"pcd","type":"string","label":"Сверловка (PCD)","maxLength":16},{"name":"offset","type":"number","label":"Вылет (ET)","min":-50,"max":100}]}'::jsonb, true, 20, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/wheels-tires/wheels-alloy'), 'parts/wheels-tires/wheels-alloy', 'Диски литые', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/wheels-tires'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64},{"name":"diameter","type":"number","label":"Диаметр (R)","required":true,"min":10,"max":24},{"name":"width","type":"number","label":"Ширина, мм","required":true,"min":100,"max":355},{"name":"profile","type":"number","label":"Профиль, %","min":25,"max":85},{"name":"loadIndex","type":"number","label":"Индекс нагрузки","min":50,"max":150},{"name":"speedIndex","type":"string","label":"Индекс скорости","maxLength":2},{"name":"season","type":"enum","label":"Сезонность","enum":"WheelTireSeason"},{"name":"pcd","type":"string","label":"Сверловка (PCD)","maxLength":16},{"name":"offset","type":"number","label":"Вылет (ET)","min":-50,"max":100}]}'::jsonb, true, 30, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/wheels-tires/wheels-steel'), 'parts/wheels-tires/wheels-steel', 'Диски штампованные', (SELECT "id" FROM "Category" WHERE "slug" = 'parts/wheels-tires'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64},{"name":"diameter","type":"number","label":"Диаметр (R)","required":true,"min":10,"max":24},{"name":"width","type":"number","label":"Ширина, мм","required":true,"min":100,"max":355},{"name":"profile","type":"number","label":"Профиль, %","min":25,"max":85},{"name":"loadIndex","type":"number","label":"Индекс нагрузки","min":50,"max":150},{"name":"speedIndex","type":"string","label":"Индекс скорости","maxLength":2},{"name":"season","type":"enum","label":"Сезонность","enum":"WheelTireSeason"},{"name":"pcd","type":"string","label":"Сверловка (PCD)","maxLength":16},{"name":"offset","type":"number","label":"Вылет (ET)","min":-50,"max":100}]}'::jsonb, true, 40, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/accessories'), 'parts/accessories', 'Аксессуары', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 140, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/tools'), 'parts/tools', 'Инструмент и оборудование', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 150, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
  INSERT INTO "Category" ("id", "slug", "name", "parentId", "attributesSchema", "isActive", "sortOrder", "createdAt", "updatedAt")
  VALUES ('cat_' || md5('parts/other'), 'parts/other', 'Прочее', (SELECT "id" FROM "Category" WHERE "slug" = 'parts'), '{"fields":[{"name":"condition","type":"enum","label":"Состояние","required":true,"enum":"PartCondition"},{"name":"originality","type":"enum","label":"Оригинальность","required":false,"enum":"PartOriginality"},{"name":"partNumber","type":"string","label":"Артикул / OEM-номер","maxLength":40},{"name":"partBrand","type":"string","label":"Производитель","maxLength":64}]}'::jsonb, true, 999, now(), now())
  ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parentId" = EXCLUDED."parentId",
    "attributesSchema" = EXCLUDED."attributesSchema",
    "isActive" = true,
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now();
END $$;