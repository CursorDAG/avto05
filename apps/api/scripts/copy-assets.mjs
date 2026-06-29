import { cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const assets = [
  ['src/modules/vin/data', 'dist/modules/vin/data'],
];

for (const [from, to] of assets) {
  await cp(join(root, from), join(root, to), { recursive: true });
  console.log(`copied ${from} -> ${to}`);
}
