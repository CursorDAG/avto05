import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

import type { AppEnv } from '../../config/env.js';

import type { MailerAdapter, MailMessage } from './mailer.types.js';

@Injectable()
export class SmtpMailerAdapter implements MailerAdapter {
  readonly id = 'smtp';
  private readonly logger = new Logger(SmtpMailerAdapter.name);
  private readonly transporter: Transporter;

  constructor(private readonly env: AppEnv) {
    const auth = env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } : undefined;
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth,
      requireTLS: !env.SMTP_SECURE && env.SMTP_PORT === 587,
      tls: {
        rejectUnauthorized: true,
        ...(env.SMTP_TLS_SERVERNAME ? { servername: env.SMTP_TLS_SERVERNAME } : {}),
      },
    });
    this.logger.log(
      `smtp configured host=${env.SMTP_HOST} port=${env.SMTP_PORT} tls=${env.SMTP_SECURE ? 'implicit' : 'starttls'}`,
    );
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.env.SMTP_FROM,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      headers: message.tags
        ? Object.fromEntries(
            Object.entries(message.tags).map(([k, v]) => [`X-Avto05-${k}`, v]),
          )
        : undefined,
    });
    this.logger.debug(`smtp mail sent to=${message.to} subject="${message.subject}"`);
  }
}
