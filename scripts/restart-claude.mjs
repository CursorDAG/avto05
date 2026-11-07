#!/usr/bin/env node
// Утилита для перезапуска Claude Desktop и ожидания готовности MCP-сервера
// После обновления dev-host-mcp.mjs запусти это, чтобы новые инструменты загрузились

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const IS_WIN = process.platform === 'win32';

if (!IS_WIN) {
  console.error('Работает только на Windows');
  process.exit(1);
}

console.log('Останавливаю Claude Desktop...');
const kill = spawn('taskkill', ['/IM', 'Claude.exe', '/F'], { stdio: 'inherit' });

kill.on('close', (code) => {
  if (code !== 0 && code !== 128) {
    console.error(`taskkill вернул код ${code} (возможно, Claude уже закрыт)`);
  }

  setTimeout(() => {
    console.log('\nЗапускаю Claude Desktop...');
    const paths = [
      'C:\\Users\\bityi\\AppData\\Local\\Programs\\Claude\\Claude.exe',
      'C:\\Program Files\\Claude\\Claude.exe',
    ];
    const claudePath = paths.find(p => existsSync(p));

    if (!claudePath) {
      console.error('Claude.exe не найден в стандартных путях. Запусти вручную.');
      process.exit(1);
    }

    spawn(claudePath, [], { detached: true, stdio: 'ignore' }).unref();
    console.log('Claude Desktop запущен. Подожди 10-15 секунд, пока MCP-сервер инициализируется.');
  }, 3000);
});
