import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const ENQUIRIES_FILE = path.join(DATA_DIR, 'enquiries.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function handleEnquiryPost(req, res) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 8192) {
      req.destroy();
    }
  });
  req.on('end', () => {
    try {
      const data = JSON.parse(body || '{}');
      if (data.website) {
        return sendJson(res, 400, { ok: false, error: 'Invalid submission.' });
      }
      const name = String(data.name || '').trim();
      const email = String(data.email || '').trim();
      const date = String(data.date || '').trim();
      const service = String(data.service || 'Consultation').trim().slice(0, 80);
      const time = String(data.time || '').trim().slice(0, 20);

      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !date) {
        return sendJson(res, 400, { ok: false, error: 'Please provide a valid name, email, and preferred date.' });
      }

      fs.mkdirSync(DATA_DIR, { recursive: true });
      let existing = [];
      if (fs.existsSync(ENQUIRIES_FILE)) {
        try {
          existing = JSON.parse(fs.readFileSync(ENQUIRIES_FILE, 'utf8'));
          if (!Array.isArray(existing)) existing = [];
        } catch {
          existing = [];
        }
      }

      const ref = `SC-${Math.floor(1000 + Math.random() * 9000)}`;
      existing.push({
        ref,
        name: name.slice(0, 100),
        email: email.slice(0, 120),
        phone: String(data.phone || '').trim().slice(0, 30),
        service,
        date,
        time,
        message: String(data.message || '').trim().slice(0, 300),
        createdAt: new Date().toISOString(),
      });
      fs.writeFileSync(ENQUIRIES_FILE, JSON.stringify(existing, null, 2), 'utf8');
      return sendJson(res, 201, { ok: true, ref });
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Invalid request payload.' });
    }
  });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'POST' && urlPath === '/api/enquiries') {
    return handleEnquiryPost(req, res);
  }

  // Block public access to internal/server files, dotfiles, stored data, and backups
  const normalizedUrl = urlPath.replace(/\\/g, '/');
  if (
    normalizedUrl.startsWith('/data') ||
    normalizedUrl.startsWith('/_backup') ||
    normalizedUrl.split('/').some((seg) => seg.startsWith('.')) ||
    normalizedUrl === '/server.mjs' ||
    normalizedUrl === '/package.json' ||
    normalizedUrl === '/package-lock.json'
  ) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const relPath = normalizedUrl === '/' ? 'index.html' : normalizedUrl.replace(/^\/+/, '');
  const filePath = path.resolve(__dirname, relPath);

  if (filePath !== __dirname && !filePath.startsWith(__dirname + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    const etag = `"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    const isMedia = ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp' || ext === '.svg' || ext === '.mp4' || ext === '.webm';
    const cacheControl = isMedia ? 'public, max-age=86400' : 'public, max-age=0, must-revalidate';
    const range = req.headers.range;

    if (!range && req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl });
      res.end();
      return;
    }

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (Number.isNaN(start) || start >= stat.size || end >= stat.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
        ETag: etag,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    const isCompressible = ext === '.html' || ext === '.css' || ext === '.js' || ext === '.svg' || ext === '.json';
    const acceptGzip = /\bgzip\b/i.test(req.headers['accept-encoding'] || '');

    if (isCompressible && acceptGzip) {
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Encoding': 'gzip',
        Vary: 'Accept-Encoding',
        'Cache-Control': cacheControl,
        ETag: etag,
      });
      fs.createReadStream(filePath).pipe(zlib.createGzip()).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl,
      ETag: etag,
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SmileCraft server running at http://0.0.0.0:${PORT}`);
});
