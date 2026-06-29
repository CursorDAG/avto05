// Транслитерация для генерации slug. Не пытается быть универсальной — покрывает
// латиницу, кириллицу (ru) и распространённые разделители. Любой символ вне
// набора заменяется на дефис.
//
// Контракт: slug — лоуэркейс, [a-z0-9-], без двойных дефисов и без дефиса по
// краям. Пустая строка → пустая строка (вызывающий проверяет .length).

const RU_MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

export function slugify(input: string): string {
  let out = '';
  for (const ch of input.toLowerCase()) {
    if (/[a-z0-9]/.test(ch)) {
      out += ch;
    } else if (RU_MAP[ch] !== undefined) {
      out += RU_MAP[ch];
    } else {
      out += '-';
    }
  }
  return out
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(s: string): boolean {
  return SLUG_RE.test(s);
}
