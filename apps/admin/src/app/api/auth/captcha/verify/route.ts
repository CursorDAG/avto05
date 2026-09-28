import { proxyCaptcha } from '@/lib/captcha-proxy';

export async function POST(request: Request) {
  return proxyCaptcha(request, '/auth/captcha/verify', {
    method: 'POST',
    body: await request.text(),
  });
}
