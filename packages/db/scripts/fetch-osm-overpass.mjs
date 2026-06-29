// Standalone fetcher: low-level https.request streaming into a file
// to avoid Windows TLS buffering / keep-alive idle timeout that truncates
// the Overpass response midway.
import fs from 'node:fs';
import https from 'node:https';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';

const URL_LIST = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const QUERY = `
[out:json][timeout:240][maxsize:536870912];
area(3600109876)->.da;
(
  node[place~"^(city|town|village|hamlet|isolated_dwelling)$"](area.da);
  way[place~"^(city|town|village|hamlet|isolated_dwelling)$"](area.da);
  relation[place~"^(city|town|village|hamlet|isolated_dwelling)$"](area.da);
);
out center tags;
`;

const OUT =
  process.argv[2] ?? 'D:/www/projects/avto05.ru/packages/db/data/sources/osm-dagestan-raw.json';

function postOverpass(urlStr) {
  return new Promise((resolve) => {
    const u = new URL(urlStr);
    const body = 'data=' + encodeURIComponent(QUERY);
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body),
          'Accept-Encoding': 'gzip',
          Connection: 'close',
          'User-Agent': 'avto05.ru-catalog-import/1.0',
        },
      },
      async (res) => {
        console.log(`[fetch] ${urlStr} -> ${res.statusCode} (${res.headers['content-encoding'] ?? 'identity'})`);
        if (res.statusCode !== 200) {
          res.resume();
          resolve(false);
          return;
        }
        try {
          const ws = fs.createWriteStream(OUT);
          const streams = [res];
          if (res.headers['content-encoding'] === 'gzip') streams.push(zlib.createGunzip());
          streams.push(ws);
          let bytes = 0;
          res.on('data', (c) => {
            bytes += c.length;
          });
          const start = Date.now();
          const ticker = setInterval(() => {
            console.log(
              `[fetch] ... ${(bytes / 1024).toFixed(0)} KB in ${((Date.now() - start) / 1000).toFixed(0)}s`,
            );
          }, 10000);
          await pipeline(...streams);
          clearInterval(ticker);
          console.log(
            `[fetch] done raw=${bytes} bytes file=${fs.statSync(OUT).size} bytes in ${((Date.now() - start) / 1000).toFixed(0)}s`,
          );
          resolve(true);
        } catch (err) {
          console.warn(`[fetch] stream ${urlStr} FAILED: ${err}`);
          resolve(false);
        }
      },
    );
    req.setTimeout(15 * 60 * 1000, () => {
      console.warn(`[fetch] ${urlStr} socket timeout`);
      req.destroy();
    });
    req.on('error', (err) => {
      console.warn(`[fetch] ${urlStr} req error: ${err}`);
      resolve(false);
    });
    req.setSocketKeepAlive(true, 30_000);
    req.write(body);
    req.end();
  });
}

(async () => {
  for (const url of URL_LIST) {
    console.log(`[fetch] POST ${url}`);
    if (await postOverpass(url)) {
      // validate JSON completeness
      try {
        const txt = fs.readFileSync(OUT, 'utf8');
        const obj = JSON.parse(txt);
        console.log(`[fetch] parsed OK, elements=${obj.elements.length}`);
        process.exit(0);
      } catch (err) {
        console.warn(`[fetch] parse failed, truncated? ${err.message}`);
      }
    }
  }
  console.error('[fetch] all endpoints failed');
  process.exit(1);
})();
