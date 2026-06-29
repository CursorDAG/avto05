import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

import type { WorkerEnv } from '../config/env.js';

export class WorkerStorage {
  private readonly client: S3Client;

  constructor(private readonly env: WorkerEnv) {
    this.client = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY,
        secretAccessKey: env.S3_SECRET_KEY,
      },
    });
  }

  get bucket(): string {
    return this.env.S3_BUCKET;
  }

  async download(key: string): Promise<Buffer> {
    const out = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!out.Body) {
      throw new Error(`S3 object ${key} has empty body`);
    }
    const stream = out.Body as NodeJS.ReadableStream;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk as Uint8Array));
    }
    return Buffer.concat(chunks);
  }

  async upload(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }

  publicUrl(key: string): string {
    if (this.env.S3_PUBLIC_BASE_URL) {
      return `${this.env.S3_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${key}`;
    }
    const base = this.env.S3_ENDPOINT.replace(/\/+$/, '');
    return this.env.S3_FORCE_PATH_STYLE
      ? `${base}/${this.bucket}/${key}`
      : `${base.replace('://', `://${this.bucket}.`)}/${key}`;
  }
}
