const { app, BrowserWindow, ipcMain, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const AGENTS_API_URL = 'https://shiyu.darte.gg/api/shiyu/agents';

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

let server = null;
let mainWindow = null;

function getCacheDir() {
  return path.join(app.getPath('userData'), 'agent-cache');
}

async function fileExistsNonEmpty(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

const EXCLUDED_AGENT_IDS = new Set(['68f4d206e22e9d73d13ceb18']); // Soldier 0 - Anby (Buffed)
const EXCLUDED_ENKA_IDS = new Set(['1381_1']);

async function fetchRemoteAgents() {
  const res = await fetch(AGENTS_API_URL, {
    headers: {
      'User-Agent': 'ZZZ-Drafter/1.1',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching agent roster`);
  }
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('Unexpected empty agent list from remote API');
  }
  return data.filter((a) => !EXCLUDED_AGENT_IDS.has(a._id) && !EXCLUDED_ENKA_IDS.has(a.enkaId));
}

async function downloadToFile(url, destPath) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'ZZZ-Drafter/1.1',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  const ab = await res.arrayBuffer();
  const buf = Buffer.from(ab);
  if (buf.length === 0) {
    throw new Error(`Empty response for ${url}`);
  }
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.writeFile(destPath, buf);
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const current = idx++;
      await worker(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
}

function registerAgentUpdaterIpc() {
  ipcMain.handle('agents:get-cached', async () => {
    try {
      const cacheJson = path.join(getCacheDir(), 'agents.json');
      const raw = await fs.readFile(cacheJson, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  ipcMain.handle('agents:check-updates', async (_event, currentIds) => {
    try {
      const remoteAgents = await fetchRemoteAgents();
      const knownSet = new Set(Array.isArray(currentIds) ? currentIds : []);
      const newAgents = remoteAgents.filter((a) => !knownSet.has(a._id));

      const cacheDir = getCacheDir();
      let missingIconsCount = 0;
      for (const a of remoteAgents) {
        const iconRel = path.join('icons', `${a.enkaId}.webp`);
        const portRel = path.join('portraits', `${a.enkaId}.webp`);
        const hasIcon =
          (await fileExistsNonEmpty(path.join(cacheDir, 'agents', iconRel))) ||
          (await fileExistsNonEmpty(path.join(DIST_DIR, 'assets', 'agents', iconRel)));
        const hasPortrait =
          (await fileExistsNonEmpty(path.join(cacheDir, 'agents', portRel))) ||
          (await fileExistsNonEmpty(path.join(DIST_DIR, 'assets', 'agents', portRel)));
        if (!hasIcon || !hasPortrait) {
          missingIconsCount += 1;
        }
      }

      return {
        ok: true,
        totalRemote: remoteAgents.length,
        newAgents,
        missingIconsCount,
      };
    } catch (err) {
      return {
        ok: false,
        totalRemote: 0,
        newAgents: [],
        missingIconsCount: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

  ipcMain.handle('agents:apply-updates', async () => {
    try {
      const cacheDir = getCacheDir();
      let previousCount = 0;
      try {
        const prevRaw = await fs.readFile(path.join(cacheDir, 'agents.json'), 'utf8');
        const prev = JSON.parse(prevRaw);
        if (Array.isArray(prev)) previousCount = prev.length;
      } catch {
        // ignore
      }

      const remoteAgents = await fetchRemoteAgents();
      const jobs = [];

      for (const a of remoteAgents) {
        const iconCache = path.join(cacheDir, 'agents', 'icons', `${a.enkaId}.webp`);
        const iconDist = path.join(DIST_DIR, 'assets', 'agents', 'icons', `${a.enkaId}.webp`);
        if (!(await fileExistsNonEmpty(iconCache)) && !(await fileExistsNonEmpty(iconDist))) {
          jobs.push({
            url: a.avatarSrc || `https://static.darte.gg/zzz/characters/icons/${a.enkaId}.webp`,
            dest: iconCache,
          });
        }

        const portCache = path.join(cacheDir, 'agents', 'portraits', `${a.enkaId}.webp`);
        const portDist = path.join(DIST_DIR, 'assets', 'agents', 'portraits', `${a.enkaId}.webp`);
        if (!(await fileExistsNonEmpty(portCache)) && !(await fileExistsNonEmpty(portDist))) {
          jobs.push({
            url:
              a.halfPortraitSrc ||
              `https://static.darte.gg/zzz/characters/portraits/${a.enkaId}.webp`,
            dest: portCache,
          });
        }
      }

      let downloadedFiles = 0;
      await runPool(jobs, 8, async (job) => {
        try {
          await downloadToFile(job.url, job.dest);
          downloadedFiles += 1;
        } catch (err) {
          console.warn('Failed downloading', job.url, err);
        }
      });

      await fs.mkdir(cacheDir, { recursive: true });
      await fs.writeFile(
        path.join(cacheDir, 'agents.json'),
        JSON.stringify(remoteAgents, null, 2) + '\n',
        'utf8'
      );

      return {
        ok: true,
        addedCount: Math.max(0, remoteAgents.length - previousCount),
        downloadedFiles,
        agents: remoteAgents,
      };
    } catch (err) {
      return {
        ok: false,
        addedCount: 0,
        downloadedFiles: 0,
        agents: [],
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });
}

function startDistServer() {
  return new Promise((resolve, reject) => {
    const cacheAgentsRoot = path.join(getCacheDir(), 'agents');

    const httpServer = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let relPath = decodeURIComponent(reqUrl.pathname);
        if (relPath === '/') relPath = '/index.html';

        // Check runtime agent-cache directory first for updated icons/portraits
        if (relPath.startsWith('/assets/agents/')) {
          const subRel = relPath.slice('/assets/agents/'.length);
          const cachedCandidate = path.normalize(path.join(cacheAgentsRoot, subRel));
          if (
            cachedCandidate.startsWith(cacheAgentsRoot) &&
            (await fileExistsNonEmpty(cachedCandidate))
          ) {
            const data = await fs.readFile(cachedCandidate);
            const ext = path.extname(cachedCandidate).toLowerCase();
            res.writeHead(200, {
              'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
              'Cache-Control': 'no-cache',
            });
            res.end(data);
            return;
          }
        }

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

    httpServer.once('error', reject);
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind local server port'));
        return;
      }
      server = httpServer;
      resolve(addr.port);
    });
  });
}

async function createWindow() {
  const port = await startDistServer();

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0f1010',
    title: 'ZZZ Drafter',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0f1010',
      symbolColor: '#ffffff',
      height: 44,
    },
    icon: path.join(__dirname, '..', 'public', 'assets', 'avatar-default.webp'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(() => {
  registerAgentUpdaterIpc();
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (server) {
    server.close();
    server = null;
  }
});
