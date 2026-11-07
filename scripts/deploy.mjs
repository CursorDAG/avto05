#!/usr/bin/env node
// Полный цикл деплоя avto05.ru на production (194.58.114.184)
// Требует: node, masterdoc credentials helper, git
// Запуск: node scripts/deploy.mjs [--dry-run]

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { argv } from 'node:process';

const IS_WIN = process.platform === 'win32';
const DRY_RUN = argv.includes('--dry-run');
const HELPER = 'D:\\www\\masterdoc\\server-credentials.ps1';
const EDGE_HOST = '194.58.114.184';

if (!IS_WIN) {
  console.error('❌ Работает только на Windows (требует masterdoc credentials)');
  process.exit(1);
}

if (!existsSync(HELPER)) {
  console.error(`❌ ${HELPER} не найден`);
  process.exit(1);
}

function ssh(command, { timeout = 90000 } = {}) {
  return new Promise((resolve) => {
    const escaped = command.replace(/'/g, "''");
    const psCmd = `. '${HELPER}'; Invoke-ServerSsh ${EDGE_HOST} '${escaped}'`;
    const proc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let out = '';
    proc.stdout.on('data', (d) => (out += d));
    proc.stderr.on('data', (d) => (out += d));
    proc.on('close', (code) => resolve({ code: code ?? 1, out: out.trim() }));
    const timer = setTimeout(() => {
      proc.kill();
      resolve({ code: 124, out: out.trim() + '\n[timeout]' });
    }, timeout);
    proc.on('close', () => clearTimeout(timer));
  });
}

async function step(name, fn) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`${name}`);
  console.log('='.repeat(60));
  const result = await fn();
  if (result?.code !== 0 && result?.code !== undefined) {
    console.error(`❌ Команда завершилась с кодом ${result.code}`);
    console.error(result.out);
    process.exit(result.code);
  }
  if (result?.out) console.log(result.out);
  return result;
}

console.log('🚀 Avto05.ru Production Deployment');
console.log(`   Хост: ${EDGE_HOST}`);
console.log(`   Режим: ${DRY_RUN ? 'DRY RUN (без изменений)' : 'PRODUCTION'}\n`);

(async () => {
  // Шаг 1: Разведка
  const recon = await step('🔍 Разведка окружения', () =>
    ssh("hostname && echo '---' && find /root /opt /var/www -maxdepth 3 -name 'avto05*' -type d 2>/dev/null | head -5")
  );

  const paths = recon.out.split('\n').filter(l => l.includes('avto05'));
  if (paths.length === 0) {
    console.error('❌ Не найдено checkout avto05 на сервере. Создай вручную: git clone ... /opt/avto05.ru');
    process.exit(1);
  }

  const DEPLOY_PATH = paths[0].trim();
  console.log(`✅ Найден checkout: ${DEPLOY_PATH}`);

  // Шаг 2: Проверка Docker
  await step('🐋 Проверка Docker', () => ssh('docker --version && docker compose version'));

  // Шаг 3: Git pull
  if (DRY_RUN) {
    console.log('⏭️  [DRY RUN] Пропускаю git pull');
  } else {
    await step('📥 Git pull (main)', () => ssh(`cd ${DEPLOY_PATH} && git fetch origin && git reset --hard origin/main`));
  }

  // Шаг 4: Проверка .env.prod
  await step('🔐 Проверка .env.prod', () => ssh(`test -f ${DEPLOY_PATH}/.env.prod && echo 'OK' || echo 'MISSING'`));

  // Шаг 5: Остановка старых контейнеров
  if (DRY_RUN) {
    console.log('⏭️  [DRY RUN] Пропускаю docker compose down');
  } else {
    await step('⏹️  Остановка старых контейнеров', () =>
      ssh(`cd ${DEPLOY_PATH} && docker compose -f infra/compose/prod.yml --env-file .env.prod down`)
    );
  }

  // Шаг 6: Сборка образов
  if (DRY_RUN) {
    console.log('⏭️  [DRY RUN] Пропускаю docker compose build');
  } else {
    await step('🔨 Сборка Docker-образов (займёт 5-10 мин)', () =>
      ssh(`cd ${DEPLOY_PATH} && docker compose -f infra/compose/prod.yml --env-file .env.prod build`, { timeout: 600000 })
    );
  }

  // Шаг 7: Запуск
  if (DRY_RUN) {
    console.log('⏭️  [DRY RUN] Пропускаю docker compose up');
  } else {
    await step('🚀 Запуск stack (migrate -> api/worker/web/admin)', () =>
      ssh(`cd ${DEPLOY_PATH} && docker compose -f infra/compose/prod.yml --env-file .env.prod up -d`)
    );
  }

  // Шаг 8: Проверка
  await step('🏥 Проверка здоровья', async () => {
    await new Promise(r => setTimeout(r, 5000)); // Подождать 5 сек
    return ssh(`docker ps --filter 'name=avto05' --format 'table {{.Names}}\\t{{.Status}}'`);
  });

  console.log('\n' + '='.repeat(60));
  console.log('✅ Деплой завершён');
  console.log('='.repeat(60));
  console.log('\nПроверь вручную:');
  console.log(`  curl -fsS https://avto05.ru/api/v1/health`);
  console.log(`  curl -fsS https://avto05.ru/`);
  console.log('\nЛоги API: docker logs avto05-api');
  console.log('Логи web: docker logs avto05-web\n');
})();
