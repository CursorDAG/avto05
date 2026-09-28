// JSON.stringify не экранирует `<`, и `</script>` из текста объявления закрывал бы
// тег JSON-LD раньше времени (stored XSS). Escape-последовательность — валидный JSON
// для того же символа. U+2028/U+2029 экранируем по той же рекомендации для inline-скриптов.
const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll(LINE_SEPARATOR, '\\u2028')
    .replaceAll(PARAGRAPH_SEPARATOR, '\\u2029');
}
