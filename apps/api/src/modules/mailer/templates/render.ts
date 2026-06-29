// Лёгкий рендерер: подстановка {{var}} + escape HTML. Без зависимостей,
// чтобы не тянуть handlebars/mjml ради 3 шаблонов на этапе MVP.
// Если шаблонов станет больше или появятся условия — заменить на handlebars.

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

export function renderText(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => vars[key] ?? '');
}

export function renderHtml(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) =>
    escapeHtml(vars[key] ?? ''),
  );
}
