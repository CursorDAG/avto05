import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const captureMock = vi.fn();
const identifyMock = vi.fn();
const shutdownMock = vi.fn().mockResolvedValue(undefined);

vi.mock('posthog-node', () => ({
  PostHog: vi.fn().mockImplementation(() => ({
    capture: captureMock,
    identify: identifyMock,
    shutdown: shutdownMock,
  })),
}));

import { ENV } from '../../../config/config.module.js';
import { PostHogService } from '../posthog.service.js';

async function build(env: Record<string, unknown>): Promise<{
  service: PostHogService;
  module: TestingModule;
}> {
  const module = await Test.createTestingModule({
    providers: [PostHogService, { provide: ENV, useValue: env }],
  }).compile();
  const service = module.get(PostHogService);
  return { service, module };
}

describe('PostHogService', () => {
  beforeEach(() => {
    captureMock.mockReset();
    identifyMock.mockReset();
    shutdownMock.mockClear();
  });

  it('no-op when POSTHOG_SERVER_KEY пуст', async () => {
    const { service } = await build({ POSTHOG_SERVER_KEY: '', POSTHOG_HOST: 'https://eu.posthog.com' });
    expect(service.isEnabled).toBe(false);
    service.capture({ distinctId: 'u1', event: 'x' });
    expect(captureMock).not.toHaveBeenCalled();
  });

  it('capture проксирует в posthog-node', async () => {
    const { service } = await build({
      POSTHOG_SERVER_KEY: 'phc_abc',
      POSTHOG_HOST: 'https://eu.posthog.com',
    });
    expect(service.isEnabled).toBe(true);
    service.capture({ distinctId: 'u1', event: 'listing_created', properties: { listingId: 'l1' } });
    expect(captureMock).toHaveBeenCalledWith({
      distinctId: 'u1',
      event: 'listing_created',
      properties: { listingId: 'l1' },
    });
  });

  it('identify проксирует traits', async () => {
    const { service } = await build({
      POSTHOG_SERVER_KEY: 'phc_abc',
      POSTHOG_HOST: 'https://eu.posthog.com',
    });
    service.identify('u1', { email: 'a@b.c' });
    expect(identifyMock).toHaveBeenCalledWith({ distinctId: 'u1', properties: { email: 'a@b.c' } });
  });

  it('onModuleDestroy вызывает shutdown когда клиент есть', async () => {
    const { service } = await build({
      POSTHOG_SERVER_KEY: 'phc_abc',
      POSTHOG_HOST: 'https://eu.posthog.com',
    });
    await service.onModuleDestroy();
    expect(shutdownMock).toHaveBeenCalledTimes(1);
  });

  it('onModuleDestroy no-op когда клиента нет', async () => {
    const { service } = await build({ POSTHOG_SERVER_KEY: '', POSTHOG_HOST: '' });
    await service.onModuleDestroy();
    expect(shutdownMock).not.toHaveBeenCalled();
  });
});
