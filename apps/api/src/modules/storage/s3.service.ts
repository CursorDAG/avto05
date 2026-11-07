import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type HeadObjectCommandOutput,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable } from '@nestjs/common';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

export interface PresignPutInput {
  key: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds?: number;
}

export interface PresignPutOutput {
  uploadUrl: string;
  fileKey: string;
  expiresAt: string;
}

@Injectable()
export class S3Service {
  private readonly client: S3Client;

  constructor(@Inject(ENV) private readonly env: AppEnv) {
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

  async presignPut(input: PresignPutInput): Promise<PresignPutOutput> {
    const expiresIn = input.expiresInSeconds ?? this.env.LISTING_PHOTO_PRESIGN_TTL_SECONDS;
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: input.key,
      ContentType: input.contentType,
      ContentLength: input.contentLength,
    });
    const uploadUrl = await getSignedUrl(this.client, cmd, {
      expiresIn,
      signableHeaders: new Set(['content-type', 'content-length']),
    });
    return {
      uploadUrl,
      fileKey: input.key,
      expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    };
  }

  // Прямая серверная загрузка: presigned PUT из контейнера подписывается на
  // внутренний minio:9000 и браузеру недоступен. Для формы объявления фото
  // идут через API, а не напрямую в S3.
  async putObject(input: { key: string; body: Buffer; contentType: string }): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: input.key,
        Body: input.body,
        ContentType: input.contentType,
      }),
    );
  }

  async head(key: string): Promise<HeadObjectCommandOutput | null> {
    try {
      return await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch (err) {
      if (this.isNotFound(err)) return null;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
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

  private isNotFound(err: unknown): boolean {
    if (typeof err !== 'object' || err === null) return false;
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    return e.name === 'NotFound' || e.$metadata?.httpStatusCode === 404;
  }
}
