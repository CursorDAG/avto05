#!/usr/bin/env node
// MCP-сервер (stdio) для управления dev-окружением avto05.ru на Windows-хосте.
// Даёт агенту фиксированный набор операций (docker compose, prisma, pnpm dev) вместо произвольного shell.
// Без зависимостей: запускается системным node, не трогает бандл и lockfile монорепы.
// Подключение и список инструментов: RECOVERY-INSTRUCTIONS.md.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(process.env.AVTO05_ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const COMPOSE = path.join(ROOT, 'infra', 'compose', 'dev.yml');
const ENV_FILE = path.join(ROOT, '.env');
const RESTORE_PS1 = path.join(ROOT, 'RESTORE-DEV-ENV.ps1');
// Логи и PID вне репозитория, чтобы не светиться в git status.
const STATE_DIR = path.join(os.tmpdir(), 'avto05-dev-host');
const DEV_PID_FILE = path.join(STATE_DIR, 'dev.json');
const DEV_PORTS = { web: 3000, admin: 3001, api: 4000 };
const IS_WIN = process.platform === 'win32';
const OUTPUT_LIMIT = 200_000;

fs.mkdirSync(STATE_DIR, { recursive: true });
const logPath = (job) => path.join(STATE_DIR, `${job}.log`);
const jobs = new Map();

function loadDotEnv() {
  const vars = {};
  if (!fs.existsSync(ENV_FILE)) return vars;
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    const quoted = value.match(/^"(.*)"$/) ?? value.match(/^'(.*)'$/);
    value = quoted ? quoted[1] : value.replace(/\s+#.*$/, '');
    vars[m[1]] = value;
  }
  return vars;
}

// Переменные процесса важнее .env — как у dotenv.
const withDotEnv = () => ({ ...loadDotEnv(), ...process.env });

function run(cmd, args, { shell = false, timeoutMs = 60_000, env = process.env } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let settled = false;
    let timer;
    const append = (chunk) => { if (out.length < OUTPUT_LIMIT) out += chunk; };
    const finish = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, out });
    };
    // shell нужен только для pnpm: на Windows это pnpm.cmd, который без cmd.exe не запустить.
    const child = spawn(cmd, args, { cwd: ROOT, env, shell, windowsHide: true });
    child.stdout.setEncoding('utf8').on('data', append);
    child.stderr.setEncoding('utf8').on('data', append);
    child.on('error', (err) => { append(`\n${err.message}`); finish(127); });
    child.on('close', (code) => finish(code ?? 1));
    timer = setTimeout(() => {
      append(`\n[timeout ${timeoutMs / 1000}s — процесс остановлен]`);
      killTree(child.pid);
      finish(124);
    }, timeoutMs);
  });
}

function killTree(pid) {
  if (!pid) return Promise.resolve();
  if (IS_WIN) return run('taskkill', ['/PID', String(pid), '/T', '/F'], { timeoutMs: 15_000 });
  try { process.kill(-pid, 'SIGTERM'); } catch { try { process.kill(pid, 'SIGTERM'); } catch { /* уже завершён */ } }
  return Promise.resolve();
}

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: 'localhost' });
    const done = (open) => { socket.destroy(); resolve(open); };
    socket.setTimeout(500, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

async function devPortState() {
  const entries = await Promise.all(
    Object.entries(DEV_PORTS).map(async ([name, port]) => [name, port, await isPortOpen(port)]),
  );
  return { entries, anyOpen: entries.some(([, , open]) => open) };
}

// Остатки неудачного prisma generate: dll держал dev-сервер, rename не прошёл.
function staleEngineFiles() {
  const pnpmDir = path.join(ROOT, 'node_modules', '.pnpm');
  if (!fs.existsSync(pnpmDir)) return [];
  return fs.readdirSync(pnpmDir)
    .filter((d) => d.startsWith('@prisma+client@'))
    .map((d) => path.join(pnpmDir, d, 'node_modules', '.prisma', 'client'))
    .filter((dir) => fs.existsSync(dir))
    .flatMap((dir) => fs.readdirSync(dir).filter((f) => /^query_engine-.*\.tmp\d*$/.test(f)).map((f) => path.join(dir, f)));
}

function readDevPid() {
  try { return JSON.parse(fs.readFileSync(DEV_PID_FILE, 'utf8')); } catch { return null; }
}

function tailFile(file, lines) {
  if (!fs.existsSync(file)) return null;
  const size = fs.statSync(file).size;
  const length = Math.min(size, 64 * 1024);
  const buf = Buffer.alloc(length);
  const fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, buf, 0, length, size - length); } finally { fs.closeSync(fd); }
  // eslint-disable-next-line no-control-regex -- вырезаем ANSI-цвета turbo/next из лога
  return buf.toString('utf8').replace(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/).slice(-lines).join('\n');
}

const tail = (text, n = 60) => text.trimEnd().split(/\r?\n/).slice(-n).join('\n');

const fmtPorts = (entries) => entries.map(([name, port, open]) => `${name}:${port} ${open ? 'UP' : 'down'}`).join(', ');
const runResult = (res) => (res.code === 0 ? tail(res.out) || 'OK' : { error: `exit ${res.code}\n${tail(res.out)}` });

// PID из файла мог достаться другому процессу после перезагрузки — убиваем только cmd.exe, который создаёт shell: true.
async function processAlive(pid) {
  if (!pid) return false;
  if (!IS_WIN) { try { process.kill(pid, 0); return true; } catch { return false; } }
  const { out } = await run('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { timeoutMs: 10_000 });
  return /^"cmd\.exe"/im.test(out);
}

function startJob(name, cmd, args, { shell = false, detached = false, env = process.env } = {}) {
  return new Promise((resolve) => {
    const fd = fs.openSync(logPath(name), 'w');
    // stdout в файл, а не в pipe: detached-процесс переживает перезапуск этого сервера и не должен писать в закрытый pipe.
    const child = spawn(cmd, args, { cwd: ROOT, env, shell, detached, windowsHide: true, stdio: ['ignore', fd, fd] });
    fs.closeSync(fd);
    const job = { pid: child.pid, exitCode: null, startedAt: new Date().toISOString() };
    child.on('exit', (code) => { job.exitCode = code ?? 1; });
    child.once('error', (err) => {
      job.exitCode = 127;
      fs.appendFileSync(logPath(name), `\n${err.message}\n`);
      resolve({ ok: false, error: err.message });
    });
    child.once('spawn', () => {
      jobs.set(name, job);
      if (detached) child.unref();
      resolve({ ok: true, job });
    });
  });
}

function removeStaleEngineFiles() {
  let removed = 0;
  for (const file of staleEngineFiles()) {
    try { fs.rmSync(file); removed += 1; } catch { /* всё ещё заблокирован */ }
  }
  return removed;
}

function isLocalDatabase(url) {
  try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname); } catch { return false; }
}

async function toolStatus({ probe }) {
  if (probe === 'prod') {
    // Разведка production через SSH
    const helperPath = path.join('D:', 'www', 'masterdoc', 'server-credentials.ps1');
    if (!IS_WIN || !fs.existsSync(helperPath)) return { error: 'probe=prod работает только на Windows с masterdoc credentials' };
    const cmd = "hostname && uname -a && whoami && echo '---' && find /root /opt /var/www -maxdepth 3 -name 'avto05*' 2>/dev/null | head -10 && echo '---' && docker ps -a --filter 'name=avto05' --format 'table {{.Names}}\\t{{.Status}}' 2>/dev/null";
    const res = await run('powershell.exe', [
      '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
      `. '${helperPath}'; Invoke-ServerSsh 194.58.114.184 '${cmd.replace(/'/g, "''")}'`
    ], { timeoutMs: 90_000 });
    return res.code === 0 ? res.out : { error: `exit ${res.code}\n${tail(res.out)}` };
  }
  const lines = [`root: ${ROOT}`];
  const info = await run('docker', ['info', '--format', '{{.ServerVersion}}'], { timeoutMs: 15_000 });
  lines.push(info.code === 0 ? `docker engine: ${info.out.trim()}` : `docker engine: недоступен (${tail(info.out, 1) || `exit ${info.code}`})`);
  if (info.code === 0) {
    const ps = await run('docker', ['compose', '-f', COMPOSE, '--env-file', ENV_FILE, 'ps', '-a', '--format', '{{.Name}}\t{{.Status}}'], { timeoutMs: 20_000 });
    lines.push('containers:', ps.out.trim() ? ps.out.trim().replace(/^/gm, '  ') : '  (нет)');
  }
  const { entries } = await devPortState();
  lines.push(`dev ports: ${fmtPorts(entries)}`);
  const dev = readDevPid();
  if (dev) lines.push(`pnpm dev: pid ${dev.pid} (${(await processAlive(dev.pid)) ? 'жив' : 'не найден'}), с ${dev.startedAt}`);
  for (const [name, job] of jobs) lines.push(`job ${name}: ${job.exitCode === null ? 'running' : `exit ${job.exitCode}`} (pid ${job.pid})`);
  const stale = staleEngineFiles().length;
  if (stale) lines.push(`prisma: ${stale} остаточных query_engine *.tmp* (уберёт prisma generate при остановленном dev)`);
  return lines.join('\n');
}

async function toolEnvUp() {
  const current = jobs.get('env_up');
  if (current && current.exitCode === null) return `env_up уже выполняется (pid ${current.pid}). Прогресс: logs job=env_up`;
  const shell = IS_WIN ? 'powershell.exe' : 'pwsh';
  const res = await startJob('env_up', shell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', RESTORE_PS1, '-SkipDev']);
  if (!res.ok) return { error: `не удалось запустить ${shell}: ${res.error}` };
  return `env_up запущен (pid ${res.job.pid}): Docker -> compose up -> migrate deploy -> generate. Займёт до ~4 мин. Прогресс: logs job=env_up, итог: status.`;
}

async function toolDevStart() {
  const { entries, anyOpen } = await devPortState();
  if (anyOpen) return `dev уже отвечает: ${fmtPorts(entries)}`;
  // Одна строка команды вместо args: Node 24 предупреждает (DEP0190) о массиве аргументов вместе с shell: true.
  const res = await startJob('dev', 'pnpm dev', [], { shell: true, detached: true });
  if (!res.ok) return { error: `не удалось запустить pnpm dev: ${res.error}` };
  fs.writeFileSync(DEV_PID_FILE, JSON.stringify({ pid: res.job.pid, startedAt: res.job.startedAt }));
  return `pnpm dev запущен в фоне (pid ${res.job.pid}), лог: ${logPath('dev')}. Первая компиляция Next — 1–3 мин, проверяй через status.`;
}

async function toolDevStop() {
  const dev = readDevPid();
  const pid = dev?.pid ?? jobs.get('dev')?.pid;
  if (!pid || !(await processAlive(pid))) {
    fs.rmSync(DEV_PID_FILE, { force: true });
    const { entries, anyOpen } = await devPortState();
    return anyOpen
      ? { error: `pnpm dev запущен не через этот сервер — останови его в его окне. Порты: ${fmtPorts(entries)}` }
      : 'dev не запущен.';
  }
  await killTree(pid);
  fs.rmSync(DEV_PID_FILE, { force: true });
  await new Promise((r) => setTimeout(r, 1500));
  const { entries } = await devPortState();
  return `pnpm dev (pid ${pid}) остановлен. Порты: ${fmtPorts(entries)}`;
}

async function toolPrisma({ action }) {
  const env = withDotEnv();
  if (action === 'generate') {
    const { entries, anyOpen } = await devPortState();
    // Работающий dev держит query_engine-windows.dll.node: generate упадёт с EPERM и оставит *.tmp*.
    if (anyOpen) return { error: `dev-серверы работают (${fmtPorts(entries)}) — сначала dev_stop.` };
    const res = await run('pnpm --filter @avto05/db generate', [], { shell: true, env, timeoutMs: 180_000 });
    const removed = removeStaleEngineFiles();
    const note = removed ? `\nудалено остаточных *.tmp*: ${removed}` : '';
    return res.code === 0 ? `${tail(res.out)}${note}` : { error: `exit ${res.code}\n${tail(res.out)}${note}` };
  }
  if (action === 'migrate_status') {
    // exit 1 здесь означает «есть неприменённые миграции», а не сбой, — отдаём вывод как есть.
    const res = await run('pnpm --filter @avto05/db exec prisma migrate status', [], { shell: true, env, timeoutMs: 90_000 });
    return `exit ${res.code}\n${tail(res.out)}`;
  }
  if (action === 'migrate_deploy') {
    if (!isLocalDatabase(env.DATABASE_URL ?? '')) {
      return { error: 'DATABASE_URL указывает не на localhost — migrate deploy через этот сервер разрешён только для локальной БД.' };
    }
    return runResult(await run('pnpm --filter @avto05/db migrate:deploy', [], { shell: true, env, timeoutMs: 180_000 }));
  }
  return { error: `неизвестное action: ${action}. Допустимо: generate, migrate_status, migrate_deploy` };
}

function toolLogs({ job, lines = 80 }) {
  if (!['env_up', 'dev'].includes(job)) return { error: 'job: env_up | dev' };
  const n = Math.min(Math.max(Number(lines) || 80, 1), 500);
  return tailFile(logPath(job), n) ?? `лога ${job} ещё нет (${logPath(job)})`;
}

async function toolSshProd({ command }) {
  if (!IS_WIN) return { error: 'SSH через masterdoc credentials работает только на Windows' };
  const helperPath = path.join('D:', 'www', 'masterdoc', 'server-credentials.ps1');
  if (!fs.existsSync(helperPath)) return { error: `${helperPath} не найден` };
  const res = await run('powershell.exe', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
    `. '${helperPath}'; Invoke-ServerSsh 194.58.114.184 '${command.replace(/'/g, "''")}'`
  ], { timeoutMs: 120_000 });
  return res.code === 0 ? tail(res.out) : { error: `exit ${res.code}\n${tail(res.out)}` };
}

const TOOLS = [
  {
    name: 'status',
    description: 'Состояние dev-окружения avto05.ru: Docker Engine, контейнеры infra/compose/dev.yml, порты web/admin/api, фоновые задачи, остатки prisma *.tmp*. Параметр probe=prod — разведка production через SSH.',
    inputSchema: { type: 'object', properties: { probe: { type: 'string', enum: ['prod'] } } },
    handler: toolStatus,
  },
  {
    name: 'ssh_prod',
    description: 'Выполнить команду на production edge-сервере 194.58.114.184 через masterdoc credentials (Windows Credential Manager). Для разведки окружения, проверки состояния, git pull, docker compose.',
    inputSchema: {
      type: 'object',
      properties: { command: { type: 'string', description: 'Команда bash для выполнения на удалённом хосте' } },
      required: ['command'],
    },
    handler: toolSshProd,
  },
  {
    name: 'env_up',
    description: 'Фоном запускает RESTORE-DEV-ENV.ps1 -SkipDev: стартует Docker Desktop при необходимости, docker compose up, ждёт Postgres, prisma migrate deploy, prisma generate. Прогресс — logs job=env_up.',
    inputSchema: { type: 'object', properties: {} },
    handler: toolEnvUp,
  },
  {
    name: 'dev_start',
    description: 'Запускает `pnpm dev` (turbo: web 3000, admin 3001, api 4000, worker, mock-api) в фоне с логом в файл.',
    inputSchema: { type: 'object', properties: {} },
    handler: toolDevStart,
  },
  {
    name: 'dev_stop',
    description: 'Останавливает `pnpm dev`, запущенный через dev_start (всё дерево процессов). Нужно перед prisma generate.',
    inputSchema: { type: 'object', properties: {} },
    handler: toolDevStop,
  },
  {
    name: 'prisma',
    description: 'Prisma для @avto05/db с переменными из корневого .env. generate требует остановленного dev; migrate_deploy — только при DATABASE_URL на localhost.',
    inputSchema: {
      type: 'object',
      properties: { action: { type: 'string', enum: ['generate', 'migrate_status', 'migrate_deploy'] } },
      required: ['action'],
    },
    handler: toolPrisma,
  },
  {
    name: 'logs',
    description: 'Хвост лога фоновой задачи: env_up или dev.',
    inputSchema: {
      type: 'object',
      properties: {
        job: { type: 'string', enum: ['env_up', 'dev'] },
        lines: { type: 'integer', minimum: 1, maximum: 500, default: 80 },
      },
      required: ['job'],
    },
    handler: toolLogs,
  },
];

const send = (obj) => { process.stdout.write(JSON.stringify(obj) + '\n'); };

async function handle(msg) {
  if (msg.method === 'initialize') {
    return {
      protocolVersion: msg.params?.protocolVersion ?? '2024-11-05',
      serverInfo: { name: 'avto05-dev-host', version: '1.0.0' },
      capabilities: { tools: {} },
    };
  }
  if (msg.method === 'ping') return {};
  if (msg.method === 'tools/list') {
    return { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) };
  }
  if (msg.method === 'tools/call') {
    const tool = TOOLS.find((t) => t.name === msg.params?.name);
    if (!tool) return { isError: true, content: [{ type: 'text', text: `неизвестный tool: ${msg.params?.name}` }] };
    const args = typeof msg.params?.arguments === 'object' && msg.params.arguments !== null ? msg.params.arguments : {};
    try {
      const result = await tool.handler(args);
      if (typeof result === 'string') return { content: [{ type: 'text', text: result }] };
      if (result.error) return { isError: true, content: [{ type: 'text', text: result.error }] };
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: 'text', text: `${err.stack ?? err}` }] };
    }
  }
  // Уведомления — без ответа; неизвестный метод — error, только если клиент ждёт ответ (есть id).
  if (msg.id === undefined) return null;
  throw { code: -32601, message: `method not found: ${msg.method}` };
}

readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch (err) {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: `parse error: ${err.message}` } });
    return;
  }
  try {
    const result = await handle(msg);
    if (msg.id !== undefined && result !== null) send({ jsonrpc: '2.0', id: msg.id, result });
  } catch (err) {
    const error = err.code ? err : { code: -32603, message: err.message, data: err.stack };
    send({ jsonrpc: '2.0', id: msg.id ?? null, error });
  }
}).on('close', () => process.exit(0));

console.error(`avto05-dev-host MCP готов. ROOT=${ROOT}, STATE=${STATE_DIR}${IS_WIN ? '' : ' (запущен не на Windows — env_up/dev_start могут не работать)'}`);
