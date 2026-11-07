-- Extended models seed for top brands
-- Run: docker exec -i avto05-postgres psql -U avto05 -d avto05 < seed-models-extended.sql

-- Helper function to generate cuid2-like IDs
CREATE OR REPLACE FUNCTION generate_cuid() RETURNS TEXT AS $$
DECLARE
    chars TEXT := 'abcdefghijklmnopqrstuvwxyz0123456789';
    result TEXT := '';
    i INT;
BEGIN
    FOR i IN 1..25 LOOP
        result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
    END LOOP;
    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Toyota models
INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
SELECT
    generate_cuid(),
    (SELECT id FROM "Brand" WHERE slug = 'toyota'),
    slug,
    name,
    ARRAY[bodyType]::text[],
    NOW(),
    NOW()
FROM (VALUES
    ('land-cruiser', 'Land Cruiser', 'SUV'),
    ('rav4', 'RAV4', 'CROSSOVER'),
    ('corolla', 'Corolla', 'SEDAN'),
    ('highlander', 'Highlander', 'CROSSOVER'),
    ('prado', 'Land Cruiser Prado', 'SUV'),
    ('fortuner', 'Fortuner', 'SUV'),
    ('alphard', 'Alphard', 'MINIVAN'),
    ('hilux', 'Hilux', 'PICKUP'),
    ('tundra', 'Tundra', 'PICKUP'),
    ('c-hr', 'C-HR', 'CROSSOVER'),
    ('yaris', 'Yaris', 'HATCHBACK'),
    ('auris', 'Auris', 'HATCHBACK'),
    ('avensis', 'Avensis', 'SEDAN'),
    ('verso', 'Verso', 'MINIVAN'),
    ('supra', 'Supra', 'COUPE'),
    ('celica', 'Celica', 'COUPE'),
    ('4runner', '4Runner', 'SUV'),
    ('sequoia', 'Sequoia', 'SUV'),
    ('sienna', 'Sienna', 'MINIVAN'),
    ('venza', 'Venza', 'CROSSOVER')
) AS t(slug, name, bodyType)
WHERE NOT EXISTS (
    SELECT 1 FROM "Model" m
    WHERE m."brandId" = (SELECT id FROM "Brand" WHERE slug = 'toyota')
    AND m.slug = t.slug
);

-- LADA models
INSERT INTO "Model" (id, "brandId", slug, name, "bodyTypes", "createdAt", "updatedAt")
SELECT
    generate_cuid(),
    (SELECT id FROM "Brand" WHERE slug = 'lada'),
    slug,
    name,
    ARRAY[bodyType]::text[],
    NOW(),
    NOW()
FROM (VALUES
    ('granta', 'Granta', 'SEDAN'),
    ('kalina', 'Kalina', 'SEDAN'),
    ('priora', 'Priora', 'SEDAN'),
    ('largus', 'Largus', 'WAGON'),
    ('xray', 'XRAY', 'CROSSOVER'),
    ('2107', '2107', 'SEDAN'),
    ('2114', '2114', 'HATCHBACK'),
    ('2110', '2110', 'SEDAN'),
    ('2112', '2112', 'HATCHBACK'),
    ('2115', '2115', 'SEDAN')
