const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.lrc': 'text/plain; charset=utf-8'
};

const PROXY_HOSTS = new Set([
  'lrclib.net',
  'music.163.com',
  'lyrics.kugou.com',
  'mobilecdnbj.kugou.com',
  'api.deezer.com',
  'itunes.apple.com',
  'i.ytimg.com',
  'img.youtube.com',
  'e-cdns-images.dzcdn.net',
  'cdn-images.dzcdn.net',
  'e-cdn-images.dzcdn.net',
  'lh3.googleusercontent.com',
]);

function isAllowedProxyHost(hostname) {
  if (PROXY_HOSTS.has(hostname)) return true;
  if (/^is\d-ssl\.mzstatic\.com$/i.test(hostname)) return true;
  if (/^p\d+\.music\.126\.net$/i.test(hostname)) return true;
  if (/^lh\d\.googleusercontent\.com$/i.test(hostname)) return true;
  return false;
}

const server = http.createServer(async (req, res) => {
  const rawUrl = req.url || '/';
  const qIdx = rawUrl.indexOf('?');
  const reqPath = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
  const query = qIdx >= 0 ? new URLSearchParams(rawUrl.slice(qIdx + 1)) : null;

  if (reqPath === '/__proxy') {
    const targetStr = query && query.get('url');
    let target;
    try { target = new URL(targetStr || ''); } catch (e) { target = null; }
    if (!target || !['http:', 'https:'].includes(target.protocol) || !isAllowedProxyHost(target.hostname)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ error: 'forbidden_proxy_host' }));
    }
    try {
      const upstream = await fetch(target.toString(), {
        signal: AbortSignal.timeout(8500),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          ...(target.hostname === 'music.163.com' || /^p\d+\.music\.126\.net$/i.test(target.hostname) ? { Referer: 'https://music.163.com/' } : {})
        }
      });
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.end(buf);
    } catch (e) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ error: String((e && e.message) || e) }));
    }
  }

  let rel;
  try { rel = decodeURIComponent(reqPath === '/' ? '/studio.html' : reqPath); }
  catch (e) { res.statusCode = 400; return res.end('Bad request'); }

  const abs = path.resolve(ROOT, '.' + path.sep + rel.replace(/^\/+/, ''));
  if (!abs.startsWith(ROOT + path.sep) && abs !== ROOT) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
    res.statusCode = 404;
    return res.end('Not found');
  }

  res.setHeader('Content-Type', MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  fs.createReadStream(abs).pipe(res);
});

server.listen(PORT, HOST, () => console.log('STUDIO_HTTP_' + PORT));
