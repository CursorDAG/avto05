#!/usr/bin/env node
/**
 * Avto05 watchdog — мониторинг прода (https://avto05.ru).
 *
 * Проверяет:
 *  - публичные страницы через nginx (сайт, health, ready, sitemap, каталог);
 *  - внутренние сервисы compose-сети (api, worker, web, admin, meili, minio);
 *  - срок действия TLS-сертификата;
 *  - заполнение диска контейнера (statfs overlay = диск LXC).
 *
 * При проблемах шлёт письмо через SMTP-релей из .env.prod (nodemailer).
 * Алерт уходит при переходе в FAIL и повторяется раз в REPEAT_MS, пока не
 * восстановится; после восстановления — письмо RECOVERED.
 *
 * Запуск:
 *   node watchdog.mjs             # бесконечный цикл проверок
 *   node watchdog.mjs --self-test # отправить тестовое письмо и выйти
 */
import { readFile, statfs, writeFile } from 'node:fs/promises';
import tls from 'node:tls';

import nodemailer from 'nodemailer';

const STATE_FILE = '/tmp/avto05-monitor-state.json';
const PUBLIC_URL = (process.env.MONITOR_PUBLIC_URL || 'https://avto05.ru').replace(/\/+$/, '');
const ALERT_TO = process.env.MONITOR_ALERT_EMAIL || 'avto05@3k.su';
const INTERVAL_MS = Number(process.env.MONITOR_INTERVAL_MS || 120000);
const REPEAT_MS = Number(process.env.MONITOR_REPEAT_MS || 3600000);
const WARN_REPEAT_MS = Number(process.env.MONITOR_WARN_REPEAT_MS || 86400000);
const DISK_WARN_PCT = Number(process.env.MONITOR_DISK_WARN_PCT || 85);
const DISK_FAIL_PCT = Number(process.env.MONITOR_DISK_FAIL_PCT || 93);
const TLS_WARN_DAYS = Number(process.env.MONITOR_TLS_WARN_DAYS || 14);
const SLOW_MS = 5000;

const log = (level, msg, extra = {}) => {
  console.log(JSON.stringify({ time: new Date().toISOString(), level, msg, ...extra }));
};

const HTTP_CHECKS = [
  { name: 'site:home', url: PUBLIC_URL + '/', expect: 200 },
  { name: 'site:health', url: PUBLIC_URL + '/api/v1/health', expect: 200, json: true },
  { name: 'site:ready', url: PUBLIC_URL + '/api/v1/ready', expect: 200, json: true },
  { name: 'site:sitemap', url: PUBLIC_URL + '/sitemap.xml', expect: 200 },
  { name: 'site:catalog', url: PUBLIC_URL + '/api/v1/catalog/brands', expect: 200, json: true },
  { name: 'svc:api-health', url: 'http://api:4000/v1/health', expect: 200 },
  { name: 'svc:api-ready', url: 'http://api:4000/v1/ready', expect: 200 },
  { name: 'svc:worker', url: 'http://worker:4100/health', expect: 200, optional: true },
  { name: 'svc:web', url: 'http://web:3000/robots.txt', expect: 200, optional: true },
  { name: 'svc:admin', url: 'http://admin:3001/login', expect: 200, optional: true },
  { name: 'svc:meili', url: 'http://meilisearch:7700/health', expect: 200, optional: true },
  { name: 'svc:minio-optional', url: 'http://minio:9000/minio/health/live', expect: 200, optional: true },
];

async function httpCheck(check) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(check.url, { signal: controller.signal, redirect: 'manual' });
    const elapsed = Date.now() - started;
    const isJson = (res.headers.get('content-type') || '').includes('json');
    if (check.json && !isJson) {
      return { name: check.name, ok: false, detail: 'expected JSON, got ' + (res.headers.get('content-type') || '?') };
    }
    const statusOk = res.status === check.expect;
    const ok = check.optional ? res.status < 500 : statusOk;
    return {
      name: check.name,
      ok,
      detail: ok
        ? String(res.status) + ' ' + elapsed + 'ms' + (elapsed > SLOW_MS ? ' (slow!)' : '')
        : 'status=' + res.status + ' expected=' + check.expect + ' ' + elapsed + 'ms',
    };
  } catch (error) {
    return { name: check.name, ok: false, detail: 'request failed: ' + error.message };
  } finally {
    clearTimeout(timer);
  }
}

function tlsCheck(hostname) {
  return new Promise((resolve) => {
    const socket = tls.connect({ host: hostname, port: 443, servername: hostname, timeout: 10000 }, () => {
      try {
        const cert = socket.getPeerCertificate();
        const validTo = cert && cert.valid_to ? new Date(cert.valid_to) : null;
        socket.end();
        if (!validTo || Number.isNaN(validTo.getTime())) {
          resolve({ name: 'tls', ok: false, detail: 'no certificate' });
          return;
        }
        const days = Math.floor((validTo.getTime() - Date.now()) / 86400000);
        resolve({ name: 'tls', ok: days > 3, warn: days < TLS_WARN_DAYS, detail: 'expires in ' + days + ' days' });
      } catch (error) {
        socket.destroy();
        resolve({ name: 'tls', ok: false, detail: 'tls error: ' + error.message });
      }
    });
    socket.on('error', (error) => resolve({ name: 'tls', ok: false, detail: 'tls error: ' + error.message }));
    socket.on('timeout', () => {
      socket.destroy();
      resolve({ name: 'tls', ok: false, detail: 'tls timeout' });
    });
  });
}

async function diskCheck() {
  try {
    const { bsize, blocks, bavail } = await statfs('/');
    const total = blocks * bsize;
    const free = bavail * bsize;
    const usedPct = Math.round((1 - free / total) * 100);
    return {
      name: 'disk',
      ok: usedPct < DISK_FAIL_PCT,
      warn: usedPct >= DISK_WARN_PCT,
      detail: 'used ' + usedPct + '% of ' + Math.round(total / 1024 ** 3) + 'G',
    };
  } catch (error) {
    return { name: 'disk', ok: false, detail: 'statfs failed: ' + error.message };
  }
}

function mailer() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || 'false') === 'true';
  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure && port === 587,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || '' } : undefined,
    tls: Object.assign(
      { rejectUnauthorized: true },
      process.env.SMTP_TLS_SERVERNAME ? { servername: process.env.SMTP_TLS_SERVERNAME } : {},
    ),
  });
}

async function sendAlert(subject, lines) {
  const transport = mailer();
  const text = lines.join('\n');
  if (!transport) {
    log('error', 'smtp not configured, alert not sent', { subject });
    return false;
  }
  try {
    await transport.sendMail({
      from: process.env.SMTP_FROM || 'Avto05 monitor <avto05@3k.su>',
      to: ALERT_TO,
      subject,
      text,
      html: '<pre style="font:13px/1.5 ui-monospace,Menlo,Consolas,monospace">' + text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</pre>',
    });
    log('info', 'alert email sent', { subject, to: ALERT_TO });
    return true;
  } catch (error) {
    log('error', 'alert email failed', { error: error.message });
    return false;
  }
}

async function readState() {
  try {
    return JSON.parse(await readFile(STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function saveState(state) {
  try {
    await writeFile(STATE_FILE, JSON.stringify(state));
  } catch (error) {
    log('error', 'state write failed', { error: error.message });
  }
}

function formatCycle(now, results, failures, warnings) {
  const lines = [
    'Avto05 monitor — ' + new Date(now).toISOString(),
    'Проверок: ' + results.length + ', проблем: ' + failures.length + ', предупреждений: ' + warnings.length,
    '',
    ...failures.map((f) => 'FAIL  ' + f.name + ': ' + f.detail),
    ...warnings.map((w) => 'WARN  ' + w.name + ': ' + w.detail),
    '',
    'Все проверки:',
    ...results.map((r) => (r.ok ? 'ok  ' : 'FAIL') + '  ' + r.name + ': ' + r.detail),
  ];
  return lines;
}

async function runCycle(state) {
  const results = await Promise.all([
    ...HTTP_CHECKS.map((check) => httpCheck(check)),
    tlsCheck('avto05.ru'),
    diskCheck(),
  ]);

  const failures = results.filter((r) => !r.ok);
  const warnings = results.filter((r) => r.ok && r.warn);
  const now = Date.now();
  let changed = false;

  if (failures.length > 0) {
    const shouldAlert = !state.failingSince || now - (state.lastAlertAt || 0) > REPEAT_MS;
    if (shouldAlert) {
      const firstFail = !state.failingSince;
      const subject = firstFail
        ? '[avto05] ALERT: ' + failures.length + ' проверок упало'
        : '[avto05] STILL DOWN: ' + failures.length + ' проверок упало';
      await sendAlert(subject, formatCycle(now, results, failures, warnings));
      state.lastAlertAt = now;
      changed = true;
    }
    if (!state.failingSince) {
      state.failingSince = now;
      changed = true;
    }
  } else if (state.failingSince) {
    await sendAlert('[avto05] RECOVERED: все проверки прошли', formatCycle(now, results, [], warnings));
    state.failingSince = 0;
    state.lastAlertAt = 0;
    changed = true;
  }

  for (const warning of warnings) {
    const key = warning.name === 'disk' ? 'lastDiskWarnAt' : warning.name === 'tls' ? 'lastTlsWarnAt' : null;
    if (!key) continue;
    if (!state[key] || now - state[key] > WARN_REPEAT_MS) {
      await sendAlert('[avto05] WARN: ' + warning.name + ' — ' + warning.detail, formatCycle(now, results, [], warnings));
      state[key] = now;
      changed = true;
    }
  }

  if (failures.length === 0) {
    log('info', 'checks ok', { checks: results.length, warnings: warnings.length });
  } else {
    log('error', 'checks failed', { failures: failures.map((f) => f.name + ': ' + f.detail) });
  }

  if (changed) await saveState(state);
  return { failures, warnings };
}

async function selfTest() {
  const ok = await sendAlert('[avto05] self-test: мониторинг настроен', [
    'Это тестовое письмо от watchdog avto05.ru.',
    '',
    'Публичный URL: ' + PUBLIC_URL,
    'Получатель алертов: ' + ALERT_TO,
    'Интервал: ' + INTERVAL_MS + ' мс, повтор алерта: ' + REPEAT_MS + ' мс',
    'SMTP: ' + (process.env.SMTP_HOST || '(не задан)') + ':' + (process.env.SMTP_PORT || 587),
  ]);
  process.exit(ok ? 0 : 1);
}

async function main() {
  if (process.argv.includes('--self-test')) {
    await selfTest();
    return;
  }

  // --once: один цикл проверок и выход (ручной прогон / cron-режим).
  if (process.argv.includes('--once')) {
    const state = await readState();
    const result = await runCycle(state);
    process.exit(result.failures.length > 0 ? 2 : 0);
  }

  log('info', 'watchdog started', {
    publicUrl: PUBLIC_URL,
    alertTo: ALERT_TO,
    intervalMs: INTERVAL_MS,
    checks: HTTP_CHECKS.length,
    smtpHost: process.env.SMTP_HOST || '(not set)',
  });

  const state = await readState();
  let stopping = false;
  const stop = (signal) => {
    log('info', 'watchdog stopping', { signal });
    stopping = true;
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));

  while (!stopping) {
    const started = Date.now();
    try {
      await runCycle(state);
    } catch (error) {
      log('error', 'cycle crashed', { error: error.message, stack: (error.stack || '').slice(0, 400) });
    }
    const wait = Math.max(1000, INTERVAL_MS - (Date.now() - started));
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

main().catch((error) => {
  log('error', 'fatal', { error: error.message, stack: (error.stack || '').slice(0, 500) });
  process.exit(1);
});
