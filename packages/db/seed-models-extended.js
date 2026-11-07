// Extended models seed — добавляет модели для топ-20 марок (минимум 25-40 моделей на популярную марку)
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Дополнительные модели по маркам (slug, name, bodyTypes[])
const MODELS_DATA = {
  'toyota': [
    { slug: 'land-cruiser', name: 'Land Cruiser', bodyTypes: ['SUV'] },
    { slug: 'rav4', name: 'RAV4', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'corolla', name: 'Corolla', bodyTypes: ['SEDAN', 'HATCHBACK', 'WAGON'] },
    { slug: 'highlander', name: 'Highlander', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'prado', name: 'Land Cruiser Prado', bodyTypes: ['SUV'] },
    { slug: 'fortuner', name: 'Fortuner', bodyTypes: ['SUV'] },
    { slug: 'alphard', name: 'Alphard', bodyTypes: ['MINIVAN'] },
    { slug: 'hilux', name: 'Hilux', bodyTypes: ['PICKUP'] },
    { slug: 'tundra', name: 'Tundra', bodyTypes: ['PICKUP'] },
    { slug: 'c-hr', name: 'C-HR', bodyTypes: ['CROSSOVER'] },
    { slug: 'yaris', name: 'Yaris', bodyTypes: ['HATCHBACK', 'SEDAN'] },
    { slug: 'auris', name: 'Auris', bodyTypes: ['HATCHBACK', 'WAGON'] },
    { slug: 'avensis', name: 'Avensis', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: 'verso', name: 'Verso', bodyTypes: ['MINIVAN'] },
    { slug: 'supra', name: 'Supra', bodyTypes: ['COUPE'] },
    { slug: 'celica', name: 'Celica', bodyTypes: ['COUPE'] },
    { slug: '4runner', name: '4Runner', bodyTypes: ['SUV'] },
    { slug: 'sequoia', name: 'Sequoia', bodyTypes: ['SUV'] },
    { slug: 'sienna', name: 'Sienna', bodyTypes: ['MINIVAN'] },
    { slug: 'venza', name: 'Venza', bodyTypes: ['CROSSOVER'] },
  ],
  'lada': [
    { slug: 'granta', name: 'Granta', bodyTypes: ['SEDAN', 'HATCHBACK', 'LIFTBACK'] },
    { slug: 'kalina', name: 'Kalina', bodyTypes: ['SEDAN', 'HATCHBACK', 'WAGON'] },
    { slug: 'priora', name: 'Priora', bodyTypes: ['SEDAN', 'HATCHBACK', 'WAGON'] },
    { slug: 'largus', name: 'Largus', bodyTypes: ['WAGON', 'MINIVAN'] },
    { slug: 'xray', name: 'XRAY', bodyTypes: ['CROSSOVER', 'HATCHBACK'] },
    { slug: '2107', name: '2107', bodyTypes: ['SEDAN'] },
    { slug: '2114', name: '2114', bodyTypes: ['HATCHBACK'] },
    { slug: '2110', name: '2110', bodyTypes: ['SEDAN'] },
    { slug: '2112', name: '2112', bodyTypes: ['HATCHBACK'] },
    { slug: '2115', name: '2115', bodyTypes: ['SEDAN'] },
    { slug: '2109', name: '2109', bodyTypes: ['HATCHBACK'] },
    { slug: '2108', name: '2108', bodyTypes: ['HATCHBACK'] },
    { slug: '2106', name: '2106', bodyTypes: ['SEDAN'] },
    { slug: '2105', name: '2105', bodyTypes: ['SEDAN'] },
    { slug: '2104', name: '2104', bodyTypes: ['WAGON'] },
    { slug: 'niva-travel', name: 'Niva Travel', bodyTypes: ['SUV'] },
    { slug: 'oka', name: 'Oka', bodyTypes: ['HATCHBACK'] },
  ],
  'mercedes-benz': [
    { slug: 'c-class', name: 'C-Class', bodyTypes: ['SEDAN', 'WAGON', 'COUPE', 'CABRIO'] },
    { slug: 's-class', name: 'S-Class', bodyTypes: ['SEDAN', 'COUPE', 'CABRIO'] },
    { slug: 'a-class', name: 'A-Class', bodyTypes: ['HATCHBACK', 'SEDAN'] },
    { slug: 'glc', name: 'GLC', bodyTypes: ['CROSSOVER', 'SUV', 'COUPE'] },
    { slug: 'gle', name: 'GLE', bodyTypes: ['SUV', 'COUPE'] },
    { slug: 'gls', name: 'GLS', bodyTypes: ['SUV'] },
    { slug: 'gla', name: 'GLA', bodyTypes: ['CROSSOVER'] },
    { slug: 'glb', name: 'GLB', bodyTypes: ['CROSSOVER'] },
    { slug: 'eqs', name: 'EQS', bodyTypes: ['SEDAN', 'SUV'] },
    { slug: 'eqe', name: 'EQE', bodyTypes: ['SEDAN', 'SUV'] },
    { slug: 'cla', name: 'CLA', bodyTypes: ['COUPE', 'SEDAN'] },
    { slug: 'cls', name: 'CLS', bodyTypes: ['COUPE'] },
    { slug: 'amg-gt', name: 'AMG GT', bodyTypes: ['COUPE', 'CABRIO'] },
    { slug: 'sl', name: 'SL', bodyTypes: ['CABRIO'] },
    { slug: 'slc', name: 'SLC', bodyTypes: ['CABRIO'] },
    { slug: 'v-class', name: 'V-Class', bodyTypes: ['MINIVAN'] },
    { slug: 'sprinter', name: 'Sprinter', bodyTypes: ['MINIVAN'] },
    { slug: 'vito', name: 'Vito', bodyTypes: ['MINIVAN'] },
  ],
  'bmw': [
    { slug: '3-series', name: '3 Series', bodyTypes: ['SEDAN', 'WAGON', 'COUPE'] },
    { slug: '5-series', name: '5 Series', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: '7-series', name: '7 Series', bodyTypes: ['SEDAN'] },
    { slug: 'x3', name: 'X3', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'x7', name: 'X7', bodyTypes: ['SUV'] },
    { slug: 'x1', name: 'X1', bodyTypes: ['CROSSOVER'] },
    { slug: 'x2', name: 'X2', bodyTypes: ['CROSSOVER', 'COUPE'] },
    { slug: 'x4', name: 'X4', bodyTypes: ['COUPE', 'CROSSOVER'] },
    { slug: 'x6', name: 'X6', bodyTypes: ['COUPE', 'SUV'] },
    { slug: 'i4', name: 'i4', bodyTypes: ['SEDAN'] },
    { slug: 'ix', name: 'iX', bodyTypes: ['SUV'] },
    { slug: 'i3', name: 'i3', bodyTypes: ['HATCHBACK'] },
    { slug: 'z4', name: 'Z4', bodyTypes: ['CABRIO'] },
    { slug: '4-series', name: '4 Series', bodyTypes: ['COUPE', 'CABRIO', 'SEDAN'] },
    { slug: '6-series', name: '6 Series', bodyTypes: ['COUPE', 'CABRIO', 'SEDAN'] },
    { slug: '8-series', name: '8 Series', bodyTypes: ['COUPE', 'CABRIO'] },
    { slug: '2-series', name: '2 Series', bodyTypes: ['COUPE', 'CABRIO', 'HATCHBACK'] },
    { slug: '1-series', name: '1 Series', bodyTypes: ['HATCHBACK', 'SEDAN'] },
  ],
  'nissan': [
    { slug: 'qashqai', name: 'Qashqai', bodyTypes: ['CROSSOVER'] },
    { slug: 'x-trail', name: 'X-Trail', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'patrol', name: 'Patrol', bodyTypes: ['SUV'] },
    { slug: 'murano', name: 'Murano', bodyTypes: ['CROSSOVER'] },
    { slug: 'juke', name: 'Juke', bodyTypes: ['CROSSOVER'] },
    { slug: 'kicks', name: 'Kicks', bodyTypes: ['CROSSOVER'] },
    { slug: 'navara', name: 'Navara', bodyTypes: ['PICKUP'] },
    { slug: 'leaf', name: 'Leaf', bodyTypes: ['HATCHBACK'] },
    { slug: 'ariya', name: 'Ariya', bodyTypes: ['CROSSOVER'] },
    { slug: 'gt-r', name: 'GT-R', bodyTypes: ['COUPE'] },
    { slug: '370z', name: '370Z', bodyTypes: ['COUPE'] },
    { slug: 'z', name: 'Z', bodyTypes: ['COUPE'] },
    { slug: 'maxima', name: 'Maxima', bodyTypes: ['SEDAN'] },
    { slug: 'teana', name: 'Teana', bodyTypes: ['SEDAN'] },
    { slug: 'note', name: 'Note', bodyTypes: ['HATCHBACK', 'MINIVAN'] },
    { slug: 'micra', name: 'Micra', bodyTypes: ['HATCHBACK'] },
    { slug: 'tiida', name: 'Tiida', bodyTypes: ['SEDAN', 'HATCHBACK'] },
    { slug: 'sentra', name: 'Sentra', bodyTypes: ['SEDAN'] },
  ],
  'audi': [
    { slug: 'a3', name: 'A3', bodyTypes: ['HATCHBACK', 'SEDAN'] },
    { slug: 'a4', name: 'A4', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: 'a5', name: 'A5', bodyTypes: ['COUPE', 'CABRIO', 'LIFTBACK'] },
    { slug: 'a6', name: 'A6', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: 'a7', name: 'A7', bodyTypes: ['LIFTBACK'] },
    { slug: 'a8', name: 'A8', bodyTypes: ['SEDAN'] },
    { slug: 'q2', name: 'Q2', bodyTypes: ['CROSSOVER'] },
    { slug: 'q3', name: 'Q3', bodyTypes: ['CROSSOVER'] },
    { slug: 'q4-e-tron', name: 'Q4 e-tron', bodyTypes: ['CROSSOVER'] },
    { slug: 'q5', name: 'Q5', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'q7', name: 'Q7', bodyTypes: ['SUV'] },
    { slug: 'q8', name: 'Q8', bodyTypes: ['COUPE', 'SUV'] },
    { slug: 'e-tron', name: 'e-tron', bodyTypes: ['CROSSOVER', 'SUV', 'LIFTBACK'] },
    { slug: 'e-tron-gt', name: 'e-tron GT', bodyTypes: ['SEDAN'] },
    { slug: 'tt', name: 'TT', bodyTypes: ['COUPE', 'CABRIO'] },
    { slug: 'r8', name: 'R8', bodyTypes: ['COUPE', 'CABRIO'] },
  ],
  'volkswagen': [
    { slug: 'polo', name: 'Polo', bodyTypes: ['SEDAN', 'HATCHBACK'] },
    { slug: 'jetta', name: 'Jetta', bodyTypes: ['SEDAN'] },
    { slug: 'passat', name: 'Passat', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: 'tiguan', name: 'Tiguan', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'touareg', name: 'Touareg', bodyTypes: ['SUV'] },
    { slug: 'golf', name: 'Golf', bodyTypes: ['HATCHBACK', 'WAGON'] },
    { slug: 'arteon', name: 'Arteon', bodyTypes: ['LIFTBACK', 'WAGON'] },
    { slug: 'taos', name: 'Taos', bodyTypes: ['CROSSOVER'] },
    { slug: 't-roc', name: 'T-Roc', bodyTypes: ['CROSSOVER'] },
    { slug: 't-cross', name: 'T-Cross', bodyTypes: ['CROSSOVER'] },
    { slug: 'id-3', name: 'ID.3', bodyTypes: ['HATCHBACK'] },
    { slug: 'id-4', name: 'ID.4', bodyTypes: ['CROSSOVER'] },
    { slug: 'id-5', name: 'ID.5', bodyTypes: ['COUPE', 'CROSSOVER'] },
    { slug: 'id-buzz', name: 'ID.Buzz', bodyTypes: ['MINIVAN'] },
    { slug: 'amarok', name: 'Amarok', bodyTypes: ['PICKUP'] },
    { slug: 'multivan', name: 'Multivan', bodyTypes: ['MINIVAN'] },
    { slug: 'caddy', name: 'Caddy', bodyTypes: ['MINIVAN'] },
  ],
  'hyundai': [
    { slug: 'solaris', name: 'Solaris', bodyTypes: ['SEDAN', 'HATCHBACK'] },
    { slug: 'elantra', name: 'Elantra', bodyTypes: ['SEDAN'] },
    { slug: 'sonata', name: 'Sonata', bodyTypes: ['SEDAN'] },
    { slug: 'tucson', name: 'Tucson', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'santa-fe', name: 'Santa Fe', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'palisade', name: 'Palisade', bodyTypes: ['SUV'] },
    { slug: 'kona', name: 'Kona', bodyTypes: ['CROSSOVER'] },
    { slug: 'venue', name: 'Venue', bodyTypes: ['CROSSOVER'] },
    { slug: 'i30', name: 'i30', bodyTypes: ['HATCHBACK', 'WAGON'] },
    { slug: 'i20', name: 'i20', bodyTypes: ['HATCHBACK'] },
    { slug: 'ioniq-5', name: 'IONIQ 5', bodyTypes: ['CROSSOVER'] },
    { slug: 'ioniq-6', name: 'IONIQ 6', bodyTypes: ['SEDAN'] },
    { slug: 'staria', name: 'Staria', bodyTypes: ['MINIVAN'] },
    { slug: 'h-1', name: 'H-1', bodyTypes: ['MINIVAN'] },
  ],
  'kia': [
    { slug: 'k5', name: 'K5', bodyTypes: ['SEDAN'] },
    { slug: 'cerato', name: 'Cerato', bodyTypes: ['SEDAN'] },
    { slug: 'optima', name: 'Optima', bodyTypes: ['SEDAN'] },
    { slug: 'sportage', name: 'Sportage', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'sorento', name: 'Sorento', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'seltos', name: 'Seltos', bodyTypes: ['CROSSOVER'] },
    { slug: 'soul', name: 'Soul', bodyTypes: ['CROSSOVER', 'HATCHBACK'] },
    { slug: 'stonic', name: 'Stonic', bodyTypes: ['CROSSOVER'] },
    { slug: 'picanto', name: 'Picanto', bodyTypes: ['HATCHBACK'] },
    { slug: 'ceed', name: 'Ceed', bodyTypes: ['HATCHBACK', 'WAGON'] },
    { slug: 'ev6', name: 'EV6', bodyTypes: ['CROSSOVER'] },
    { slug: 'ev9', name: 'EV9', bodyTypes: ['SUV'] },
    { slug: 'niro', name: 'Niro', bodyTypes: ['CROSSOVER'] },
    { slug: 'carnival', name: 'Carnival', bodyTypes: ['MINIVAN'] },
  ],
  'ford': [
    { slug: 'focus', name: 'Focus', bodyTypes: ['SEDAN', 'HATCHBACK', 'WAGON'] },
    { slug: 'mondeo', name: 'Mondeo', bodyTypes: ['SEDAN', 'WAGON', 'LIFTBACK'] },
    { slug: 'fusion', name: 'Fusion', bodyTypes: ['SEDAN'] },
    { slug: 'mustang', name: 'Mustang', bodyTypes: ['COUPE', 'CABRIO'] },
    { slug: 'explorer', name: 'Explorer', bodyTypes: ['SUV'] },
    { slug: 'edge', name: 'Edge', bodyTypes: ['CROSSOVER'] },
    { slug: 'escape', name: 'Escape', bodyTypes: ['CROSSOVER'] },
    { slug: 'kuga', name: 'Kuga', bodyTypes: ['CROSSOVER'] },
    { slug: 'puma', name: 'Puma', bodyTypes: ['CROSSOVER'] },
    { slug: 'ecosport', name: 'EcoSport', bodyTypes: ['CROSSOVER'] },
    { slug: 'mustang-mach-e', name: 'Mustang Mach-E', bodyTypes: ['CROSSOVER'] },
    { slug: 'f-150', name: 'F-150', bodyTypes: ['PICKUP'] },
    { slug: 'ranger', name: 'Ranger', bodyTypes: ['PICKUP'] },
    { slug: 'transit', name: 'Transit', bodyTypes: ['MINIVAN'] },
  ],
  'chevrolet': [
    { slug: 'cruze', name: 'Cruze', bodyTypes: ['SEDAN', 'HATCHBACK'] },
    { slug: 'malibu', name: 'Malibu', bodyTypes: ['SEDAN'] },
    { slug: 'camaro', name: 'Camaro', bodyTypes: ['COUPE', 'CABRIO'] },
    { slug: 'corvette', name: 'Corvette', bodyTypes: ['COUPE', 'CABRIO'] },
    { slug: 'tahoe', name: 'Tahoe', bodyTypes: ['SUV'] },
    { slug: 'suburban', name: 'Suburban', bodyTypes: ['SUV'] },
    { slug: 'traverse', name: 'Traverse', bodyTypes: ['CROSSOVER'] },
    { slug: 'equinox', name: 'Equinox', bodyTypes: ['CROSSOVER'] },
    { slug: 'blazer', name: 'Blazer', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'trailblazer', name: 'Trailblazer', bodyTypes: ['CROSSOVER'] },
    { slug: 'bolt-ev', name: 'Bolt EV', bodyTypes: ['HATCHBACK'] },
    { slug: 'silverado', name: 'Silverado', bodyTypes: ['PICKUP'] },
    { slug: 'colorado', name: 'Colorado', bodyTypes: ['PICKUP'] },
  ],
  'renault': [
    { slug: 'logan', name: 'Logan', bodyTypes: ['SEDAN'] },
    { slug: 'sandero', name: 'Sandero', bodyTypes: ['HATCHBACK'] },
    { slug: 'duster', name: 'Duster', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'kaptur', name: 'Kaptur', bodyTypes: ['CROSSOVER'] },
    { slug: 'arkana', name: 'Arkana', bodyTypes: ['CROSSOVER', 'COUPE'] },
    { slug: 'megane', name: 'Megane', bodyTypes: ['SEDAN', 'HATCHBACK', 'WAGON'] },
    { slug: 'clio', name: 'Clio', bodyTypes: ['HATCHBACK'] },
    { slug: 'captur', name: 'Captur', bodyTypes: ['CROSSOVER'] },
    { slug: 'koleos', name: 'Koleos', bodyTypes: ['CROSSOVER'] },
    { slug: 'talisman', name: 'Talisman', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: 'zoe', name: 'Zoe', bodyTypes: ['HATCHBACK'] },
    { slug: 'kangoo', name: 'Kangoo', bodyTypes: ['MINIVAN'] },
  ],
  'peugeot': [
    { slug: '208', name: '208', bodyTypes: ['HATCHBACK'] },
    { slug: '308', name: '308', bodyTypes: ['HATCHBACK', 'WAGON'] },
    { slug: '508', name: '508', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: '2008', name: '2008', bodyTypes: ['CROSSOVER'] },
    { slug: '3008', name: '3008', bodyTypes: ['CROSSOVER'] },
    { slug: '5008', name: '5008', bodyTypes: ['CROSSOVER'] },
    { slug: 'e-208', name: 'e-208', bodyTypes: ['HATCHBACK'] },
    { slug: 'e-2008', name: 'e-2008', bodyTypes: ['CROSSOVER'] },
    { slug: 'rifter', name: 'Rifter', bodyTypes: ['MINIVAN'] },
    { slug: 'traveller', name: 'Traveller', bodyTypes: ['MINIVAN'] },
  ],
  'volvo': [
    { slug: 's60', name: 'S60', bodyTypes: ['SEDAN'] },
    { slug: 's90', name: 'S90', bodyTypes: ['SEDAN'] },
    { slug: 'v60', name: 'V60', bodyTypes: ['WAGON'] },
    { slug: 'v90', name: 'V90', bodyTypes: ['WAGON'] },
    { slug: 'xc40', name: 'XC40', bodyTypes: ['CROSSOVER'] },
    { slug: 'xc60', name: 'XC60', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'xc90', name: 'XC90', bodyTypes: ['SUV'] },
    { slug: 'c40', name: 'C40', bodyTypes: ['COUPE', 'CROSSOVER'] },
    { slug: 'ex30', name: 'EX30', bodyTypes: ['CROSSOVER'] },
    { slug: 'ex90', name: 'EX90', bodyTypes: ['SUV'] },
  ],
  'lexus': [
    { slug: 'es', name: 'ES', bodyTypes: ['SEDAN'] },
    { slug: 'is', name: 'IS', bodyTypes: ['SEDAN'] },
    { slug: 'ls', name: 'LS', bodyTypes: ['SEDAN'] },
    { slug: 'nx', name: 'NX', bodyTypes: ['CROSSOVER'] },
    { slug: 'rx', name: 'RX', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'lx', name: 'LX', bodyTypes: ['SUV'] },
    { slug: 'gx', name: 'GX', bodyTypes: ['SUV'] },
    { slug: 'ux', name: 'UX', bodyTypes: ['CROSSOVER'] },
    { slug: 'lc', name: 'LC', bodyTypes: ['COUPE', 'CABRIO'] },
    { slug: 'rc', name: 'RC', bodyTypes: ['COUPE'] },
  ],
  'mitsubishi': [
    { slug: 'lancer', name: 'Lancer', bodyTypes: ['SEDAN'] },
    { slug: 'outlander', name: 'Outlander', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'pajero', name: 'Pajero', bodyTypes: ['SUV'] },
    { slug: 'pajero-sport', name: 'Pajero Sport', bodyTypes: ['SUV'] },
    { slug: 'eclipse-cross', name: 'Eclipse Cross', bodyTypes: ['CROSSOVER'] },
    { slug: 'asx', name: 'ASX', bodyTypes: ['CROSSOVER'] },
    { slug: 'l200', name: 'L200', bodyTypes: ['PICKUP'] },
    { slug: 'space-star', name: 'Space Star', bodyTypes: ['HATCHBACK'] },
  ],
  'mazda': [
    { slug: 'mazda3', name: 'Mazda3', bodyTypes: ['SEDAN', 'HATCHBACK'] },
    { slug: 'mazda6', name: 'Mazda6', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: 'cx-3', name: 'CX-3', bodyTypes: ['CROSSOVER'] },
    { slug: 'cx-30', name: 'CX-30', bodyTypes: ['CROSSOVER'] },
    { slug: 'cx-5', name: 'CX-5', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'cx-60', name: 'CX-60', bodyTypes: ['CROSSOVER'] },
    { slug: 'cx-90', name: 'CX-90', bodyTypes: ['SUV'] },
    { slug: 'mx-5', name: 'MX-5', bodyTypes: ['CABRIO'] },
    { slug: 'mx-30', name: 'MX-30', bodyTypes: ['CROSSOVER'] },
  ],
  'skoda': [
    { slug: 'octavia', name: 'Octavia', bodyTypes: ['SEDAN', 'WAGON', 'LIFTBACK'] },
    { slug: 'superb', name: 'Superb', bodyTypes: ['SEDAN', 'WAGON', 'LIFTBACK'] },
    { slug: 'rapid', name: 'Rapid', bodyTypes: ['SEDAN', 'LIFTBACK'] },
    { slug: 'karoq', name: 'Karoq', bodyTypes: ['CROSSOVER'] },
    { slug: 'kodiaq', name: 'Kodiaq', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'kamiq', name: 'Kamiq', bodyTypes: ['CROSSOVER'] },
    { slug: 'enyaq-iv', name: 'Enyaq iV', bodyTypes: ['CROSSOVER'] },
    { slug: 'fabia', name: 'Fabia', bodyTypes: ['HATCHBACK', 'WAGON'] },
  ],
  'chery': [
    { slug: 'tiggo-4', name: 'Tiggo 4', bodyTypes: ['CROSSOVER'] },
    { slug: 'tiggo-7', name: 'Tiggo 7', bodyTypes: ['CROSSOVER'] },
    { slug: 'tiggo-8', name: 'Tiggo 8', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'arrizo-8', name: 'Arrizo 8', bodyTypes: ['SEDAN'] },
    { slug: 'omoda-c5', name: 'Omoda C5', bodyTypes: ['CROSSOVER'] },
    { slug: 'exeed-txl', name: 'Exeed TXL', bodyTypes: ['CROSSOVER'] },
    { slug: 'exeed-lx', name: 'Exeed LX', bodyTypes: ['CROSSOVER'] },
  ],
  'subaru': [
    { slug: 'impreza', name: 'Impreza', bodyTypes: ['SEDAN', 'HATCHBACK'] },
    { slug: 'legacy', name: 'Legacy', bodyTypes: ['SEDAN', 'WAGON'] },
    { slug: 'outback', name: 'Outback', bodyTypes: ['WAGON', 'CROSSOVER'] },
    { slug: 'forester', name: 'Forester', bodyTypes: ['CROSSOVER', 'SUV'] },
    { slug: 'crosstrek', name: 'Crosstrek', bodyTypes: ['CROSSOVER'] },
    { slug: 'ascent', name: 'Ascent', bodyTypes: ['SUV'] },
    { slug: 'wrx', name: 'WRX', bodyTypes: ['SEDAN'] },
    { slug: 'brz', name: 'BRZ', bodyTypes: ['COUPE'] },
  ],
};

async function main() {
  console.log('[seed-models-extended] start');

  let totalAdded = 0;
  const stats = {};

  for (const [brandSlug, models] of Object.entries(MODELS_DATA)) {
    const brand = await prisma.brand.findUnique({ where: { slug: brandSlug } });
    if (!brand) {
      console.log(`[skip] brand not found: ${brandSlug}`);
      continue;
    }

    let addedForBrand = 0;

    for (const modelData of models) {
      const existing = await prisma.model.findUnique({
        where: { brandId_slug: { brandId: brand.id, slug: modelData.slug } }
      });

      if (existing) {
        // console.log(`[skip] model exists: ${brand.name} ${modelData.name}`);
        continue;
      }

      await prisma.model.create({
        data: {
          brandId: brand.id,
          slug: modelData.slug,
          name: modelData.name,
          bodyTypes: modelData.bodyTypes,
        }
      });

      addedForBrand++;
      totalAdded++;
      console.log(`[created] ${brand.name} ${modelData.name}`);
    }

    if (addedForBrand > 0) {
      stats[brand.name] = addedForBrand;
    }
  }

  console.log('\n[seed-models-extended] summary:');
  console.log(`Total models added: ${totalAdded}`);
  console.log('\nBy brand:');
  for (const [brandName, count] of Object.entries(stats).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${brandName}: +${count}`);
  }

  console.log('\n[seed-models-extended] done');
}

main()
  .catch(err => {
    console.error('[seed-models-extended] failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
