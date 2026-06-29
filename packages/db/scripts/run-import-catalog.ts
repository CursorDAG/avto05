import { PrismaClient } from '@prisma/client';
import { importCatalog } from './import-catalog.js';

async function run() {
  const prisma = new PrismaClient();
  try {
    const summary = await importCatalog(prisma);
    console.log('summary', JSON.stringify(summary));
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('FAILED', err);
  process.exit(1);
});
