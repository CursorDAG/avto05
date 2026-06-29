import { SetMetadata } from '@nestjs/common';

export const CAPTCHA_FIELD_KEY = 'auth:captcha:field';

/**
 * Метка для AppCaptchaGuard: имя поля в body, в котором лежит captcha-токен.
 * Если декоратор не навешан — guard пропускает endpoint.
 *
 * Пример: `@RequireCaptcha('captchaToken')` для register/login/forgot.
 *
 * Сейчас captcha вызывается явно из AuthService (см. CaptchaService.assertValid).
 * Декоратор оставлен на будущее — когда мы вынесем captcha-логику из AuthService
 * в общий guard для всего приложения.
 */
export const RequireCaptcha = (field = 'captchaToken'): MethodDecorator =>
  SetMetadata(CAPTCHA_FIELD_KEY, field);
