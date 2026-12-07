import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'src', 'data');

const BASE_URL = 'https://shiyu.darte.gg';

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return await res.text();
}

async function downloadFile(url, destPath) {
  try {
    const stat = await fs.stat(destPath);
    if (stat.size > 0) {
      return 'skipped';
    }
  } catch {
    // file doesn't exist
  }
  const buf = await fetchBuffer(url);
  if (buf.length === 0) {
    throw new Error(`Empty response from ${url}`);
  }
  await ensureDir(path.dirname(destPath));
  await fs.writeFile(destPath, buf);
  return 'downloaded';
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const results = [];
  async function next() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current], current);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
  return results;
}

function resolveBundleUrls(html) {
  const jsMatch = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
  const cssMatch = html.match(/href="(\/assets\/index-[^"]+\.css)"/);
  return {
    jsPath: jsMatch ? jsMatch[1] : '/assets/index-YsI0DMnA.js',
    cssPath: cssMatch ? cssMatch[1] : '/assets/index-iP4UcCua.css',
  };
}

function findAssetInBundle(bundleText, prefix, ext) {
  const re = new RegExp(`["'](\\/assets\\/${prefix}-[A-Za-z0-9_-]+\\.${ext})["']`);
  const match = bundleText.match(re);
  if (match) return match[1];
  const bareRe = new RegExp(`(${prefix}-[A-Za-z0-9_-]+\\.${ext})`);
  const bareMatch = bundleText.match(bareRe);
  return bareMatch ? `/assets/${bareMatch[1]}` : null;
}

function extractBase64Icons(bundleText) {
  // Collect all variable assignments of data:image/webp;base64,...
  const varToDataUri = new Map();
  const varRegex = /([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*["'](data:image\/webp;base64,[A-Za-z0-9+/=]+)["']/g;
  let m;
  while ((m = varRegex.exec(bundleText)) !== null) {
    varToDataUri.set(m[1], m[2]);
  }

  // Known variable names from shiyu.darte.gg bundle (index-YsI0DMnA.js)
  const knownAttrVars = {
    200: 'ioe',
    201: 'noe',
    202: 'roe',
    203: 'eoe',
    204: 'soe',
    205: 'toe',
    300: 'ooe',
  };
  const knownSpecVars = {
    1: 'Moe',
    2: 'Boe',
    3: '$oe',
    4: 'Foe',
    5: 'Doe',
    6: 'Loe',
    7: 'Noe',
  };

  const attrIcons = {};
  const specIcons = {};

  // Try direct variable match first
  for (const [id, varName] of Object.entries(knownAttrVars)) {
    if (varToDataUri.has(varName)) {
      attrIcons[id] = varToDataUri.get(varName);
    }
  }
  for (const [id, varName] of Object.entries(knownSpecVars)) {
    if (varToDataUri.has(varName)) {
      specIcons[id] = varToDataUri.get(varName);
    }
  }

  // Fallback: locate mapping object literal {200:...,201:...,202:...,203:...,204:...,205:...,300:...}
  if (Object.keys(attrIcons).length < 7) {
    const attrMapMatch = bundleText.match(
      /\{\s*(?:\[[^\]]+\]|200)\s*:\s*([A-Za-z_$][A-Za-z0-9_$]*|"data:image\/webp;base64,[^"]+")[^}]*201\s*:[^}]*202\s*:[^}]*203\s*:[^}]*205\s*:[^}]*\}/
    );
    if (attrMapMatch) {
      const block = attrMapMatch[0];
      for (const id of ['200', '201', '202', '203', '204', '205', '300']) {
        const entry = block.match(new RegExp(`${id}\\s*:\\s*([A-Za-z_$][A-Za-z0-9_$]*|"data:image\\/webp;base64,[^"]+")`));
        if (entry) {
          const val = entry[1].startsWith('"') ? entry[1].slice(1, -1) : varToDataUri.get(entry[1]);
          if (val) attrIcons[id] = val;
        }
      }
    }
  }

  if (Object.keys(specIcons).length < 7) {
    const specMapMatch = bundleText.match(
      /\{\s*(?:\[[^\]]+\]|1)\s*:\s*([A-Za-z_$][A-Za-z0-9_$]*|"data:image\/webp;base64,[^"]+")[^}]*2\s*:[^}]*3\s*:[^}]*4\s*:[^}]*5\s*:[^}]*6\s*:[^}]*\}/
    );
    if (specMapMatch) {
      const block = specMapMatch[0];
      for (const id of ['1', '2', '3', '4', '5', '6', '7']) {
        const entry = block.match(new RegExp(`(?:^|[,{])\\s*${id}\\s*:\\s*([A-Za-z_$][A-Za-z0-9_$]*|"data:image\\/webp;base64,[^"]+")`));
        if (entry) {
          const val = entry[1].startsWith('"') ? entry[1].slice(1, -1) : varToDataUri.get(entry[1]);
          if (val) specIcons[id] = val;
        }
      }
    }
  }

  return { attrIcons, specIcons };
}

function decodeAndVerifyWebp(dataUri, label) {
  const prefix = 'data:image/webp;base64,';
  if (!dataUri || !dataUri.startsWith(prefix)) {
    throw new Error(`Invalid WebP data URI for ${label}`);
  }
  const buf = Buffer.from(dataUri.slice(prefix.length), 'base64');
  const riff = buf.subarray(0, 4).toString('ascii');
  const webp = buf.subarray(8, 12).toString('ascii');
  if (riff !== 'RIFF' || webp !== 'WEBP') {
    throw new Error(`Invalid WEBP magic bytes for ${label}: ${riff}/${webp}`);
  }
  return buf;
}

async function main() {
  console.log('1. Fetching agents from https://shiyu.darte.gg/api/shiyu/agents ...');
  const agentsRaw = await fetchText(`${BASE_URL}/api/shiyu/agents`);
  const rawList = JSON.parse(agentsRaw);
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('Unexpected agents API payload');
  }
  const agents = rawList.filter(
    (a) => a._id !== '68f4d206e22e9d73d13ceb18' && a.enkaId !== '1381_1'
  );
  await ensureDir(DATA_DIR);
  await fs.writeFile(path.join(DATA_DIR, 'agents.json'), JSON.stringify(agents, null, 2) + '\n', 'utf8');
  console.log(`   Saved ${agents.length} agents to src/data/agents.json`);

  console.log('2. Downloading agent avatars and half-portraits ...');
  const avatarJobs = agents.map((a) => ({
    url: a.avatarSrc || `https://static.darte.gg/zzz/characters/icons/${a.enkaId}.webp`,
    dest: path.join(PUBLIC_DIR, 'assets', 'agents', 'icons', `${a.enkaId}.webp`),
  }));
  const portraitJobs = agents.map((a) => ({
    url: a.halfPortraitSrc || `https://static.darte.gg/zzz/characters/portraits/${a.enkaId}.webp`,
    dest: path.join(PUBLIC_DIR, 'assets', 'agents', 'portraits', `${a.enkaId}.webp`),
  }));

  const avatarRes = await runPool(avatarJobs, 8, (j) => downloadFile(j.url, j.dest));
  const portraitRes = await runPool(portraitJobs, 8, (j) => downloadFile(j.url, j.dest));
  console.log(
    `   Avatars: ${avatarRes.filter((x) => x === 'downloaded').length} downloaded, ${avatarRes.filter((x) => x === 'skipped').length} cached`
  );
  console.log(
    `   Portraits: ${portraitRes.filter((x) => x === 'downloaded').length} downloaded, ${portraitRes.filter((x) => x === 'skipped').length} cached`
  );

  console.log('3. Resolving bundle paths from https://shiyu.darte.gg/ ...');
  const html = await fetchText(`${BASE_URL}/`);
  const { jsPath, cssPath } = resolveBundleUrls(html);
  console.log(`   JS bundle: ${jsPath}`);
  console.log(`   CSS bundle: ${cssPath}`);

  const [bundleText, cssText] = await Promise.all([
    fetchText(`${BASE_URL}${jsPath}`),
    fetchText(`${BASE_URL}${cssPath}`),
  ]);

  console.log('4. Downloading fonts ...');
  const fonts = [
    { file: 'SDK_Web.ttf', paths: ['/fonts/SDK_Web.ttf'] },
    { file: 'inpin_hongmengti_hoyo.ttf', paths: ['/fonts/inpin_hongmengti_hoyo.ttf'] },
    { file: 'K2D-Regular.ttf', paths: ['/fonts/K2D-Regular.ttf'] },
    { file: 'steelfish-rg.ttf', paths: ['/fonts/steelfish-rg.ttf'] },
    { file: 'steelfish-bd.ttf', paths: ['/fonts/steelfish-bd.ttf'] },
    { file: 'steelfish-eb.ttf', paths: ['/fonts/steelfish-eb.ttf'] },
  ];

  // Also check CSS for any hashed font fallback paths
  for (const font of fonts) {
    const base = font.file.replace('.ttf', '');
    const cssMatch = cssText.match(new RegExp(`(\\/assets\\/${base}[^"')]+\\.ttf|\\/fonts\\/${font.file})`));
    if (cssMatch && !font.paths.includes(cssMatch[1])) {
      font.paths.unshift(cssMatch[1]);
    }
    let ok = false;
    for (const p of font.paths) {
      try {
        await downloadFile(`${BASE_URL}${p}`, path.join(PUBLIC_DIR, 'fonts', font.file));
        ok = true;
        break;
      } catch {
        // try next path
      }
    }
    if (!ok) throw new Error(`Failed to download font: ${font.file}`);
  }
  console.log(`   Saved ${fonts.length} fonts to public/fonts/`);

  console.log('5. Downloading UI assets ...');
  const uiAssets = [
    { out: 'draft-background.webp', fallback: '/assets/draft-background-DWKKUi4l.webp', prefix: 'draft-background', ext: 'webp' },
    { out: 's-rank.webp', fallback: '/assets/s-DXwve-5x.webp', prefix: 's', ext: 'webp' },
    { out: 'a-rank.webp', fallback: '/assets/a-D71gmbsu.webp', prefix: 'a', ext: 'webp' },
    { out: 'avatar-default.webp', fallback: '/assets/avatar-jM542aPe.webp', prefix: 'avatar', ext: 'webp' },
    { out: 'match_found.ogg', fallback: '/assets/match_found-DJ8RGKEd.ogg', prefix: 'match_found', ext: 'ogg' },
  ];
  for (const asset of uiAssets) {
    const discovered = findAssetInBundle(bundleText, asset.prefix, asset.ext) || asset.fallback;
    try {
      await downloadFile(`${BASE_URL}${discovered}`, path.join(PUBLIC_DIR, 'assets', asset.out));
    } catch {
      await downloadFile(`${BASE_URL}${asset.fallback}`, path.join(PUBLIC_DIR, 'assets', asset.out));
    }
  }
  console.log(`   Saved ${uiAssets.length} UI assets to public/assets/`);

  console.log('6. Extracting 14 embedded WebP attribute & specialty icons ...');
  const { attrIcons, specIcons } = extractBase64Icons(bundleText);
  const iconsDir = path.join(PUBLIC_DIR, 'assets', 'icons');
  await ensureDir(iconsDir);

  const attrIds = ['200', '201', '202', '203', '204', '205', '300'];
  for (const id of attrIds) {
    const buf = decodeAndVerifyWebp(attrIcons[id], `attr-${id}`);
    await fs.writeFile(path.join(iconsDir, `attr-${id}.webp`), buf);
  }
  const specIds = ['1', '2', '3', '4', '5', '6', '7'];
  for (const id of specIds) {
    const buf = decodeAndVerifyWebp(specIcons[id], `spec-${id}`);
    await fs.writeFile(path.join(iconsDir, `spec-${id}.webp`), buf);
  }
  console.log(`   Verified and saved 7 attribute + 7 specialty icons to public/assets/icons/`);
  console.log('All assets fetched successfully!');
}

main().catch((err) => {
  console.error('Asset fetch failed:', err);
  process.exit(1);
});
