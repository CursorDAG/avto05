// Локальная прод-сборка на Windows: без standalone (он падает на symlink-ах
// без Developer Mode). В Docker standalone остаётся включённым.
import { spawnSync } from 'node:child_process';

const result = spawnSync('next', ['build'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, NEXT_STANDALONE: '0' },
});

process.exit(result.status ?? 1);
