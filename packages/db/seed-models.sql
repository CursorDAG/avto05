-- Extended models seed for top brands
-- This script adds 200+ models to top-20 brands

-- Toyota (20 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'toyota';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('toyota_land_cruiser_' || floor(random() * 1000000), brand_id, 'land-cruiser', 'Land Cruiser', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('toyota_rav4_' || floor(random() * 1000000), brand_id, 'rav4', 'RAV4', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('toyota_corolla_' || floor(random() * 1000000), brand_id, 'corolla', 'Corolla', ARRAY['SEDAN', 'HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('toyota_highlander_' || floor(random() * 1000000), brand_id, 'highlander', 'Highlander', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('toyota_prado_' || floor(random() * 1000000), brand_id, 'prado', 'Land Cruiser Prado', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('toyota_fortuner_' || floor(random() * 1000000), brand_id, 'fortuner', 'Fortuner', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('toyota_alphard_' || floor(random() * 1000000), brand_id, 'alphard', 'Alphard', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW()),
            ('toyota_hilux_' || floor(random() * 1000000), brand_id, 'hilux', 'Hilux', ARRAY['PICKUP']::"BodyType"[], NOW(), NOW()),
            ('toyota_tundra_' || floor(random() * 1000000), brand_id, 'tundra', 'Tundra', ARRAY['PICKUP']::"BodyType"[], NOW(), NOW()),
            ('toyota_chr_' || floor(random() * 1000000), brand_id, 'c-hr', 'C-HR', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('toyota_yaris_' || floor(random() * 1000000), brand_id, 'yaris', 'Yaris', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('toyota_auris_' || floor(random() * 1000000), brand_id, 'auris', 'Auris', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('toyota_avensis_' || floor(random() * 1000000), brand_id, 'avensis', 'Avensis', ARRAY['SEDAN', 'WAGON']::"BodyType"[], NOW(), NOW()),
            ('toyota_verso_' || floor(random() * 1000000), brand_id, 'verso', 'Verso', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW()),
            ('toyota_supra_' || floor(random() * 1000000), brand_id, 'supra', 'Supra', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('toyota_4runner_' || floor(random() * 1000000), brand_id, '4runner', '4Runner', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('toyota_sequoia_' || floor(random() * 1000000), brand_id, 'sequoia', 'Sequoia', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('toyota_sienna_' || floor(random() * 1000000), brand_id, 'sienna', 'Sienna', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW()),
            ('toyota_venza_' || floor(random() * 1000000), brand_id, 'venza', 'Venza', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('toyota_celica_' || floor(random() * 1000000), brand_id, 'celica', 'Celica', ARRAY['COUPE']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- LADA (10 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'lada';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('lada_granta_' || floor(random() * 1000000), brand_id, 'granta', 'Granta', ARRAY['SEDAN', 'HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('lada_kalina_' || floor(random() * 1000000), brand_id, 'kalina', 'Kalina', ARRAY['SEDAN', 'HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('lada_priora_' || floor(random() * 1000000), brand_id, 'priora', 'Priora', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('lada_largus_' || floor(random() * 1000000), brand_id, 'largus', 'Largus', ARRAY['WAGON']::"BodyType"[], NOW(), NOW()),
            ('lada_xray_' || floor(random() * 1000000), brand_id, 'xray', 'XRAY', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('lada_2107_' || floor(random() * 1000000), brand_id, '2107', '2107', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('lada_2114_' || floor(random() * 1000000), brand_id, '2114', '2114', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('lada_2110_' || floor(random() * 1000000), brand_id, '2110', '2110', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('lada_2112_' || floor(random() * 1000000), brand_id, '2112', '2112', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('lada_2115_' || floor(random() * 1000000), brand_id, '2115', '2115', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Mercedes-Benz (15 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'mercedes-benz';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('mercedes_c_class_' || floor(random() * 1000000), brand_id, 'c-class', 'C-Class', ARRAY['SEDAN', 'WAGON']::"BodyType"[], NOW(), NOW()),
            ('mercedes_s_class_' || floor(random() * 1000000), brand_id, 's-class', 'S-Class', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('mercedes_a_class_' || floor(random() * 1000000), brand_id, 'a-class', 'A-Class', ARRAY['HATCHBACK', 'SEDAN']::"BodyType"[], NOW(), NOW()),
            ('mercedes_glc_' || floor(random() * 1000000), brand_id, 'glc', 'GLC', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('mercedes_gle_' || floor(random() * 1000000), brand_id, 'gle', 'GLE', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('mercedes_gls_' || floor(random() * 1000000), brand_id, 'gls', 'GLS', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('mercedes_gla_' || floor(random() * 1000000), brand_id, 'gla', 'GLA', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('mercedes_glb_' || floor(random() * 1000000), brand_id, 'glb', 'GLB', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('mercedes_eqs_' || floor(random() * 1000000), brand_id, 'eqs', 'EQS', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('mercedes_cla_' || floor(random() * 1000000), brand_id, 'cla', 'CLA', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('mercedes_cls_' || floor(random() * 1000000), brand_id, 'cls', 'CLS', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('mercedes_amg_gt_' || floor(random() * 1000000), brand_id, 'amg-gt', 'AMG GT', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('mercedes_sl_' || floor(random() * 1000000), brand_id, 'sl', 'SL', ARRAY['CABRIO']::"BodyType"[], NOW(), NOW()),
            ('mercedes_v_class_' || floor(random() * 1000000), brand_id, 'v-class', 'V-Class', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW()),
            ('mercedes_sprinter_' || floor(random() * 1000000), brand_id, 'sprinter', 'Sprinter', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- BMW (15 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'bmw';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('bmw_3_series_' || floor(random() * 1000000), brand_id, '3-series', '3 Series', ARRAY['SEDAN', 'WAGON']::"BodyType"[], NOW(), NOW()),
            ('bmw_5_series_' || floor(random() * 1000000), brand_id, '5-series', '5 Series', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('bmw_7_series_' || floor(random() * 1000000), brand_id, '7-series', '7 Series', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('bmw_x3_' || floor(random() * 1000000), brand_id, 'x3', 'X3', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('bmw_x7_' || floor(random() * 1000000), brand_id, 'x7', 'X7', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('bmw_x1_' || floor(random() * 1000000), brand_id, 'x1', 'X1', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('bmw_x2_' || floor(random() * 1000000), brand_id, 'x2', 'X2', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('bmw_x4_' || floor(random() * 1000000), brand_id, 'x4', 'X4', ARRAY['COUPE', 'CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('bmw_x6_' || floor(random() * 1000000), brand_id, 'x6', 'X6', ARRAY['COUPE', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('bmw_i4_' || floor(random() * 1000000), brand_id, 'i4', 'i4', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('bmw_ix_' || floor(random() * 1000000), brand_id, 'ix', 'iX', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('bmw_z4_' || floor(random() * 1000000), brand_id, 'z4', 'Z4', ARRAY['CABRIO']::"BodyType"[], NOW(), NOW()),
            ('bmw_4_series_' || floor(random() * 1000000), brand_id, '4-series', '4 Series', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('bmw_2_series_' || floor(random() * 1000000), brand_id, '2-series', '2 Series', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('bmw_1_series_' || floor(random() * 1000000), brand_id, '1-series', '1 Series', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Nissan (15 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'nissan';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('nissan_qashqai_' || floor(random() * 1000000), brand_id, 'qashqai', 'Qashqai', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('nissan_x_trail_' || floor(random() * 1000000), brand_id, 'x-trail', 'X-Trail', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('nissan_patrol_' || floor(random() * 1000000), brand_id, 'patrol', 'Patrol', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('nissan_murano_' || floor(random() * 1000000), brand_id, 'murano', 'Murano', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('nissan_juke_' || floor(random() * 1000000), brand_id, 'juke', 'Juke', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('nissan_kicks_' || floor(random() * 1000000), brand_id, 'kicks', 'Kicks', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('nissan_navara_' || floor(random() * 1000000), brand_id, 'navara', 'Navara', ARRAY['PICKUP']::"BodyType"[], NOW(), NOW()),
            ('nissan_leaf_' || floor(random() * 1000000), brand_id, 'leaf', 'Leaf', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('nissan_gtr_' || floor(random() * 1000000), brand_id, 'gt-r', 'GT-R', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('nissan_maxima_' || floor(random() * 1000000), brand_id, 'maxima', 'Maxima', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('nissan_teana_' || floor(random() * 1000000), brand_id, 'teana', 'Teana', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('nissan_note_' || floor(random() * 1000000), brand_id, 'note', 'Note', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('nissan_micra_' || floor(random() * 1000000), brand_id, 'micra', 'Micra', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('nissan_tiida_' || floor(random() * 1000000), brand_id, 'tiida', 'Tiida', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('nissan_sentra_' || floor(random() * 1000000), brand_id, 'sentra', 'Sentra', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Проверка результатов
SELECT b.name, COUNT(m.id) as models_count
FROM "Brand" b
LEFT JOIN "Model" m ON b.id = m."brandId"
WHERE b.slug IN ('toyota', 'lada', 'mercedes-benz', 'bmw', 'nissan')
GROUP BY b.id, b.name
ORDER BY models_count DESC;
