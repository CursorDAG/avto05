// [track-H] UniSender Go провайдер для трансакционных писем (notifications worker).
// В отличие от api/mailer, здесь работает уже после фан-аута событий, payload приходит
// из api как готовый html/text/subject. Rate-limit и retry — на стороне BullMQ.

import type { Logger } from 'pino';

export interface UniSenderConfig {
  apiKey: string;
  apiUrl: string;
  fromEmail: string;
  fromName: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  tags?: Record<string, string>;
}

export class UniSenderEmailProvider {
  readonly id = 'unisender-go';

  constructor(
    private readonly cfg: UniSenderConfig,
    private readonly logger: Logger,
  ) {}

  async send(input: SendEmailInput): Promise<void> {
    if (!this.cfg.apiKey) {
      // Dev/CI: API key не задан — логируем и выходим, считаем успехом.
      this.logger.warn(
        { to: maskEmail(input.to), subject: input.subject },
        'unisender disabled (no UNISENDER_GO_API_KEY) — email not sent',
      );
      return;
    }

    const url = `${this.cfg.apiUrl.replace(/\/$/, '')}/email/send.json`;
    const body = {
      api_key: this.cfg.apiKey,
      message: {
        recipients: [{ email: input.to }],
        body: { html: input.html, plaintext: input.text },
        subject: input.subject,
        from_email: this.cfg.fromEmail,
        from_name: this.cfg.fromName,
        tags: input.tags ? Object.values(input.tags) : undefined,
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      job_id?: string;
      message?: string;
      code?: string;
    };
    if (!res.ok || data.status === 'error') {
      throw new Error(
        `unisender-go send failed: status=${res.status} code=${data.code ?? '-'} message=${data.message ?? '-'}`,
      );
    }
    this.logger.debug(
      { to: maskEmail(input.to), job: data.job_id ?? '-' },
      'unisender email sent',
    );
  }
}

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!user || !domain) return '***';
  return `${user.slice(0, 2)}***@${domain}`;
}
