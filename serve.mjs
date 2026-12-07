import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
};

const args = new Set(process.argv.slice(2));
const noOpen = args.has('--no-open');
const requestedPort = Number(process.env.PORT || 4173);

async function createStaticServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/') relPath = '/index.html';

      const safePath = path.normalize(path.join(DIST_DIR, relPath));
      if (!safePath.startsWith(DIST_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let targetPath = safePath;
      try {
        const stat = await fs.stat(targetPath);
        if (stat.isDirectory()) {
          targetPath = path.join(targetPath, 'index.html');
        }
      } catch {
        if (!path.extname(targetPath)) {
          targetPath = path.join(DIST_DIR, 'index.html');
        } else {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
      }

      const data = await fs.readFile(targetPath);
      const ext = path.extname(targetPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    } catch (err) {
      res.writeHead(500);
      res.end('Internal server error');
      console.error(err);
    }
  });

  const tryListen = (port) =>
    new Promise((resolve, reject) => {
      server.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && port < requestedPort + 20) {
          resolve(tryListen(port + 1));
        } else {
          reject(err);
        }
      });
      server.listen(port, '127.0.0.1', () => resolve(port));
    });

  const boundPort = await tryListen(requestedPort);
  const url = `http://127.0.0.1:${boundPort}/`;
  console.log(`ZZZ Drafter running at ${url}`);
  console.log('Press Ctrl+C to stop.');

  if (!noOpen && process.platform === 'win32') {
    exec(`cmd /c start "" "${url}"`);
  }
}

createStaticServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
