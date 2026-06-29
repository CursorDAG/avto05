import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __avto05_prisma__: PrismaClient | undefined;
}

const createClient = (): PrismaClient =>
  new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'warn', 'error']
        : ['warn', 'error'],
  });

export const prisma: PrismaClient =
  globalThis.__avto05_prisma__ ?? createClient();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__avto05_prisma__ = prisma;
}

export * from '@prisma/client';
export { Prisma } from '@prisma/client';
export default prisma;
