export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  tags?: Record<string, string>;
}

export interface MailerAdapter {
  send(message: MailMessage): Promise<void>;
  readonly id: string;
}
