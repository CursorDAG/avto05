-- Extended models seed part 2 (Audi, Volkswagen, Hyundai, Kia, Ford, Chevrolet)

-- Audi (15 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'audi';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('audi_a3_' || floor(random() * 1000000), brand_id, 'a3', 'A3', ARRAY['HATCHBACK', 'SEDAN']::"BodyType"[], NOW(), NOW()),
            ('audi_a5_' || floor(random() * 1000000), brand_id, 'a5', 'A5', ARRAY['COUPE', 'LIFTBACK']::"BodyType"[], NOW(), NOW()),
            ('audi_a6_' || floor(random() * 1000000), brand_id, 'a6', 'A6', ARRAY['SEDAN', 'WAGON']::"BodyType"[], NOW(), NOW()),
            ('audi_a7_' || floor(random() * 1000000), brand_id, 'a7', 'A7', ARRAY['LIFTBACK']::"BodyType"[], NOW(), NOW()),
            ('audi_a8_' || floor(random() * 1000000), brand_id, 'a8', 'A8', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('audi_q2_' || floor(random() * 1000000), brand_id, 'q2', 'Q2', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('audi_q3_' || floor(random() * 1000000), brand_id, 'q3', 'Q3', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('audi_q4_etron_' || floor(random() * 1000000), brand_id, 'q4-e-tron', 'Q4 e-tron', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('audi_q5_' || floor(random() * 1000000), brand_id, 'q5', 'Q5', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('audi_q7_' || floor(random() * 1000000), brand_id, 'q7', 'Q7', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('audi_q8_' || floor(random() * 1000000), brand_id, 'q8', 'Q8', ARRAY['COUPE', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('audi_etron_' || floor(random() * 1000000), brand_id, 'e-tron', 'e-tron', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('audi_etron_gt_' || floor(random() * 1000000), brand_id, 'e-tron-gt', 'e-tron GT', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('audi_tt_' || floor(random() * 1000000), brand_id, 'tt', 'TT', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('audi_r8_' || floor(random() * 1000000), brand_id, 'r8', 'R8', ARRAY['COUPE']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Volkswagen (15 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'volkswagen';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('vw_polo_' || floor(random() * 1000000), brand_id, 'polo', 'Polo', ARRAY['SEDAN', 'HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('vw_jetta_' || floor(random() * 1000000), brand_id, 'jetta', 'Jetta', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('vw_passat_' || floor(random() * 1000000), brand_id, 'passat', 'Passat', ARRAY['SEDAN', 'WAGON']::"BodyType"[], NOW(), NOW()),
            ('vw_tiguan_' || floor(random() * 1000000), brand_id, 'tiguan', 'Tiguan', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('vw_touareg_' || floor(random() * 1000000), brand_id, 'touareg', 'Touareg', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('vw_golf_' || floor(random() * 1000000), brand_id, 'golf', 'Golf', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('vw_arteon_' || floor(random() * 1000000), brand_id, 'arteon', 'Arteon', ARRAY['LIFTBACK']::"BodyType"[], NOW(), NOW()),
            ('vw_taos_' || floor(random() * 1000000), brand_id, 'taos', 'Taos', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('vw_troc_' || floor(random() * 1000000), brand_id, 't-roc', 'T-Roc', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('vw_tcross_' || floor(random() * 1000000), brand_id, 't-cross', 'T-Cross', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('vw_id3_' || floor(random() * 1000000), brand_id, 'id-3', 'ID.3', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('vw_id4_' || floor(random() * 1000000), brand_id, 'id-4', 'ID.4', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('vw_amarok_' || floor(random() * 1000000), brand_id, 'amarok', 'Amarok', ARRAY['PICKUP']::"BodyType"[], NOW(), NOW()),
            ('vw_multivan_' || floor(random() * 1000000), brand_id, 'multivan', 'Multivan', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW()),
            ('vw_caddy_' || floor(random() * 1000000), brand_id, 'caddy', 'Caddy', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Hyundai (12 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'hyundai';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('hyundai_solaris_' || floor(random() * 1000000), brand_id, 'solaris', 'Solaris', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('hyundai_elantra_' || floor(random() * 1000000), brand_id, 'elantra', 'Elantra', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('hyundai_sonata_' || floor(random() * 1000000), brand_id, 'sonata', 'Sonata', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('hyundai_tucson_' || floor(random() * 1000000), brand_id, 'tucson', 'Tucson', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('hyundai_santa_fe_' || floor(random() * 1000000), brand_id, 'santa-fe', 'Santa Fe', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('hyundai_palisade_' || floor(random() * 1000000), brand_id, 'palisade', 'Palisade', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('hyundai_kona_' || floor(random() * 1000000), brand_id, 'kona', 'Kona', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('hyundai_venue_' || floor(random() * 1000000), brand_id, 'venue', 'Venue', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('hyundai_i30_' || floor(random() * 1000000), brand_id, 'i30', 'i30', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('hyundai_ioniq5_' || floor(random() * 1000000), brand_id, 'ioniq-5', 'IONIQ 5', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('hyundai_ioniq6_' || floor(random() * 1000000), brand_id, 'ioniq-6', 'IONIQ 6', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('hyundai_staria_' || floor(random() * 1000000), brand_id, 'staria', 'Staria', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Kia (12 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'kia';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('kia_k5_' || floor(random() * 1000000), brand_id, 'k5', 'K5', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('kia_cerato_' || floor(random() * 1000000), brand_id, 'cerato', 'Cerato', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('kia_optima_' || floor(random() * 1000000), brand_id, 'optima', 'Optima', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('kia_sportage_' || floor(random() * 1000000), brand_id, 'sportage', 'Sportage', ARRAY['CROSSOVER', 'SUV']::"BodyType"[], NOW(), NOW()),
            ('kia_sorento_' || floor(random() * 1000000), brand_id, 'sorento', 'Sorento', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('kia_seltos_' || floor(random() * 1000000), brand_id, 'seltos', 'Seltos', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('kia_soul_' || floor(random() * 1000000), brand_id, 'soul', 'Soul', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('kia_stonic_' || floor(random() * 1000000), brand_id, 'stonic', 'Stonic', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('kia_picanto_' || floor(random() * 1000000), brand_id, 'picanto', 'Picanto', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('kia_ceed_' || floor(random() * 1000000), brand_id, 'ceed', 'Ceed', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('kia_ev6_' || floor(random() * 1000000), brand_id, 'ev6', 'EV6', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('kia_carnival_' || floor(random() * 1000000), brand_id, 'carnival', 'Carnival', ARRAY['MINIVAN']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Ford (12 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'ford';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('ford_focus_' || floor(random() * 1000000), brand_id, 'focus', 'Focus', ARRAY['SEDAN', 'HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('ford_mondeo_' || floor(random() * 1000000), brand_id, 'mondeo', 'Mondeo', ARRAY['SEDAN', 'LIFTBACK']::"BodyType"[], NOW(), NOW()),
            ('ford_fusion_' || floor(random() * 1000000), brand_id, 'fusion', 'Fusion', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('ford_mustang_' || floor(random() * 1000000), brand_id, 'mustang', 'Mustang', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('ford_explorer_' || floor(random() * 1000000), brand_id, 'explorer', 'Explorer', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('ford_edge_' || floor(random() * 1000000), brand_id, 'edge', 'Edge', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('ford_kuga_' || floor(random() * 1000000), brand_id, 'kuga', 'Kuga', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('ford_puma_' || floor(random() * 1000000), brand_id, 'puma', 'Puma', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('ford_ecosport_' || floor(random() * 1000000), brand_id, 'ecosport', 'EcoSport', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('ford_mach_e_' || floor(random() * 1000000), brand_id, 'mustang-mach-e', 'Mustang Mach-E', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('ford_f150_' || floor(random() * 1000000), brand_id, 'f-150', 'F-150', ARRAY['PICKUP']::"BodyType"[], NOW(), NOW()),
            ('ford_ranger_' || floor(random() * 1000000), brand_id, 'ranger', 'Ranger', ARRAY['PICKUP']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Chevrolet (10 additional models)
DO $$
DECLARE
    brand_id TEXT;
BEGIN
    SELECT id INTO brand_id FROM "Brand" WHERE slug = 'chevrolet';
    IF brand_id IS NOT NULL THEN
        INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
        VALUES
            ('chevy_cruze_' || floor(random() * 1000000), brand_id, 'cruze', 'Cruze', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('chevy_malibu_' || floor(random() * 1000000), brand_id, 'malibu', 'Malibu', ARRAY['SEDAN']::"BodyType"[], NOW(), NOW()),
            ('chevy_camaro_' || floor(random() * 1000000), brand_id, 'camaro', 'Camaro', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('chevy_corvette_' || floor(random() * 1000000), brand_id, 'corvette', 'Corvette', ARRAY['COUPE']::"BodyType"[], NOW(), NOW()),
            ('chevy_tahoe_' || floor(random() * 1000000), brand_id, 'tahoe', 'Tahoe', ARRAY['SUV']::"BodyType"[], NOW(), NOW()),
            ('chevy_traverse_' || floor(random() * 1000000), brand_id, 'traverse', 'Traverse', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('chevy_equinox_' || floor(random() * 1000000), brand_id, 'equinox', 'Equinox', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('chevy_blazer_' || floor(random() * 1000000), brand_id, 'blazer', 'Blazer', ARRAY['CROSSOVER']::"BodyType"[], NOW(), NOW()),
            ('chevy_bolt_' || floor(random() * 1000000), brand_id, 'bolt-ev', 'Bolt EV', ARRAY['HATCHBACK']::"BodyType"[], NOW(), NOW()),
            ('chevy_silverado_' || floor(random() * 1000000), brand_id, 'silverado', 'Silverado', ARRAY['PICKUP']::"BodyType"[], NOW(), NOW())
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Проверка результатов
SELECT b.name, COUNT(m.id) as models_count
FROM "Brand" b
LEFT JOIN "Model" m ON b.id = m."brandId"
WHERE b.slug IN ('audi', 'volkswagen', 'hyundai', 'kia', 'ford', 'chevrolet')
GROUP BY b.id, b.name
ORDER BY models_count DESC;
