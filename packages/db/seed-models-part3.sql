-- Extended models seed part 3 (Renault, Peugeot, Volvo, Lexus, Mitsubishi, Mazda, Škoda, Chery, Subaru)

-- Renault (10 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'renault';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('renault_logan_' || floor(random() * 1000000), brand_id, 'logan', 'Logan', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('renault_sandero_' || floor(random() * 1000000), brand_id, 'sandero', 'Sandero', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('renault_duster_' || floor(random() * 1000000), brand_id, 'duster', 'Duster', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('renault_kaptur_' || floor(random() * 1000000), brand_id, 'kaptur', 'Kaptur', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('renault_arkana_' || floor(random() * 1000000), brand_id, 'arkana', 'Arkana', ARRAY['CROSSOVER', 'COUPE']::"BodyType"[], NOW(), NOW()),
            ('renault_megane_' || floor(random() * 1000000), brand_id, 'megane', 'Megane', ARRAY['SEDAN', 'HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('renault_clio_' || floor(random() * 1000000), brand_id, 'clio', 'Clio', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('renault_captur_' || floor(random() * 1000000), brand_id, 'captur', 'Captur', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('renault_koleos_' || floor(random() * 1000000), brand_id, 'koleos', 'Koleos', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('renault_kangoo_' || floor(random() * 1000000), brand_id, 'kangoo', 'Kangoo', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Peugeot (8 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'peugeot';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('peugeot_208_' || floor(random() * 1000000), brand_id, '208', '208', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('peugeot_308_' || floor(random() * 1000000), brand_id, '308', '308', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('peugeot_508_' || floor(random() * 1000000), brand_id, '508', '508', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('peugeot_2008_' || floor(random() * 1000000), brand_id, '2008', '2008', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('peugeot_3008_' || floor(random() * 1000000), brand_id, '3008', '3008', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('peugeot_5008_' || floor(random() * 1000000), brand_id, '5008', '5008', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('peugeot_e208_' || floor(random() * 1000000), brand_id, 'e-208', 'e-208', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('peugeot_rifter_' || floor(random() * 1000000), brand_id, 'rifter', 'Rifter', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Volvo (8 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'volvo';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('volvo_s60_' || floor(random() * 1000000), brand_id, 's60', 'S60', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('volvo_s90_' || floor(random() * 1000000), brand_id, 's90', 'S90', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('volvo_v60_' || floor(random() * 1000000), brand_id, 'v60', 'V60', ARRAY['WAGON']::"BodyType"[], NOW(), NOW()),
            ('volvo_v90_' || floor(random() * 1000000), brand_id, 'v90', 'V90', ARRAY['WAGON']::"BodyType"[], NOW(), NOW()),
            ('volvo_xc40_' || floor(random() * 1000000), brand_id, 'xc40', 'XC40', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('volvo_xc60_' || floor(random() * 1000000), brand_id, 'xc60', 'XC60', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('volvo_xc90_' || floor(random() * 1000000), brand_id, 'xc90', 'XC90', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('volvo_c40_' || floor(random() * 1000000), brand_id, 'c40', 'C40', ARRAY['COUPE', 'CROSSOVER']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Lexus (8 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'lexus';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('lexus_es_' || floor(random() * 1000000), brand_id, 'es', 'ES', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('lexus_is_' || floor(random() * 1000000), brand_id, 'is', 'IS', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('lexus_ls_' || floor(random() * 1000000), brand_id, 'ls', 'LS', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('lexus_nx_' || floor(random() * 1000000), brand_id, 'nx', 'NX', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('lexus_rx_' || floor(random() * 1000000), brand_id, 'rx', 'RX', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('lexus_lx_' || floor(random() * 1000000), brand_id, 'lx', 'LX', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('lexus_ux_' || floor(random() * 1000000), brand_id, 'ux', 'UX', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('lexus_lc_' || floor(random() * 1000000), brand_id, 'lc', 'LC', ARRAY['COUPE']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Mitsubishi (6 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'mitsubishi';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('mitsubishi_lancer_' || floor(random() * 1000000), brand_id, 'lancer', 'Lancer', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('mitsubishi_outlander_' || floor(random() * 1000000), brand_id, 'outlander', 'Outlander', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('mitsubishi_pajero_' || floor(random() * 1000000), brand_id, 'pajero', 'Pajero', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('mitsubishi_pajero_sport_' || floor(random() * 1000000), brand_id, 'pajero-sport', 'Pajero Sport', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('mitsubishi_eclipse_cross_' || floor(random() * 1000000), brand_id, 'eclipse-cross', 'Eclipse Cross', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('mitsubishi_asx_' || floor(random() * 1000000), brand_id, 'asx', 'ASX', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Mazda (7 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'mazda';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('mazda_mazda3_' || floor(random() * 1000000), brand_id, 'mazda3', 'Mazda3', ARRAY['SEDAN', 'HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('mazda_mazda6_' || floor(random() * 1000000), brand_id, 'mazda6', 'Mazda6', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('mazda_cx3_' || floor(random() * 1000000), brand_id, 'cx-3', 'CX-3', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('mazda_cx30_' || floor(random() * 1000000), brand_id, 'cx-30', 'CX-30', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('mazda_cx5_' || floor(random() * 1000000), brand_id, 'cx-5', 'CX-5', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('mazda_cx60_' || floor(random() * 1000000), brand_id, 'cx-60', 'CX-60', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('mazda_mx5_' || floor(random() * 1000000), brand_id, 'mx-5', 'MX-5', ARRAY['CABRIO']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Škoda (6 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'skoda';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('skoda_octavia_' || floor(random() * 1000000), brand_id, 'octavia', 'Octavia', ARRAY['SEDAN', 'LIFTBACK']::"BodyType"[], NOW(), NOW()),
            ('skoda_superb_' || floor(random() * 1000000), brand_id, 'superb', 'Superb', ARRAY['SEDAN', 'LIFTBACK']::"BodyType"[], NOW(), NOW()),
            ('skoda_rapid_' || floor(random() * 1000000), brand_id, 'rapid', 'Rapid', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('skoda_karoq_' || floor(random() * 1000000), brand_id, 'karoq', 'Karoq', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('skoda_kodiaq_' || floor(random() * 1000000), brand_id, 'kodiaq', 'Kodiaq', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('skoda_kamiq_' || floor(random() * 1000000), brand_id, 'kamiq', 'Kamiq', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Chery (5 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'chery';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('chery_tiggo4_' || floor(random() * 1000000), brand_id, 'tiggo-4', 'Tiggo 4', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('chery_tiggo7_' || floor(random() * 1000000), brand_id, 'tiggo-7', 'Tiggo 7', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('chery_tiggo8_' || floor(random() * 1000000), brand_id, 'tiggo-8', 'Tiggo 8', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('chery_arrizo8_' || floor(random() * 1000000), brand_id, 'arrizo-8', 'Arrizo 8', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('chery_omoda_c5_' || floor(random() * 1000000), brand_id, 'omoda-c5', 'Omoda C5', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Subaru (6 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'subaru';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('subaru_impreza_' || floor(random() * 1000000), brand_id, 'impreza', 'Impreza', ARRAY['SEDAN', 'HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('subaru_legacy_' || floor(random() * 1000000), brand_id, 'legacy', 'Legacy', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('subaru_outback_' || floor(random() * 1000000), brand_id, 'outback', 'Outback', ARRAY['WAGON', 'CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('subaru_forester_' || floor(random() * 1000000), brand_id, 'forester', 'Forester', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('subaru_crosstrek_' || floor(random() * 1000000), brand_id, 'crosstrek', 'Crosstrek', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('subaru_wrx_' || floor(random() * 1000000), brand_id, 'wrx', 'WRX', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Итоговая проверка всех топ-20 брендов
SELECT b.name, COUNT(m.id) as models_count
FROM "Brand" b
LEFT JOIN "Model" m ON b.id = m."brandId"
WHERE b.slug IN ('toyota', 'lada', 'mercedes-benz', 'bmw', 'nissan', 'audi', 'volkswagen', 'hyundai', 'kia', 'ford', 'chevrolet', 'renault', 'peugeot', 'volvo', 'lexus', 'mitsubishi', 'mazda', 'skoda', 'chery', 'subaru')
GROUP BY b.id, b.name
ORDER BY models_count DESC;
