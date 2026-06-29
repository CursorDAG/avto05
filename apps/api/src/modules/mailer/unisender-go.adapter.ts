import { Injectable, Logger } from '@nestjs/common';

import type { AppEnv } from '../../config/env.js';

import type { MailerAdapter, MailMessage } from './mailer.types.js';

interface UniSenderResponse {
  status?: 'success' | 'error';
  job_id?: string;
  failed_emails?: Record<string, string>;
  message?: string;
  code?: string;
}

@Injectable()
export class UniSenderGoMailerAdapter implements MailerAdapter {
  readonly id = 'unisender-go';
  private readonly logger = new Logger(UniSenderGoMailerAdapter.name);

  constructor(private readonly env: AppEnv) {}

  async send(message: MailMessage): Promise<void> {
    const url = `${this.env.UNISENDER_GO_API_URL.replace(/\/$/, '')}/email/send.json`;
    const fromMatch = /^(.*?)\s*<(.+)>$/.exec(this.env.SMTP_FROM);
    const fromName = fromMatch?.[1]?.trim() || 'Avto05';
    const fromEmail = fromMatch?.[2]?.trim() || this.env.SMTP_FROM;

    const body = {
      api_key: this.env.UNISENDER_GO_API_KEY,
      message: {
        recipients: [{ email: message.to }],
        body: { html: message.html, plaintext: message.text },
        subject: message.subject,
        from_email: fromEmail,
        from_name: fromName,
        tags: message.tags ? Object.values(message.tags) : undefined,
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as UniSenderResponse;
    if (!res.ok || json.status === 'error') {
      throw new Error(
        `unisender-go send failed: status=${res.status} code=${json.code ?? '-'} message=${json.message ?? '-'}`,
      );
    }
    this.logger.debug(`unisender-go mail sent to=${message.to} job=${json.job_id ?? '-'}`);
  }
}
