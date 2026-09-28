// Прокси челленджа слайдер-капчи: CaptchaWidget ходит на свой origin, поэтому
// админке на отдельном домене не нужен CORS к API (в prod CORS_ORIGIN не задан).
import { proxyCaptcha } from '@/lib/captcha-proxy';

export function GET(request: Request) {
  return proxyCaptcha(request, '/auth/captcha');
}
