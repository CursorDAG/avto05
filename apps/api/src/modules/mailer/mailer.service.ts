import { createHash } from 'node:crypto';

import { QUEUES } from '@avto05/types';
import { Injectable, Logger } from '@nestjs/common';

import { QueueRegistry } from '../../common/queue/queue.module.js';

import type { MailMessage } from './mailer.types.js';
import {
  renderEmailChangeConfirm,
  renderEmailChangeNotice,
  renderEmailVerification,
  renderPasswordReset,
  renderPasswordChanged,
  renderVerificationOtp,
  type RenderedTemplate,
} from './templates/index.js';

export interface SendEmailVerificationInput {
  to: string;
  name: string;
  verifyUrl: string;
  /** Стабильный идемпотентный ключ — обычно jti токена email-verification. */
  idempotencyKey: string;
}

export interface SendPasswordResetInput {
  to: string;
  name: string;
  resetUrl: string;
  idempotencyKey: string;
}

export interface SendPasswordChangedInput {
  to: string;
  name: string;
  idempotencyKey: string;
}

export interface SendEmailChangeConfirmInput {
  to: string;
  name: string;
  confirmUrl: string;
  idempotencyKey: string;
}

export interface SendEmailChangeNoticeInput {
  to: string;
  name: string;
  newEmail: string;
  idempotencyKey: string;
}

export interface SendVerificationOtpInput {
  to: string;
  name: string;
  code: string;
  idempotencyKey: string;
}

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);

  constructor(private readonly queues: QueueRegistry) {}

  async sendEmailVerification(input: SendEmailVerificationInput): Promise<void> {
    await this.enqueue(
      'email-verification',
      input.to,
      input.idempotencyKey,
      renderEmailVerification({ name: input.name, verifyUrl: input.verifyUrl }),
    );
  }

  async sendPasswordReset(input: SendPasswordResetInput): Promise<void> {
    await this.enqueue(
      'password-reset',
      input.to,
      input.idempotencyKey,
      renderPasswordReset({ name: input.name, resetUrl: input.resetUrl }),
    );
  }

  async sendPasswordChanged(input: SendPasswordChangedInput): Promise<void> {
    await this.enqueue(
      'password-changed',
      input.to,
      input.idempotencyKey,
      renderPasswordChanged({ name: input.name }),
    );
  }

  async sendEmailChangeConfirm(input: SendEmailChangeConfirmInput): Promise<void> {
    await this.enqueue(
      'email-change-confirm',
      input.to,
      input.idempotencyKey,
      renderEmailChangeConfirm({ name: input.name, confirmUrl: input.confirmUrl }),
    );
  }

  async sendEmailChangeNotice(input: SendEmailChangeNoticeInput): Promise<void> {
    await this.enqueue(
      'email-change-notice',
      input.to,
      input.idempotencyKey,
      renderEmailChangeNotice({ name: input.name, newEmail: input.newEmail }),
    );
  }

  async sendVerificationOtp(input: SendVerificationOtpInput): Promise<void> {
    await this.enqueue(
      'verification-otp',
      input.to,
      input.idempotencyKey,
      renderVerificationOtp({ name: input.name, code: input.code }),
    );
  }

  private async enqueue(
    template: string,
    to: string,
    idempotencyKey: string,
    rendered: RenderedTemplate,
  ): Promise<void> {
    const message: MailMessage = {
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: { template },
    };
    const jobId = `mail-${template}-${hash12(`${to}:${idempotencyKey}`)}`;
    await this.queues.get(QUEUES.mail).add(template, message, { jobId });
    this.logger.debug(`mail queued template=${template} to=${maskEmail(to)} job=${jobId}`);
  }
}

function hash12(input: string): string {
  return createHash('sha256').update(input).digest('hex').slice(0, 12);
}

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!user || !domain) return '***';
  const visible = user.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(1, user.length - 2))}@${domain}`;
}
