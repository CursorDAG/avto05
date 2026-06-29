import { ApiError } from './api/client';

// Маппит ProblemJson code из API к i18n-ключу `auth.common.*`.
// Возвращает ключ для useTranslations('auth.common'), либо 'errorGeneric' по умолчанию.
export function mapApiErrorToI18n(err: unknown): string {
  if (err instanceof ApiError) {
    const code = err.code;
    if (code === 'rate_limited') return 'errorRateLimited';
    if (code === 'bad_credentials') return 'errorBadCredentials';
    if (code === 'email_taken') return 'errorEmailTaken';
    if (code === 'token_invalid' || code === 'token_mismatch') return 'errorTokenInvalid';
    if (err.status === 0) return 'errorNetwork';
  }
  return 'errorGeneric';
}
