import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePngRaw, encodePngRaw } from './pngDecoder.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '..');
const REVIEWS_FILE = path.join(__dirname, 'reviews.json');
const GROUPS_FILE = path.join(__dirname, 'workspace-groups.json');
const REPORT_FILE = path.join(WORKSPACE_ROOT, 'sprite-qa-report.md');

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.agents',
  'sprite-studio',
  'dist',
  '.vite',
]);

const IMAGE_EXTS = new Set(['.png', '.webp', '.jpg', '.jpeg']);

const PROJECTILE_RE = /(?:projectile|bullet|arrow|orb|ice_bolt|bolt|wave|missile|fx)/i;
const WEAPON_RE =
  /(?:_scythe|_staff|_trident|_pistol|_bow|_rapier|_dagger|_greatsword|_pitchfork|_sword|_axe|_hammer|_wand|_spear|_shield|_weapon)/i;

function readFolderMetadata(dirPath) {
  const empty = {
    packName: null,
    packDesc: '',
    isRoster: false,
    rosterByFile: new Map(),
    partsByFile: new Map(),
    animations: null,
  };
  try {
    const files = fs.readdirSync(dirPath);
    const metaFiles = files.filter((f) => f.toLowerCase().endsWith('_metadata.json'));
    if (metaFiles.length === 0) return empty;
    // Prefer roster_metadata.json if present alongside others
    metaFiles.sort((a, b) => a.localeCompare(b));
    const metaPath = path.join(dirPath, metaFiles[0]);
    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    const rosterByFile = new Map();
    if (Array.isArray(raw.characters)) {
      for (const ch of raw.characters) {
        if (!ch?.file) continue;
        rosterByFile.set(String(ch.file).toLowerCase(), {
          index: Number(ch.index) || 0,
          id: ch.id || '',
          race: ch.race || '',
          job: ch.job || '',
        });
      }
    }
    const partsByFile = new Map();
    const partsSource = raw.separate_parts || raw.separate_assets || {};
    if (partsSource && typeof partsSource === 'object') {
      for (const [roleKey, desc] of Object.entries(partsSource)) {
        const token = String(desc || '').trim().split(/\s+/)[0];
        if (!token) continue;
        const fileKey = path.basename(token).toLowerCase();
        const partRole = PROJECTILE_RE.test(roleKey) || PROJECTILE_RE.test(fileKey)
          ? 'projectile'
          : 'weapon';
        partsByFile.set(fileKey, { roleKey, partRole });
      }
    }
    return {
      packName: raw.name || raw.pack || null,
      packDesc: raw.description || '',
      isRoster: Array.isArray(raw.characters) && raw.characters.length > 0,
      rosterByFile,
      partsByFile,
      animations: raw.animations || null,
    };
  } catch {
    return empty;
  }
}

function detectAnimAction(lowerFileName) {
  if (lowerFileName.includes('idle')) return 'idle';
  if (lowerFileName.includes('walk') || lowerFileName.includes('run')) return 'walk';
  if (lowerFileName.includes('attack') || lowerFileName.includes('cast')) return 'attack';
  if (lowerFileName.includes('die') || lowerFileName.includes('death')) return 'die';
  if (lowerFileName.includes('full') || lowerFileName.includes('all')) return 'full';
  return null;
}

function parseFamilyAndTier(packName) {
  const raw = String(packName || 'Root');
  const m = raw.match(/^(.*)_t([23])$/i);
  if (m) {
    return { familyId: m[1], tier: Number(m[2]) };
  }
  return { familyId: raw, tier: 1 };
}

function classifyAsset(relPath, fileName, dims, folderMeta) {
  const lower = fileName.toLowerCase();
  const norm = relPath.replace(/\\/g, '/').toLowerCase();
  if (lower.includes('reference_hd')) return 'reference';
  if (lower.includes('_options')) return 'options';
  if (lower.includes('_grayscale')) return 'grayscale';
  if (
    lower.includes('preview_') ||
    lower.includes('_showcase') ||
    lower.includes('_6x') ||
    lower.includes('_8x') ||
    lower.includes('_4x')
  ) {
    return 'preview';
  }
  if (lower.includes('_spritesheet')) return 'spritesheet';
  if (lower.includes('_strip')) return 'strip';
  if (norm.includes('/frames/')) return 'frame';

  const metaPart = folderMeta?.partsByFile?.get(lower);
  if (metaPart) return metaPart.partRole;

  if (folderMeta?.rosterByFile?.has(lower) || norm.includes('0_concept')) return 'concept';

  if (PROJECTILE_RE.test(lower)) return 'projectile';
  if (WEAPON_RE.test(lower)) return 'weapon';

  // Detect horizontal multi-frame legacy strips (e.g. mage_idle.png 112x22)
  const action = detectAnimAction(lower);
  if (action && dims && dims.height > 0 && dims.height <= 48 && dims.width >= dims.height * 2) {
    return 'strip';
  }
  return 'master';
}

function readImageDimensions(filePath, ext) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(24);
    const bytesRead = fs.readSync(fd, buf, 0, 24, 0);
    fs.closeSync(fd);
    if (ext === '.png' && bytesRead >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
  } catch {}
  return { width: 0, height: 0 };
}

function scanAssets(dir, includeScratch = false, acc = [], isRoot = true, metaCache = new Map()) {
  if (!fs.existsSync(dir)) return acc;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (!metaCache.has(dir)) {
    metaCache.set(dir, readFolderMetadata(dir));
  }
  const folderMeta = metaCache.get(dir);

  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    if (!includeScratch && entry.name === 'scratch') continue;

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanAssets(fullPath, includeScratch, acc, false, metaCache);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!IMAGE_EXTS.has(ext)) continue;

      const relPath = path.relative(WORKSPACE_ROOT, fullPath).replace(/\\/g, '/');
      const parts = relPath.split('/');
      const pack = parts.length > 1 ? parts[0] : 'Root';
      const character = parts.length > 2 ? parts[1] : pack;
      const group = parts.slice(0, -1).join('/') || 'Root';
      const stat = fs.statSync(fullPath);
      const dims = readImageDimensions(fullPath, ext);
      const lowerName = entry.name.toLowerCase();

      // Inherit pack metadata from parent directory when inside /frames/
      const packDir = parts.length > 1 ? path.join(WORKSPACE_ROOT, pack) : dir;
      if (!metaCache.has(packDir)) metaCache.set(packDir, readFolderMetadata(packDir));
      const effectiveMeta = folderMeta.packName || folderMeta.isRoster ? folderMeta : metaCache.get(packDir);

      const category = classifyAsset(relPath, entry.name, dims, effectiveMeta);
      const rosterInfo = effectiveMeta?.rosterByFile?.get(lowerName) || null;
      const partInfo = effectiveMeta?.partsByFile?.get(lowerName) || null;
      const animAction = detectAnimAction(lowerName);
      const { familyId, tier } = parseFamilyAndTier(pack);
      const animMeta = animAction && effectiveMeta?.animations ? effectiveMeta.animations[animAction] : null;

      acc.push({
        id: relPath,
        name: entry.name,
        relPath,
        pack,
        familyId,
        tier,
        character,
        group,
        ext: ext.slice(1),
        category,
        animAction,
        animFps: animMeta?.fps || null,
        animFrames: animMeta?.frames || null,
        animLoop: typeof animMeta?.loop === 'boolean' ? animMeta.loop : null,
        partRole: partInfo?.partRole || (category === 'weapon' || category === 'projectile' ? category : null),
        conceptMeta: rosterInfo,
        packName: effectiveMeta?.packName || null,
        isRosterPack: Boolean(effectiveMeta?.isRoster),
        width: dims.width,
        height: dims.height,
        sizeBytes: stat.size,
        mtimeMs: Math.round(stat.mtimeMs),
        url: `/project-assets/${relPath.split('/').map(encodeURIComponent).join('/')}?t=${Math.round(stat.mtimeMs)}`,
      });
    }
  }

  if (isRoot) {
    const seqGroups = new Map();
    for (const item of acc) {
      if (item.category !== 'frame') continue;
      if (!seqGroups.has(item.group)) seqGroups.set(item.group, []);
      seqGroups.get(item.group).push(item);
    }
    for (const [groupPath, items] of seqGroups.entries()) {
      if (items.length < 2) continue;
      const sorted = [...items].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      );
      const first = sorted[0];
      const parts = groupPath.split('/');
      const animName = parts.length >= 2 && parts[parts.length - 1].toLowerCase() === 'frames'
        ? parts[parts.length - 2]
        : parts[parts.length - 1];
      const maxMtime = Math.max(...sorted.map((s) => s.mtimeMs || 0));
      const totalSize = sorted.reduce((sum, s) => sum + (s.sizeBytes || 0), 0);
      acc.push({
        id: `seq:${groupPath}`,
        name: `${animName} (Anim)`,
        relPath: groupPath,
        pack: first.pack,
        familyId: first.familyId,
        tier: first.tier,
        character: first.character,
        group: groupPath.replace(/\/frames$/i, ''),
        ext: 'seq',
        category: 'sequence',
        animAction: detectAnimAction(animName.toLowerCase()),
        partRole: null,
        conceptMeta: null,
        packName: first.packName || null,
        isRosterPack: false,
        width: first.width || 32,
        height: first.height || 32,
        sizeBytes: totalSize,
        mtimeMs: maxMtime,
        url: first.url,
        frames: sorted.map((s) => ({
          id: s.id,
          name: s.name,
          relPath: s.relPath,
          url: s.url,
          width: s.width,
          height: s.height,
          mtimeMs: s.mtimeMs,
        })),
      });
    }

    // Aggregate pack-level classification & recency across groups
    const packStats = new Map();
    for (const item of acc) {
      const pKey = `${item.pack} / ${item.character}`;
      if (!packStats.has(pKey)) {
        packStats.set(pKey, {
          hasAnim: false,
          conceptCount: 0,
          isRoster: item.isRosterPack,
          maxMtimeMs: 0,
          packLabel: item.packName || item.character || item.pack,
        });
      }
      const st = packStats.get(pKey);
      if (item.category === 'spritesheet' || item.category === 'strip' || item.category === 'sequence') {
        st.hasAnim = true;
      }
      if (item.category === 'concept') st.conceptCount += 1;
      if (item.isRosterPack) st.isRoster = true;
      if (item.mtimeMs > st.maxMtimeMs) st.maxMtimeMs = item.mtimeMs;
    }

    for (const item of acc) {
      const pKey = `${item.pack} / ${item.character}`;
      const st = packStats.get(pKey);
      const packType =
        st.isRoster || (!st.hasAnim && st.conceptCount >= 3)
          ? 'roster'
          : st.hasAnim && item.pack !== 'scratch'
            ? 'animated'
            : 'reference';
      item.packType = packType;
      item.packLabel = st.packLabel;
      item.packMaxMtimeMs = st.maxMtimeMs;
    }
  }

  return acc;
}

function readReviews() {
  try {
    if (!fs.existsSync(REVIEWS_FILE)) return { notes: [] };
    return JSON.parse(fs.readFileSync(REVIEWS_FILE, 'utf-8'));
  } catch {
    return { notes: [] };
  }
}

function writeReviews(data) {
  fs.writeFileSync(REVIEWS_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function readGroups() {
  try {
    if (!fs.existsSync(GROUPS_FILE)) {
      return {
        groups: [
          { id: 'done-3tier', name: 'Hoàn thiện 3 Tier', color: '#10b981', members: [] },
          { id: 'in-progress', name: 'Đang phát triển', color: '#0d99ff', members: [] },
          { id: 'needs-fix', name: 'Cần tinh chỉnh', color: '#f59e0b', members: [] },
        ],
      };
    }
    const parsed = JSON.parse(fs.readFileSync(GROUPS_FILE, 'utf-8'));
    return { groups: Array.isArray(parsed.groups) ? parsed.groups : [] };
  } catch {
    return { groups: [] };
  }
}

function writeGroups(data) {
  fs.writeFileSync(GROUPS_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function reverseSyncPackStrips(savedTargetPath) {
  const fileName = path.basename(savedTargetPath);
  const m = fileName.match(/^(.+)_(idle|walk|attack|die)_strip\.png$/i);
  if (!m) return [];

  const prefix = m[1];
  const dir = path.dirname(savedTargetPath);
  const stripNames = [
    `${prefix}_idle_strip.png`,
    `${prefix}_walk_strip.png`,
    `${prefix}_attack_strip.png`,
    `${prefix}_die_strip.png`,
  ];

  const decoded = [];
  for (const name of stripNames) {
    const p = path.join(dir, name);
    if (!fs.existsSync(p)) return [];
    const raw = decodePngRaw(p);
    if (!raw || !raw.width || !raw.height) return [];
    decoded.push(raw);
  }

  const cellH = decoded[0].height;
  if (!decoded.every((d) => d.height === cellH)) return [];

  const synced = [];

  // 1. Rebuild <prefix>_full_strip.png (horizontal concatenation of all 4 strips)
  const fullW = decoded.reduce((sum, d) => sum + d.width, 0);
  const fullRgba = new Uint8Array(fullW * cellH * 4);
  let curX = 0;
  for (const d of decoded) {
    for (let y = 0; y < cellH; y++) {
      const srcStart = y * d.width * 4;
      const dstStart = (y * fullW + curX) * 4;
      fullRgba.set(d.rgba.subarray(srcStart, srcStart + d.width * 4), dstStart);
    }
    curX += d.width;
  }
  const fullPath = path.join(dir, `${prefix}_full_strip.png`);
  fs.writeFileSync(fullPath, encodePngRaw(fullW, cellH, fullRgba));
  const fullStat = fs.statSync(fullPath);
  synced.push({
    relPath: path.relative(WORKSPACE_ROOT, fullPath).replace(/\\/g, '/'),
    sizeBytes: fullStat.size,
    mtimeMs: Math.round(fullStat.mtimeMs),
  });

  // 2. Rebuild <prefix>_spritesheet.png (4 rows: idle, walk, attack, die)
  const sheetW = Math.max(...decoded.map((d) => d.width));
  const sheetH = cellH * 4;
  const sheetRgba = new Uint8Array(sheetW * sheetH * 4);
  for (let r = 0; r < 4; r++) {
    const d = decoded[r];
    for (let y = 0; y < cellH; y++) {
      const srcStart = y * d.width * 4;
      const dstStart = ((r * cellH + y) * sheetW) * 4;
      sheetRgba.set(d.rgba.subarray(srcStart, srcStart + d.width * 4), dstStart);
    }
  }
  const sheetPath = path.join(dir, `${prefix}_spritesheet.png`);
  fs.writeFileSync(sheetPath, encodePngRaw(sheetW, sheetH, sheetRgba));
  const sheetStat = fs.statSync(sheetPath);
  synced.push({
    relPath: path.relative(WORKSPACE_ROOT, sheetPath).replace(/\\/g, '/'),
    sizeBytes: sheetStat.size,
    mtimeMs: Math.round(sheetStat.mtimeMs),
  });

  return synced;
}

function workspaceAssetsPlugin() {
  return {
    name: 'workspace-assets-plugin',
    configureServer(server) {
      // In-memory scan cache invalidated automatically on fs.watch or /api/save-png
      const scanCache = new Map();
      const invalidateScanCache = () => scanCache.clear();

      // SSE clients for zero-F5 live workspace sync
      const sseClients = new Set();
      let pendingPaths = new Set();
      let watchTimer = null;

      const broadcastChanges = () => {
        if (pendingPaths.size === 0 || sseClients.size === 0) {
          pendingPaths.clear();
          return;
        }
        const payload = JSON.stringify({
          type: 'assets-changed',
          paths: Array.from(pendingPaths),
          ts: Date.now(),
        });
        pendingPaths.clear();
        for (const res of sseClients) {
          try {
            res.write(`data: ${payload}\n\n`);
          } catch {
            sseClients.delete(res);
          }
        }
      };

      let watcher = null;
      try {
        watcher = fs.watch(WORKSPACE_ROOT, { recursive: true }, (_eventType, filename) => {
          if (!filename) return;
          const norm = filename.replace(/\\/g, '/');
          const firstSeg = norm.split('/')[0];
          if (IGNORED_DIRS.has(firstSeg) || firstSeg === '__pycache__') return;
          const ext = path.extname(norm).toLowerCase();
          if (!IMAGE_EXTS.has(ext)) return;
          invalidateScanCache();
          pendingPaths.add(norm);
          if (watchTimer) clearTimeout(watchTimer);
          watchTimer = setTimeout(broadcastChanges, 280);
        });
      } catch {}

      server.httpServer?.once('close', () => {
        if (watchTimer) clearTimeout(watchTimer);
        watcher?.close();
      });

      server.middlewares.use('/api/events', (req, res) => {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();
        res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
        sseClients.add(res);
        const keepAlive = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            clearInterval(keepAlive);
            sseClients.delete(res);
          }
        }, 25000);
        req.on('close', () => {
          clearInterval(keepAlive);
          sseClients.delete(res);
        });
      });

      server.middlewares.use('/api/assets', (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        const includeScratch = url.searchParams.get('scratch') === '1';
        const force = url.searchParams.get('force') === '1';
        const cacheKey = includeScratch ? '1' : '0';
        let cached = !force ? scanCache.get(cacheKey) : null;
        if (!cached) {
          const assets = scanAssets(WORKSPACE_ROOT, includeScratch);
          cached = {
            workspaceRoot: WORKSPACE_ROOT.replace(/\\/g, '/'),
            scannedAt: Date.now(),
            total: assets.length,
            assets,
          };
          scanCache.set(cacheKey, cached);
        }
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(cached));
      });

      server.middlewares.use('/api/reviews', (req, res) => {
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(readReviews()));
          return;
        }
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body || '{}');
              writeReviews({ notes: Array.isArray(parsed.notes) ? parsed.notes : [] });
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: err.message }));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end();
      });

      server.middlewares.use('/api/groups', (req, res) => {
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(readGroups()));
          return;
        }
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body || '{}');
              const groups = Array.isArray(parsed.groups) ? parsed.groups : [];
              writeGroups({ groups });
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: err.message }));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end();
      });

      server.middlewares.use('/api/export-report', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          try {
            const parsed = JSON.parse(body || '{}');
            const markdown = typeof parsed.markdown === 'string' ? parsed.markdown : '';
            fs.writeFileSync(REPORT_FILE, markdown, 'utf-8');
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: true,
                path: REPORT_FILE.replace(/\\/g, '/'),
              })
            );
          } catch (err) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: err.message }));
          }
        });
      });

      server.middlewares.use('/api/save-png', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const url = new URL(req.url, 'http://localhost');
        const relPath = (url.searchParams.get('path') || '').replace(/^\/+/, '');
        const target = path.resolve(WORKSPACE_ROOT, relPath);
        if (
          !relPath.toLowerCase().endsWith('.png') ||
          !target.startsWith(WORKSPACE_ROOT) ||
          !fs.existsSync(target)
        ) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Invalid PNG target path' }));
          return;
        }
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          try {
            const buf = Buffer.concat(chunks);
            if (buf.length < 8) throw new Error('Empty payload');
            const width = buf.readUInt32LE(0);
            const height = buf.readUInt32LE(4);
            const rgba = buf.subarray(8);
            if (rgba.length !== width * height * 4) {
              throw new Error('RGBA size mismatch');
            }
            const pngBuf = encodePngRaw(width, height, rgba);
            fs.writeFileSync(target, pngBuf);
            const stat = fs.statSync(target);
            const syncedFiles = reverseSyncPackStrips(target);
            invalidateScanCache();
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: true,
                sizeBytes: stat.size,
                mtimeMs: Math.round(stat.mtimeMs),
                syncedFiles,
              })
            );
          } catch (err) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: err.message }));
          }
        });
      });

      server.middlewares.use('/api/raw-png', (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        const relPath = (url.searchParams.get('path') || '').replace(/^\/+/, '');
        const target = path.resolve(WORKSPACE_ROOT, relPath);
        if (!target.startsWith(WORKSPACE_ROOT) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        try {
          const decoded = decodePngRaw(target);
          if (!decoded) {
            res.statusCode = 204;
            res.end();
            return;
          }
          // Send compact binary: 4-byte width LE, 4-byte height LE, then raw RGBA bytes
          const header = Buffer.alloc(8);
          header.writeUInt32LE(decoded.width, 0);
          header.writeUInt32LE(decoded.height, 4);
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-store');
          res.end(Buffer.concat([header, decoded.rgba]));
        } catch {
          res.statusCode = 204;
          res.end();
        }
      });

      server.middlewares.use('/project-assets/', (req, res, next) => {
        const reqPath = decodeURIComponent((req.url || '').split('?')[0]);
        const target = path.resolve(WORKSPACE_ROOT, reqPath.replace(/^\/+/, ''));
        if (!target.startsWith(WORKSPACE_ROOT) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        const ext = path.extname(target).toLowerCase();
        const mime =
          ext === '.png'
            ? 'image/png'
            : ext === '.webp'
              ? 'image/webp'
              : 'image/jpeg';
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        fs.createReadStream(target).pipe(res);
      });
    },
  };
}

export { WORKSPACE_ROOT, scanAssets };

export default defineConfig({
  plugins: [react(), tailwindcss(), workspaceAssetsPlugin()],
  server: {
    port: 5173,
    open: false,
  },
});
