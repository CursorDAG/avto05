// CSV-парсер RFC 4180-совместимый: поддерживает поля в кавычках, экранированные
// кавычки внутри (""), переводы строк \r\n / \n. Без зависимостей.
//
// Возвращает массив записей, где каждая запись — Record<header, string>.
// Пустые строки и строки, состоящие только из пробельных символов, игнорируются.

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCsv(input: string): ParsedCsv {
  const fields: string[][] = [];
  let cur: string[] = [];
  let buf = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        buf += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        buf += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ',') {
      cur.push(buf);
      buf = '';
      continue;
    }
    if (ch === '\r') {
      // нормализуем CRLF
      continue;
    }
    if (ch === '\n') {
      cur.push(buf);
      fields.push(cur);
      cur = [];
      buf = '';
      continue;
    }
    buf += ch;
  }

  // финальная строка без trailing newline
  if (buf.length > 0 || cur.length > 0) {
    cur.push(buf);
    fields.push(cur);
  }

  // первая непустая строка — заголовки
  const headerRow = fields.find((r) => r.some((c) => c.trim().length > 0));
  if (!headerRow) return { headers: [], rows: [] };

  const headers = headerRow.map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  let seenHeader = false;

  for (const row of fields) {
    const isAllEmpty = row.every((c) => c.trim().length === 0);
    if (isAllEmpty) continue;
    if (!seenHeader) {
      seenHeader = true;
      continue;
    }
    const rec: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) {
      rec[headers[i]!] = (row[i] ?? '').trim();
    }
    rows.push(rec);
  }

  return { headers, rows };
}
