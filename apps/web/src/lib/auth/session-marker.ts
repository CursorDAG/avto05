// Маркер сессии для клиента.
//
// Refresh-токен лежит в httpOnly-cookie и JS его не видит, поэтому гость и
// «залогинен, но accessToken ещё не восстановлен» неотличимы. Раньше из-за
// этого гость на карточке объявления дёргал /me и /auth/refresh и получал 401
// в консоли. Маркер — несекретный флаг: он лишь говорит, стоит ли пробовать
// silent-логин по cookie. Сам токен остаётся httpOnly.

const MARKER = 'avto05_has_session';
const MAX_AGE_SEC = 60 * 60 * 24 * 30;

export function hasSessionMarker(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split('; ').some((row) => row.startsWith(`${MARKER}=`));
}

export function setSessionMarker(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${MARKER}=1; path=/; max-age=${MAX_AGE_SEC}; samesite=lax`;
}

export function clearSessionMarker(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${MARKER}=; path=/; max-age=0; samesite=lax`;
}
