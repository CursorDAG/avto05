// [track-W11] Parts foundation — seed дерева категорий запчастей.
// Идемпотентный upsert по slug. Корень: parts. Узлы первого уровня и
// репрезентативное второе уровневое подмножество (всего ~40 категорий).
import type { PrismaClient } from '@prisma/client';

interface AttributesField {
  name: string;
  type: 'enum' | 'string' | 'number' | 'boolean';
  label: string;
  required?: boolean;
  enum?: string;
  enumValues?: string[];
  maxLength?: number;
  min?: number;
  max?: number;
}

interface CategoryNode {
  slug: string;
  name: string;
  sortOrder: number;
  children?: CategoryNode[];
}

const BASE_FIELDS: AttributesField[] = [
  { name: 'condition', type: 'enum', label: 'Состояние', required: true, enum: 'PartCondition' },
  {
    name: 'originality',
    type: 'enum',
    label: 'Оригинальность',
    required: false,
    enum: 'PartOriginality',
  },
  { name: 'partNumber', type: 'string', label: 'Артикул / OEM-номер', maxLength: 40 },
  { name: 'partBrand', type: 'string', label: 'Производитель', maxLength: 64 },
];

const WHEEL_FIELDS: AttributesField[] = [
  ...BASE_FIELDS,
  { name: 'diameter', type: 'number', label: 'Диаметр (R)', required: true, min: 10, max: 24 },
  { name: 'width', type: 'number', label: 'Ширина, мм', required: true, min: 100, max: 355 },
  { name: 'profile', type: 'number', label: 'Профиль, %', min: 25, max: 85 },
  { name: 'loadIndex', type: 'number', label: 'Индекс нагрузки', min: 50, max: 150 },
  { name: 'speedIndex', type: 'string', label: 'Индекс скорости', maxLength: 2 },
  {
    name: 'season',
    type: 'enum',
    label: 'Сезонность',
    enum: 'WheelTireSeason',
  },
  { name: 'pcd', type: 'string', label: 'Сверловка (PCD)', maxLength: 16 },
  { name: 'offset', type: 'number', label: 'Вылет (ET)', min: -50, max: 100 },
];

const TREE: CategoryNode = {
  slug: 'parts',
  name: 'Запчасти',
  sortOrder: 100,
  children: [
    {
      slug: 'parts/engine',
      name: 'Двигатель и компоненты',
      sortOrder: 10,
      children: [
        { slug: 'parts/engine/engine-assy', name: 'Двигатель в сборе', sortOrder: 10 },
        { slug: 'parts/engine/heads', name: 'Головки блока', sortOrder: 20 },
        { slug: 'parts/engine/turbo', name: 'Турбины и компрессоры', sortOrder: 30 },
        { slug: 'parts/engine/timing', name: 'ГРМ и приводы', sortOrder: 40 },
        { slug: 'parts/engine/blocks', name: 'Блоки и поршневая', sortOrder: 50 },
      ],
    },
    {
      slug: 'parts/transmission',
      name: 'Трансмиссия (КПП, сцепление, карданы)',
      sortOrder: 20,
    },
    {
      slug: 'parts/suspension',
      name: 'Подвеска',
      sortOrder: 30,
    },
    {
      slug: 'parts/brakes',
      name: 'Тормозная система',
      sortOrder: 40,
      children: [
        { slug: 'parts/brakes/pads', name: 'Колодки', sortOrder: 10 },
        { slug: 'parts/brakes/discs', name: 'Диски и барабаны', sortOrder: 20 },
        { slug: 'parts/brakes/calipers', name: 'Суппорты', sortOrder: 30 },
        { slug: 'parts/brakes/abs', name: 'Блоки ABS и датчики', sortOrder: 40 },
      ],
    },
    {
      slug: 'parts/body',
      name: 'Кузовные детали',
      sortOrder: 50,
      children: [
        { slug: 'parts/body/bumpers', name: 'Бамперы', sortOrder: 10 },
        { slug: 'parts/body/doors', name: 'Двери', sortOrder: 20 },
        { slug: 'parts/body/hoods', name: 'Капоты', sortOrder: 30 },
        { slug: 'parts/body/fenders', name: 'Крылья', sortOrder: 40 },
        { slug: 'parts/body/mirrors', name: 'Зеркала', sortOrder: 50 },
      ],
    },
    {
      slug: 'parts/electrical',
      name: 'Электрика',
      sortOrder: 60,
      children: [
        { slug: 'parts/electrical/starters', name: 'Стартеры', sortOrder: 10 },
        { slug: 'parts/electrical/alternators', name: 'Генераторы', sortOrder: 20 },
        { slug: 'parts/electrical/batteries', name: 'Аккумуляторы', sortOrder: 30 },
        { slug: 'parts/electrical/sensors', name: 'Датчики и ЭБУ', sortOrder: 40 },
      ],
    },
    {
      slug: 'parts/interior',
      name: 'Салон',
      sortOrder: 70,
      children: [
        { slug: 'parts/interior/seats', name: 'Сиденья', sortOrder: 10 },
        { slug: 'parts/interior/steering', name: 'Рули и колонки', sortOrder: 20 },
        { slug: 'parts/interior/dashboards', name: 'Торпедо и панели', sortOrder: 30 },
      ],
    },
    {
      slug: 'parts/lighting',
      name: 'Освещение и оптика',
      sortOrder: 80,
      children: [
        { slug: 'parts/lighting/headlights', name: 'Фары', sortOrder: 10 },
        { slug: 'parts/lighting/tail-lights', name: 'Задние фонари', sortOrder: 20 },
        { slug: 'parts/lighting/bulbs', name: 'Лампы', sortOrder: 30 },
      ],
    },
    { slug: 'parts/exhaust', name: 'Выхлопная система', sortOrder: 90 },
    { slug: 'parts/cooling', name: 'Охлаждение (радиаторы, помпы)', sortOrder: 100 },
    { slug: 'parts/fuel', name: 'Топливная система', sortOrder: 110 },
    { slug: 'parts/filters-fluids', name: 'Фильтры и жидкости', sortOrder: 120 },
    {
      slug: 'parts/wheels-tires',
      name: 'Колёса, шины и диски',
      sortOrder: 130,
      children: [
        { slug: 'parts/wheels-tires/tires-summer', name: 'Шины летние', sortOrder: 10 },
        { slug: 'parts/wheels-tires/tires-winter', name: 'Шины зимние', sortOrder: 20 },
        { slug: 'parts/wheels-tires/wheels-alloy', name: 'Диски литые', sortOrder: 30 },
        { slug: 'parts/wheels-tires/wheels-steel', name: 'Диски штампованные', sortOrder: 40 },
      ],
    },
    { slug: 'parts/accessories', name: 'Аксессуары', sortOrder: 140 },
    { slug: 'parts/tools', name: 'Инструмент и оборудование', sortOrder: 150 },
    { slug: 'parts/other', name: 'Прочее', sortOrder: 999 },
  ],
};

function schemaFor(slug: string): { fields: AttributesField[] } {
  if (slug === 'parts/wheels-tires' || slug.startsWith('parts/wheels-tires/')) {
    return { fields: WHEEL_FIELDS };
  }
  if (slug === 'parts') return { fields: [] };
  return { fields: BASE_FIELDS };
}

async function upsertNode(
  prisma: PrismaClient,
  node: CategoryNode,
  parentId: string | null,
): Promise<void> {
  const attributesSchema = schemaFor(node.slug);
  const created = await prisma.category.upsert({
    where: { slug: node.slug },
    update: {
      name: node.name,
      parentId,
      attributesSchema: attributesSchema as unknown as object,
      sortOrder: node.sortOrder,
      isActive: true,
    },
    create: {
      slug: node.slug,
      name: node.name,
      parentId,
      attributesSchema: attributesSchema as unknown as object,
      sortOrder: node.sortOrder,
      isActive: true,
    },
  });
  if (node.children) {
    for (const child of node.children) {
      await upsertNode(prisma, child, created.id);
    }
  }
}

export async function seedPartsCategories(prisma: PrismaClient): Promise<{ count: number }> {
  let count = 0;
  const walk = (n: CategoryNode): void => {
    count += 1;
    n.children?.forEach(walk);
  };
  walk(TREE);
  await upsertNode(prisma, TREE, null);
  return { count };
}
