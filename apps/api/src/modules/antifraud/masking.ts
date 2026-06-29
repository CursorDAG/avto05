// [track-K] Маскирование PII в логах: телефоны, email, IP, FP-хэши.
// AGENT_GUIDE 12: «Логи не содержат PII (телефоны/email — маскируем)».

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '***';
  return `${digits.slice(0, 2)}****${digits.slice(-2)}`;
}

export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 1) return '***';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const head = local.slice(0, Math.min(2, local.length - 1));
  return `${head}***@${domain}`;
}

export function maskIp(ip: string): string {
  if (ip.includes(':')) {
    const parts = ip.split(':');
    return `${parts.slice(0, 2).join(':')}:****`;
  }
  const parts = ip.split('.');
  if (parts.length !== 4) return '***';
  return `${parts[0]}.${parts[1]}.*.*`;
}

export function maskHash(hash: string): string {
  if (hash.length <= 8) return '***';
  return `${hash.slice(0, 6)}…${hash.slice(-2)}`;
}

export function maskBlacklistValue(type: 'PHONE' | 'EMAIL' | 'IP', value: string): string {
  switch (type) {
    case 'PHONE':
      return maskPhone(value);
    case 'EMAIL':
      return maskEmail(value);
    case 'IP':
      return maskIp(value);
  }
}
