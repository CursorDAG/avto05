import { promises as dns } from 'node:dns';

import { QUEUES } from '@avto05/types';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';

import { QueueRegistry } from '../../common/queue/queue.module.js';

interface MxJobPayload {
  email: string;
  userId: string;
}

@Injectable()
export class MxCheckService implements OnModuleInit {
  private readonly logger = new Logger(MxCheckService.name);

  constructor(private readonly queues: QueueRegistry) {}

  onModuleInit(): void {
    this.queues.registerInlineProcessor(QUEUES.mxCheck, async (job) => {
      const { email, userId } = job.data as MxJobPayload;
      const ok = await this.resolve(email);
      if (!ok) {
        // Не блокируем регистрацию, но логируем для мониторинга — A4 повесит на это
        // событие пометку "email_invalid" в профиле и подавление writes на email.
        this.logger.warn(`mx_invalid email=${maskEmail(email)} userId=${userId}`);
      }
    });
  }

  enqueue(email: string, userId: string): Promise<void> {
    return this.queues
      .get(QUEUES.mxCheck)
      .add('verify', { email, userId } satisfies MxJobPayload, {
        jobId: `mx-${email}-${userId}`,
      })
      .then(() => undefined);
  }

  private async resolve(email: string): Promise<boolean> {
    const at = email.lastIndexOf('@');
    if (at < 0) return false;
    const domain = email.slice(at + 1).toLowerCase();
    try {
      const records = await dns.resolveMx(domain);
      return records.length > 0;
    } catch {
      try {
        const a = await dns.resolve4(domain);
        return a.length > 0;
      } catch {
        return false;
      }
    }
  }
}

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!user || !domain) return '***';
  return `${user.slice(0, 2)}***@${domain}`;
}
