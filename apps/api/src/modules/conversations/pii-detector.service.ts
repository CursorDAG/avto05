import { Injectable } from '@nestjs/common';

const PHONE_REGEXES: RegExp[] = [
  /\+?\d[\d\s\-().]{6,}\d/g,
  /\b8\s?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g,
];

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

const TG_REGEX = /(?:^|\s)@[a-z0-9_]{4,}/gi;
const URL_REGEX = /\bhttps?:\/\/\S+/gi;

export interface PiiHits {
  phones: string[];
  emails: string[];
  telegramHandles: string[];
  urls: string[];
}

@Injectable()
export class PiiDetectorService {
  detect(text: string): PiiHits {
    const phones = new Set<string>();
    for (const r of PHONE_REGEXES) {
      for (const m of text.matchAll(r)) {
        const digits = m[0].replace(/\D/g, '');
        if (digits.length >= 10 && digits.length <= 15) phones.add(m[0].trim());
      }
    }
    const emails = Array.from(text.matchAll(EMAIL_REGEX), (m) => m[0]);
    const telegramHandles = Array.from(
      text.matchAll(TG_REGEX),
      (m) => m[0].trim(),
    );
    const urls = Array.from(text.matchAll(URL_REGEX), (m) => m[0]);
    return {
      phones: Array.from(phones),
      emails,
      telegramHandles,
      urls,
    };
  }

  hasPii(text: string): boolean {
    const hits = this.detect(text);
    return (
      hits.phones.length > 0 ||
      hits.emails.length > 0 ||
      hits.telegramHandles.length > 0
    );
  }
}
