const STORAGE_KEY = 'avto05.accessToken';

let memoryToken: string | null = null;

function loadFromSession(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  if (memoryToken) return memoryToken;
  const fromSession = loadFromSession();
  if (fromSession) memoryToken = fromSession;
  return memoryToken;
}

export function setAccessToken(token: string | null): void {
  memoryToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) window.sessionStorage.setItem(STORAGE_KEY, token);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sessionStorage may be unavailable in some embedded contexts */
  }
}

export function clearAccessToken(): void {
  setAccessToken(null);
}
