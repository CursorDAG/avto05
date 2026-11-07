#!/usr/bin/env node
// Разведка production окружения через SSH для деплоя avto05.ru
// Запуск: node scripts/deploy-recon.mjs

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const IS_WIN = process.platform === 'win32';
const HELPER = 'D:\\www\\masterdoc\\server-credentials.ps1';

if (!IS_WIN) {
  console.error('Этот скрипт работает только на Windows (требуется masterdoc credentials helper).');
  process.exit(1);
}

if (!existsSync(HELPER)) {
  console.error(`${HELPER} не найден.`);
  process.exit(1);
}

function ssh(command) {
  return new Promise((resolve) => {
    const psCmd = `. '${HELPER}'; Invoke-ServerSsh 194.58.114.184 '${command.replace(/'/g, "''")}'`;
    const proc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let out = '';
    proc.stdout.on('data', (d) => (out += d));
    proc.stderr.on('data', (d) => (out += d));
    proc.on('close', (code) => resolve({ code, out }));
    setTimeout(() => { proc.kill(); resolve({ code: 124, out: out + '\n[timeout 90s]' }); }, 90000);
  });
}

console.log('=== Avto05 Production Reconnaissance ===\n');

(async () => {
  console.log('[1/6] Базовая информация хоста');
  let res = await ssh('hostname && uname -a && whoami');
  console.log(res.out.trim());

  console.log('\n[2/6] Поиск существующих checkout avto05');
  res = await ssh("find /root /opt /var/www /home -maxdepth 3 -name 'avto05.ru' -o -name 'avto05' 2>/dev/null | head -10");
  console.log(res.out.trim() || '(не найдено)');

  console.log('\n[3/6] Docker доступен?');
  res = await ssh("docker --version 2>/dev/null && docker compose version 2>/dev/null || echo 'Docker не установлен'");
  console.log(res.out.trim());

  console.log('\n[4/6] Запущенные контейнеры avto05');
  res = await ssh("docker ps -a --filter 'name=avto05' --format 'table {{.Names}}\\t{{.Status}}\\t{{.Ports}}' 2>/dev/null || echo 'Нет контейнеров'");
  console.log(res.out.trim());

  console.log('\n[5/6] Git репозитории в /opt и /root');
  res = await ssh("find /opt /root -maxdepth 3 -name '.git' -type d 2>/dev/null | sed 's|/.git||' | head -5");
  console.log(res.out.trim() || '(не найдено)');

  console.log('\n[6/6] Nginx виртуальные хосты avto05');
  res = await ssh("grep -l 'avto05' /etc/nginx/sites-enabled/* /etc/nginx/conf.d/* 2>/dev/null | head -3");
  console.log(res.out.trim() || '(не найдено)');

  console.log('\n=== Результат ===');
  console.log('Проверь вывод выше и определи DEPLOY_PATH, есть ли docker compose, nginx проксирует avto05.ru');
})();
