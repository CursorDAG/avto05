import http from 'node:http';

import type { Logger } from 'pino';

interface HealthDeps {
  isReady: () => Promise<boolean>;
}

export function startHealthServer(
  port: number,
  host: string,
  deps: HealthDeps,
  logger: Logger,
): http.Server {
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET') {
      res.statusCode = 405;
      res.end();
      return;
    }
    if (req.url === '/health') {
      res.statusCode = 200;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    if (req.url === '/ready') {
      void deps
        .isReady()
        .then((ready) => {
          res.statusCode = ready ? 200 : 503;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ status: ready ? 'ok' : 'unavailable' }));
        })
        .catch(() => {
          res.statusCode = 503;
          res.end();
        });
      return;
    }
    res.statusCode = 404;
    res.end();
  });

  server.listen(port, host, () => {
    logger.info({ host, port }, 'worker health server listening');
  });
  return server;
}
