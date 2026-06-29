import { renderHtml, renderText } from './render.js';

export interface RenderedTemplate {
  subject: string;
  html: string;
  text: string;
}

const LAYOUT_HTML = `<!doctype html>
<html lang="ru">
<body style="margin:0;padding:24px;background:#f5f6f8;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;color:#1a1a1a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px 28px;box-shadow:0 1px 4px rgba(0,0,0,0.06);">
    <div style="font-size:20px;font-weight:700;color:#0b3f8c;margin-bottom:16px;">Avto05.ru</div>
    <div style="font-size:15px;line-height:1.55;">
      {{body}}
    </div>
    <div style="margin-top:32px;padding-top:16px;border-top:1px solid #e8eaee;font-size:12px;color:#6b7280;">
      Если письмо пришло по ошибке — просто проигнорируйте его.
    </div>
  </div>
</body>
</html>`;

interface VerificationVars {
  name: string;
  verifyUrl: string;
}

export function renderEmailVerification(vars: VerificationVars): RenderedTemplate {
  const safeName = vars.name?.trim() || 'друг';
  const bodyHtml = renderHtml(
    `<p>Здравствуйте, {{name}}!</p>
     <p>Вы зарегистрировались на Avto05.ru. Чтобы подтвердить адрес почты, нажмите на кнопку ниже:</p>
     <p style="margin:24px 0;">
       <a href="{{verifyUrl}}" style="display:inline-block;padding:12px 24px;background:#0b3f8c;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Подтвердить email</a>
     </p>
     <p style="font-size:13px;color:#6b7280;">Или скопируйте ссылку: {{verifyUrl}}</p>
     <p style="font-size:13px;color:#6b7280;">Ссылка действительна 24 часа.</p>`,
    { name: safeName, verifyUrl: vars.verifyUrl },
  );
  return {
    subject: 'Подтвердите email — Avto05.ru',
    html: renderHtml(LAYOUT_HTML, { body: '__BODY__' }).replace('__BODY__', bodyHtml),
    text: renderText(
      'Здравствуйте, {{name}}!\n\nПодтвердите email по ссылке:\n{{verifyUrl}}\n\nСсылка действует 24 часа.',
      { name: safeName, verifyUrl: vars.verifyUrl },
    ),
  };
}

interface ResetVars {
  name: string;
  resetUrl: string;
}

export function renderPasswordReset(vars: ResetVars): RenderedTemplate {
  const safeName = vars.name?.trim() || 'друг';
  const bodyHtml = renderHtml(
    `<p>Здравствуйте, {{name}}!</p>
     <p>Мы получили запрос на сброс пароля. Чтобы задать новый, нажмите на кнопку:</p>
     <p style="margin:24px 0;">
       <a href="{{resetUrl}}" style="display:inline-block;padding:12px 24px;background:#0b3f8c;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Сбросить пароль</a>
     </p>
     <p style="font-size:13px;color:#6b7280;">Ссылка действительна 1 час и сработает только один раз.</p>
     <p style="font-size:13px;color:#6b7280;">Если вы не запрашивали сброс — просто проигнорируйте письмо.</p>`,
    { name: safeName, resetUrl: vars.resetUrl },
  );
  return {
    subject: 'Сброс пароля — Avto05.ru',
    html: renderHtml(LAYOUT_HTML, { body: '__BODY__' }).replace('__BODY__', bodyHtml),
    text: renderText(
      'Здравствуйте, {{name}}!\n\nДля сброса пароля перейдите по ссылке:\n{{resetUrl}}\n\nСсылка действует 1 час.',
      { name: safeName, resetUrl: vars.resetUrl },
    ),
  };
}

interface PasswordChangedVars {
  name: string;
}

export function renderPasswordChanged(vars: PasswordChangedVars): RenderedTemplate {
  const safeName = vars.name?.trim() || 'друг';
  const bodyHtml = renderHtml(
    `<p>Здравствуйте, {{name}}!</p>
     <p>Пароль вашего аккаунта на Avto05.ru только что был изменён.</p>
     <p>Если это сделали не вы — немедленно сбросьте пароль и напишите нам на support@avto05.ru.</p>`,
    { name: safeName },
  );
  return {
    subject: 'Пароль изменён — Avto05.ru',
    html: renderHtml(LAYOUT_HTML, { body: '__BODY__' }).replace('__BODY__', bodyHtml),
    text: renderText(
      'Здравствуйте, {{name}}!\n\nПароль вашего аккаунта был изменён. Если это сделали не вы — свяжитесь с поддержкой.',
      { name: safeName },
    ),
  };
}

interface EmailChangeConfirmVars {
  name: string;
  confirmUrl: string;
}

export function renderEmailChangeConfirm(vars: EmailChangeConfirmVars): RenderedTemplate {
  const safeName = vars.name?.trim() || 'друг';
  const bodyHtml = renderHtml(
    `<p>Здравствуйте, {{name}}!</p>
     <p>Вы запросили смену email на Avto05.ru. Чтобы подтвердить новый адрес, нажмите на кнопку:</p>
     <p style="margin:24px 0;">
       <a href="{{confirmUrl}}" style="display:inline-block;padding:12px 24px;background:#0b3f8c;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Подтвердить новый email</a>
     </p>
     <p style="font-size:13px;color:#6b7280;">Ссылка действительна 1 час.</p>
     <p style="font-size:13px;color:#6b7280;">Если запрос делали не вы — просто проигнорируйте письмо, текущий email останется без изменений.</p>`,
    { name: safeName, confirmUrl: vars.confirmUrl },
  );
  return {
    subject: 'Подтвердите новый email — Avto05.ru',
    html: renderHtml(LAYOUT_HTML, { body: '__BODY__' }).replace('__BODY__', bodyHtml),
    text: renderText(
      'Здравствуйте, {{name}}!\n\nПодтвердите новый email по ссылке:\n{{confirmUrl}}\n\nСсылка действует 1 час.',
      { name: safeName, confirmUrl: vars.confirmUrl },
    ),
  };
}

interface EmailChangeNoticeVars {
  name: string;
  newEmail: string;
}

export function renderEmailChangeNotice(vars: EmailChangeNoticeVars): RenderedTemplate {
  const safeName = vars.name?.trim() || 'друг';
  const bodyHtml = renderHtml(
    `<p>Здравствуйте, {{name}}!</p>
     <p>Email вашего аккаунта на Avto05.ru был изменён на <b>{{newEmail}}</b>.</p>
     <p>Если это сделали не вы — срочно свяжитесь с поддержкой: support@avto05.ru.</p>
     <p style="font-size:13px;color:#6b7280;">Из соображений безопасности все активные сессии были завершены.</p>`,
    { name: safeName, newEmail: vars.newEmail },
  );
  return {
    subject: 'Email аккаунта был изменён — Avto05.ru',
    html: renderHtml(LAYOUT_HTML, { body: '__BODY__' }).replace('__BODY__', bodyHtml),
    text: renderText(
      'Здравствуйте, {{name}}!\n\nEmail аккаунта изменён на {{newEmail}}. Если это не вы — свяжитесь с support@avto05.ru.',
      { name: safeName, newEmail: vars.newEmail },
    ),
  };
}

interface VerificationOtpVars {
  name: string;
  code: string;
}

export function renderVerificationOtp(vars: VerificationOtpVars): RenderedTemplate {
  const safeName = vars.name?.trim() || 'друг';
  const bodyHtml = renderHtml(
    `<p>Здравствуйте, {{name}}!</p>
     <p>WhatsApp временно недоступен — отправляем код подтверждения телефона на email.</p>
     <p style="margin:24px 0;font-size:24px;font-weight:700;letter-spacing:4px;color:#0b3f8c;">{{code}}</p>
     <p style="font-size:13px;color:#6b7280;">Код действителен 5 минут. Никому его не сообщайте.</p>`,
    { name: safeName, code: vars.code },
  );
  return {
    subject: 'Код подтверждения телефона — Avto05.ru',
    html: renderHtml(LAYOUT_HTML, { body: '__BODY__' }).replace('__BODY__', bodyHtml),
    text: renderText(
      'Здравствуйте, {{name}}!\n\nКод подтверждения телефона: {{code}}\nДействителен 5 минут.',
      { name: safeName, code: vars.code },
    ),
  };
}
