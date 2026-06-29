import type { MailMessage, MailerAdapter } from '../../../src/modules/mailer/mailer.types.js';

export interface CapturedMail extends MailMessage {
  receivedAt: Date;
}

export class TestMailbox {
  private readonly messages: CapturedMail[] = [];

  push(msg: MailMessage): void {
    this.messages.push({ ...msg, receivedAt: new Date() });
  }

  all(): CapturedMail[] {
    return [...this.messages];
  }

  byTemplate(template: string): CapturedMail[] {
    return this.messages.filter((m) => m.tags?.template === template);
  }

  /** Последнее письмо на адрес (case-insensitive), опционально по template. */
  latestTo(to: string, template?: string): CapturedMail | undefined {
    const lc = to.trim().toLowerCase();
    return [...this.messages]
      .reverse()
      .find(
        (m) => m.to.trim().toLowerCase() === lc && (!template || m.tags?.template === template),
      );
  }

  // Письма доставляются через BullMQ + inline-worker — between API response (201)
  // и appearance в mailbox есть Redis round-trip + BLPOP polling. Polling до 6s.
  async waitForMail(
    to: string,
    template?: string,
    timeoutMs = 6000,
  ): Promise<CapturedMail | undefined> {
    const deadline = Date.now() + timeoutMs;
    let mail = this.latestTo(to, template);
    while (!mail && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
      mail = this.latestTo(to, template);
    }
    return mail;
  }

  reset(): void {
    this.messages.length = 0;
  }

  /** Извлекает первый URL вида `${baseUrl}/...?token=...` из html/text письма. */
  extractToken(mail: CapturedMail, paramName = 'token'): string {
    const haystack = `${mail.html ?? ''}\n${mail.text ?? ''}`;
    const re = new RegExp(`[?&]${paramName}=([A-Za-z0-9_\\-]+)`);
    const match = re.exec(haystack);
    if (!match) {
      throw new Error(`Token "${paramName}" not found in mail to=${mail.to} template=${mail.tags?.template}`);
    }
    return decodeURIComponent(match[1]!);
  }
}

export class TestMailerAdapter implements MailerAdapter {
  readonly id = 'test';

  constructor(private readonly mailbox: TestMailbox) {}

  async send(message: MailMessage): Promise<void> {
    this.mailbox.push(message);
  }
}
