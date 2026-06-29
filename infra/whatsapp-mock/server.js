// Минимальный мок Green API для локальной разработки.
// Без внешних зависимостей — только встроенный http модуль.
//
// Эндпоинты:
//   GET  /health
//   POST /waInstance:idInstance/sendMessage/:token
//   POST /sendMessage   (упрощённый вариант для тестов)
//
// Все принятые сообщения логируются в stdout и в /tmp/messages.log.

const http = require('node:http');
const fs = require('node:fs');

const PORT = process.env.PORT ? Number(process.env.PORT) : 3030;
const LOG_PATH = process.env.LOG_PATH || '/tmp/wa-mock.log';

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, { ok: true, service: 'whatsapp-mock' });
  }

  // Green API style: /waInstance:id/sendMessage/:token
  const greenApi = /^\/waInstance[^/]+\/sendMessage\/[^/]+$/.test(url.pathname);

  if (req.method === 'POST' && (greenApi || url.pathname === '/sendMessage')) {
    let body = {};
    try {
      body = await readBody(req);
    } catch {
      return send(res, 400, { error: 'invalid_json' });
    }

    const entry = {
      ts: new Date().toISOString(),
      path: url.pathname,
      to: body.chatId || body.phone || body.to || null,
      message: body.message || body.text || null,
    };
    const line = JSON.stringify(entry);
    console.info('[wa-mock]', line);
    try {
      fs.appendFileSync(LOG_PATH, line + '\n');
    } catch {
      /* ignore */
    }

    return send(res, 200, {
      idMessage: 'mock-' + Math.random().toString(36).slice(2, 12),
    });
  }

  send(res, 404, { error: 'not_found' });
});

server.listen(PORT, () => {
  console.info(`[wa-mock] listening on :${PORT}`);
});
