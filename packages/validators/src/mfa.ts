import { z } from 'zod';

// [mfa] Второй фактор для смены ролей. Включение — строго 6 цифр TOTP,
// отключение принимает и резервный код вида `XXXX-XXXX`.
export const MfaEnableRequest = z
  .object({
    code: z.string().regex(/^\d{6}$/, 'Ожидается 6 цифр из приложения-аутентификатора.'),
  })
  .openapi('MfaEnableRequest');

export const MfaDisableRequest = z
  .object({
    password: z.string().min(8).max(128),
    code: z.string().min(6).max(20),
  })
  .openapi('MfaDisableRequest');
