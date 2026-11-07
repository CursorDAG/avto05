// [smart-search] Нормализация и транслитерация поискового текста.
//
// Проблема: объявление называется «LADA Vesta», а пользователь пишет «веста».
// Meilisearch сравнивает строки как строки (с точностью до typo-tolerance),
// поэтому кириллица и латиница никогда не совпадут.
//
// Решение: обе стороны (индекс и запрос) приводим к одной латинской форме.
// Функция детерминированная и идемпотентная, поэтому индекс и запрос
// всегда попадают в одно пространство сравнения.

const RU_TO_LAT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch',
  ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

/**
 * Нижний регистр, ё→е, снятие диакритики, схлопывание пунктуации в пробелы.
 * Латиница и кириллица сохраняются — транслитерация отдельным шагом.
 */
export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/ё/g, 'е')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Кириллица → латиница (упрощённый ГОСТ 7.79-2000, система Б). */
export function transliterateRu(input: string): string {
  let out = '';
  for (const ch of input) {
    const mapped = RU_TO_LAT[ch];
    out += mapped === undefined ? ch : mapped;
  }
  return out;
}

/**
 * Канонический ключ для сравнения: латиница, без пунктуации.
 * Идемпотентна: повторное применение не меняет результат.
 */
export function searchKey(input: string): string {
  return transliterateRu(normalizeSearchText(input)).replace(/\s+/g, ' ').trim();
}

/**
 * Разговорные названия брендов, которые транслит не восстанавливает
 * (бмв → bmv, но официально BMW → bmw). Ключ — то, что даёт searchKey,
 * значение — канонический ключ бренда.
 */
const QUERY_ALIASES: Record<string, string> = {
  bmv: 'bmw',
  mercedes: 'mercedes benz',
  mercedesbenz: 'mercedes benz',
  folksvagen: 'volkswagen',
  hendaj: 'hyundai',
  vaz: 'lada',
  zhiguli: 'lada',
  niva: 'niva',
};

/** Канонический ключ запроса с учётом разговорных синонимов. */
export function canonicalQueryKey(input: string): string {
  const key = searchKey(input);
  return QUERY_ALIASES[key] ?? key;
}

/**
 * Текст для индексируемого поля: оригинал в нормализованном виде плюс
 * латинская транслитерация. Обе формы попадают в один searchable-атрибут,
 * поэтому запрос «веста» (→ vesta) и заголовок «LADA Vesta» совпадают.
 */
export function buildSearchText(parts: Array<string | null | undefined>): string {
  const chunks = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    const normalized = normalizeSearchText(part);
    if (!normalized) continue;
    chunks.add(normalized);
    // Латиница нужна, чтобы «веста» (→ vesta) нашла «Vesta».
    const latin = transliterateRu(normalized);
    if (latin) chunks.add(latin);
    // Кириллица нужна симметрично: «camry» → «камри», чтобы «камри» нашла «Camry».
    const cyrillic = reverseTransliterate(normalized);
    if (cyrillic) chunks.add(cyrillic);
  }
  return Array.from(chunks).join(' ');
}

/**
 * Запрос для Meilisearch.
 *
 * Индексируемое поле searchText содержит сразу три формы каждого названия:
 * оригинал, латиницу и обратную кириллицу. Поэтому запрос НЕ транслитерируется —
 * достаточно нормализовать: «камри» найдёт «Camry» (в индексе есть «камри»),
 * «веста» найдёт «Vesta», а «lada» — «Лада».
 */
export function toSearchQuery(input: string): string {
  return normalizeSearchText(input);
}

// --- Обратная транслитерация -----------------------------------------------
//
// Нужна для подсказок: каталог хранит «Camry», а пользователь пишет «камри».
// Прямой транслит «камри» → «kamri» не совпадёт с «camry», поэтому генерируем
// ещё и кириллическую форму каталожного названия и сравниваем её с запросом.

const LAT_TO_RU_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['sch', 'щ'], ['sh', 'ш'], ['ch', 'ч'], ['zh', 'ж'], ['yu', 'ю'], ['ya', 'я'],
  ['yo', 'ё'], ['kh', 'х'], ['ts', 'ц'], ['tz', 'ц'], ['oy', 'ой'], ['ay', 'ай'],
  ['a', 'а'], ['b', 'б'], ['c', 'к'], ['d', 'д'], ['e', 'е'], ['f', 'ф'],
  ['g', 'г'], ['h', 'х'], ['i', 'и'], ['j', 'й'], ['k', 'к'], ['l', 'л'],
  ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['q', 'к'], ['r', 'р'],
  ['s', 'с'], ['t', 'т'], ['u', 'у'], ['v', 'в'], ['w', 'в'], ['x', 'х'],
  ['y', 'и'], ['z', 'з'],
];

/** Латиница → кириллица, жадный разбор слева направо (сначала диграфы). */
export function reverseTransliterate(input: string): string {
  const normalized = normalizeSearchText(input);
  let out = '';
  let i = 0;
  while (i < normalized.length) {
    let matched = false;
    for (const [latin, ru] of LAT_TO_RU_PAIRS) {
      if (normalized.startsWith(latin, i)) {
        out += ru;
        i += latin.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      out += normalized[i];
      i += 1;
    }
  }
  return out;
}

/**
 * Все формы запроса, в которых имеет смысл искать: как ввели, латиницей и
 * кириллицей. Так «веста», «vesta» и «Веста» попадают в одно пространство,
 * а «камри» находит «Camry».
 */
export function searchVariants(input: string): string[] {
  const normalized = normalizeSearchText(input);
  const candidates = [
    normalized,
    transliterateRu(normalized),
    reverseTransliterate(normalized),
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of candidates) {
    const v = c.replace(/\s+/g, ' ').trim();
    if (v.length === 0 || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}

// --- Разговорные названия ---------------------------------------------------
//
// Транслит их не выводит («крузак» → «kruzak»), поэтому нужен явный словарь.
// Используется и в подсказках (API), и в синонимах индекса (worker), чтобы
// поиск объявлений и автокомплит вели себя одинаково.
export const SEARCH_SLANG: Readonly<Record<string, string>> = {
  крузак: 'land cruiser',
  крузер: 'land cruiser',
  прадик: 'prado',
  мерс: 'mercedes',
  мерседес: 'mercedes',
  бэха: 'bmw',
  бмв: 'bmw',
  лада: 'lada',
  ваз: 'lada',
  жигули: 'lada',
  камри: 'camry',
  солярис: 'solaris',
  гранта: 'granta',
  веста: 'vesta',
  нива: 'niva',
  патриот: 'patriot',
  дастер: 'duster',
  тигуан: 'tiguan',
  туарег: 'touareg',
  фокус: 'focus',
  мондео: 'mondeo',
  октавия: 'octavia',
  суперб: 'superb',
  королла: 'corolla',
  хайлендер: 'highlander',
};

/** Синонимы для Meilisearch: разговорное → каноническое написание. */
export function buildSearchSynonyms(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [slang, canonical] of Object.entries(SEARCH_SLANG)) {
    out[slang] = [canonical];
    // Синоним нужен в обе стороны, иначе «land cruiser» не найдёт «крузак».
    const existing = out[canonical] ?? [];
    if (!existing.includes(slang)) out[canonical] = [...existing, slang];
  }
  return out;
}
