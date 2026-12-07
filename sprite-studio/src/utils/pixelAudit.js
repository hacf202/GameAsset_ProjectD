function createLruMap(maxEntries = 120) {
  const store = new Map();
  return {
    has: (k) => store.has(k),
    get: (k) => {
      if (!store.has(k)) return undefined;
      const val = store.get(k);
      store.delete(k);
      store.set(k, val);
      return val;
    },
    set: (k, v) => {
      if (store.has(k)) store.delete(k);
      store.set(k, v);
      while (store.size > maxEntries) {
        const oldestKey = store.keys().next().value;
        store.delete(oldestKey);
      }
    },
    delete: (k) => store.delete(k),
    clear: () => store.clear(),
    keys: () => store.keys(),
    get size() {
      return store.size;
    },
  };
}

// Bounded LRU in-memory caches (prevents unbounded RAM growth during long sessions)
const imageCache = createLruMap(100);
const rawDataCache = createLruMap(120);
const auditCache = createLruMap(300);

// Lazily instantiated Web Worker for off-main-thread pixel QA analysis
let sharedAuditWorker = null;
let workerJobSeq = 1;
const pendingWorkerJobs = new Map();

function runAuditInWorker(imageData, asset) {
  if (typeof Worker === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve(auditImageData(imageData, asset));
  }
  try {
    if (!sharedAuditWorker) {
      sharedAuditWorker = new Worker(new URL('./auditWorker.js', import.meta.url), {
        type: 'module',
      });
      sharedAuditWorker.onmessage = (evt) => {
        const { jobId, ok, result, error } = evt.data || {};
        const pending = pendingWorkerJobs.get(jobId);
        if (!pending) return;
        pendingWorkerJobs.delete(jobId);
        if (ok) pending.resolve(result);
        else pending.reject(new Error(error || 'Worker audit failed'));
      };
      sharedAuditWorker.onerror = () => {
        for (const pending of pendingWorkerJobs.values()) {
          pending.reject(new Error('Audit worker crashed'));
        }
        pendingWorkerJobs.clear();
        sharedAuditWorker = null;
      };
    }

    return new Promise((resolve) => {
      const jobId = workerJobSeq++;
      const copy = new Uint8ClampedArray(imageData.data);
      const compactAsset = {
        id: asset?.id,
        name: asset?.name,
        relPath: asset?.relPath,
        category: asset?.category,
        animAction: asset?.animAction,
      };
      pendingWorkerJobs.set(jobId, {
        resolve,
        reject: () => resolve(auditImageData(imageData, asset)),
      });
      sharedAuditWorker.postMessage(
        {
          jobId,
          width: imageData.width,
          height: imageData.height,
          buffer: copy.buffer,
          asset: compactAsset,
        },
        [copy.buffer]
      );
    });
  } catch {
    return Promise.resolve(auditImageData(imageData, asset));
  }
}

export function rgbToHex(r, g, b) {
  return (
    '#' +
    ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()
  );
}

export function getLuminance(r, g, b) {
  return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}

export function isLargeReferenceAsset(asset, width = 0, height = 0) {
  const w = width || asset?.width || 0;
  const h = height || asset?.height || 0;
  if (['preview', 'options', 'grayscale', 'reference'].includes(asset?.category)) {
    return true;
  }
  const lowerRel = (asset?.relPath || '').toLowerCase();
  if (
    lowerRel.includes('preview_') ||
    lowerRel.includes('_options') ||
    lowerRel.includes('_grayscale') ||
    lowerRel.includes('_8x') ||
    lowerRel.includes('_6x') ||
    lowerRel.includes('reference_hd')
  ) {
    return true;
  }
  return w > 0 && h > 0 && w * h > 262144;
}

/**
 * Determine sprite cell geometry (supports 32x32 standard heroes and 48x48 heavy characters).
 */
export function getGridSpec(width, height, category = '') {
  const isSingle48 = width === 48 && height === 48;
  const isStrip48 = width > 48 && height === 48 && width % 48 === 0;
  const isSheet48 =
    category === 'spritesheet' &&
    width >= 96 &&
    height >= 96 &&
    width % 48 === 0 &&
    height % 48 === 0 &&
    (width % 32 !== 0 || height % 32 !== 0);

  if (isSingle48 || isStrip48 || isSheet48) {
    return {
      cellSize: 48,
      groundY: 44,
      isCell: isSingle48,
      isStrip: isStrip48,
      isSheet: isSheet48,
    };
  }

  const isSingle32 = width === 32 && height === 32;
  const isStrip32 = width > 32 && height === 32 && width % 32 === 0;
  const isSheet32 =
    category === 'spritesheet' &&
    width >= 64 &&
    height >= 64 &&
    width % 32 === 0 &&
    height % 32 === 0;

  return {
    cellSize: 32,
    groundY: 29,
    isCell: isSingle32,
    isStrip: isStrip32,
    isSheet: isSheet32,
  };
}

/**
 * Fetch exact raw RGBA ImageData directly from /api/raw-png without forcing <img> decode or Canvas2D readback.
 */
export function fetchRawPngImageData(relPath, cacheBuster = '') {
  if (!relPath || !relPath.toLowerCase().endsWith('.png')) {
    return Promise.resolve(null);
  }
  const cacheKey = `${relPath}::${cacheBuster}`;
  if (rawDataCache.has(cacheKey)) {
    return rawDataCache.get(cacheKey);
  }
  const promise = (async () => {
    try {
      const resp = await fetch(`/api/raw-png?path=${encodeURIComponent(relPath)}`);
      if (resp.status !== 200) return null;
      const buf = await resp.arrayBuffer();
      if (buf.byteLength < 8) return null;
      const view = new DataView(buf);
      const w = view.getUint32(0, true);
      const h = view.getUint32(4, true);
      const rgba = new Uint8ClampedArray(buf, 8);
      if (rgba.length !== w * h * 4) return null;
      return new ImageData(rgba, w, h);
    } catch {
      return null;
    }
  })();
  rawDataCache.set(cacheKey, promise);
  return promise;
}

export function loadImageElement(url, relPath = null) {
  const cacheKey = relPath ? `${url}::${relPath}` : url;
  if (imageCache.has(cacheKey)) {
    return imageCache.get(cacheKey);
  }
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      let imageData = null;

      // For native-size PNGs, reuse raw decoded RGBA from /api/raw-png (avoids Canvas2D fingerprinting noise)
      // Skip raw binary transfer for large preview/options/grayscale/reference sheets
      const lowerRel = (relPath || '').toLowerCase();
      const isLargeSheet = isLargeReferenceAsset({ relPath }, img.naturalWidth, img.naturalHeight);
      if (relPath && lowerRel.endsWith('.png') && !isLargeSheet) {
        const buster = url.includes('?t=') ? url.split('?t=')[1] : '';
        imageData = await fetchRawPngImageData(relPath, buster);
      }

      if (!imageData) {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      }

      resolve({
        img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        imageData,
      });
    };
    img.onerror = (err) => {
      imageCache.delete(cacheKey);
      reject(err);
    };
    img.src = url;
  });
  imageCache.set(cacheKey, promise);
  return promise;
}

export function clearAuditCaches() {
  imageCache.clear();
  rawDataCache.clear();
  auditCache.clear();
}

export function invalidateAssetCache(relPath) {
  if (!relPath) return;
  const suffix = `::${relPath}`;
  const prefix = `${relPath}::`;
  for (const key of imageCache.keys()) {
    if (key.endsWith(suffix) || key.includes(encodeURIComponent(relPath))) {
      imageCache.delete(key);
    }
  }
  for (const key of rawDataCache.keys()) {
    if (key.startsWith(prefix)) {
      rawDataCache.delete(key);
    }
  }
  for (const key of auditCache.keys()) {
    if (key.includes(relPath) || key.includes(encodeURIComponent(relPath))) {
      auditCache.delete(key);
    }
  }
}

function findConnectedComponents(alphaGrid, w, h) {
  const visited = Array.from({ length: h }, () => new Uint8Array(w));
  const components = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (alphaGrid[y][x] > 0 && !visited[y][x]) {
        const coords = [];
        const queue = [x, y];
        visited[y][x] = 1;
        let head = 0;
        while (head < queue.length) {
          const cx = queue[head++];
          const cy = queue[head++];
          coords.push([cx, cy]);
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = cx + dx;
              const ny = cy + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h && !visited[ny][nx] && alphaGrid[ny][nx] > 0) {
                visited[ny][nx] = 1;
                queue.push(nx, ny);
              }
            }
          }
        }
        components.push(coords);
      }
    }
  }

  components.sort((a, b) => b.length - a.length);
  return components;
}

export function auditRegion(imageData, startX, startY, regionW, regionH, options = {}) {
  const { checkStray = true } = options;
  const fullW = imageData.width;
  const data = imageData.data;

  const alphaGrid = Array.from({ length: regionH }, () => new Uint8Array(regionW));
  const clippingCoords = [];
  const colorCounts = new Map();

  let minX = regionW;
  let maxX = -1;
  let minY = regionH;
  let maxY = -1;
  let opaqueCount = 0;

  for (let y = 0; y < regionH; y++) {
    for (let x = 0; x < regionW; x++) {
      const idx = ((startY + y) * fullW + (startX + x)) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      alphaGrid[y][x] = a;

      if (a > 0) {
        opaqueCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        if (x === 0 || x === regionW - 1 || y === 0 || y === regionH - 1) {
          clippingCoords.push([startX + x, startY + y]);
        }
      }

      if (a === 255) {
        const hex = rgbToHex(r, g, b);
        colorCounts.set(hex, (colorCounts.get(hex) || 0) + 1);
      }
    }
  }

  if (opaqueCount === 0) {
    return {
      empty: true,
      width: regionW,
      height: regionH,
      opaqueCount: 0,
      strayCoords: [],
      clippingCoords: [],
      palette: [],
      bbox: null,
      passed: true,
    };
  }

  const components = checkStray ? findConnectedComponents(alphaGrid, regionW, regionH) : [];
  const strayCoords = [];
  for (let i = 1; i < components.length; i++) {
    if (components[i].length <= 2) {
      for (const [cx, cy] of components[i]) {
        strayCoords.push([startX + cx, startY + cy]);
      }
    }
  }

  const palette = Array.from(colorCounts.entries())
    .map(([hex, count]) => {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return {
        hex,
        r,
        g,
        b,
        count,
        luminance: getLuminance(r, g, b),
      };
    })
    .sort((a, b) => b.count - a.count);

  const bbox = {
    minX,
    maxX,
    minY,
    maxY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
    centerX: Number(((minX + maxX) / 2).toFixed(1)),
    groundY: maxY,
  };

  const passed =
    strayCoords.length === 0 &&
    clippingCoords.length === 0;

  return {
    empty: false,
    width: regionW,
    height: regionH,
    opaqueCount,
    strayCoords,
    clippingCoords,
    palette,
    bbox,
    passed,
  };
}

function buildLargeSheetFastResult(width, height) {
  return {
    width,
    height,
    isCell32: false,
    isStrip32: false,
    isSheet32: false,
    isMultiCell: false,
    cellCount: 1,
    cells: [],
    whole: { empty: false, width, height, palette: [], passed: true },
    palette: [],
    colorCount: 0,
    goods: ['Ảnh xem trước / đối chiếu kích thước lớn'],
    issues: [],
    status: 'pass',
    overlayMap: { stray: [], clipping: [] },
  };
}

export function auditImageData(imageData, asset) {
  const width = imageData.width;
  const height = imageData.height;

  // Fast-path large preview/reference/options sheets so multi-megapixel scans never stall the UI thread
  if (isLargeReferenceAsset(asset, width, height)) {
    return buildLargeSheetFastResult(width, height);
  }

  const grid = getGridSpec(width, height, asset.category);
  const cellSize = grid.cellSize;
  const isCell = grid.isCell;
  const isStrip = grid.isStrip;
  const isSheet = grid.isSheet;
  const isMultiCell = isStrip || isSheet;

  const cells = [];
  if (isMultiCell) {
    const cols = width / cellSize;
    const rows = height / cellSize;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const res = auditRegion(imageData, c * cellSize, r * cellSize, cellSize, cellSize, {
          checkStray: true,
        });
        if (!res.empty) {
          cells.push({ row: r, col: c, ...res });
        }
      }
    }
  }

  const whole = auditRegion(imageData, 0, 0, width, height, {
    checkStray: width <= 512 && height <= 512,
  });

  const strayCoords = isMultiCell ? cells.flatMap((c) => c.strayCoords) : whole.strayCoords;
  const clippingCoords = isMultiCell ? cells.flatMap((c) => c.clippingCoords) : whole.clippingCoords;

  const palette = whole.palette;
  const colorCount = palette.length;

  const goods = [];
  const issues = [];

  if (asset.category === 'sequence') {
    const count = asset.frames?.length || 0;
    goods.push(`Chuỗi animation ghép trực tiếp từ ${count} frame (${asset.relPath})`);
  } else {
    if (strayCoords.length === 0) {
      goods.push('Silhouette liền mạch, không có pixel rác trôi nổi');
    } else {
      issues.push({
        type: 'stray',
        severity: 'warn',
        title: `Có ${strayCoords.length} pixel rác tách rời (cụm <= 2px)`,
        detail: `Vị trí: ${strayCoords.slice(0, 6).map(([x, y]) => `(${x},${y})`).join(', ')}`,
        coords: strayCoords,
      });
    }

    if (isCell || isMultiCell) {
      if (clippingCoords.length === 0) {
        goods.push(`Không chạm biên ô lưới ${cellSize}x${cellSize} (Clipping = 0)`);
      } else {
        issues.push({
          type: 'clipping',
          severity: 'error',
          title: `Chạm mép biên ${cellSize}x${cellSize} tại ${clippingCoords.length} pixel`,
          detail: 'Dễ bị cắt nét hoặc dính frame kế bên trong Unity.',
          coords: clippingCoords,
        });
      }
    }
  }

  const status = issues.some((i) => i.severity === 'error')
    ? 'error'
    : issues.length > 0
      ? 'warn'
      : 'pass';

  return {
    width,
    height,
    cellSize,
    groundY: grid.groundY,
    isCell32: cellSize === 32 && isCell,
    isStrip32: cellSize === 32 && isStrip,
    isSheet32: cellSize === 32 && isSheet,
    isMultiCell,
    cellCount: isMultiCell ? cells.length : 1,
    cells,
    whole,
    palette,
    colorCount,
    goods,
    issues,
    status,
    overlayMap: {
      stray: strayCoords,
      clipping: clippingCoords,
    },
  };
}

export async function analyzeSpriteAsset(asset) {
  if (auditCache.has(asset.url)) {
    return auditCache.get(asset.url);
  }

  // Fast-path BEFORE downloading/decoding image data for large previews/options/reference sheets
  if (isLargeReferenceAsset(asset)) {
    const fastRes = buildLargeSheetFastResult(asset.width || 1280, asset.height || 720);
    auditCache.set(asset.url, fastRes);
    return fastRes;
  }

  // For normal PNGs, audit directly from raw binary RGBA endpoint inside Web Worker (zero UI jank!)
  if (asset.ext === 'png' && asset.relPath) {
    const buster = asset.mtimeMs ?? (asset.url?.includes('?t=') ? asset.url.split('?t=')[1] : '');
    const rawImgData = await fetchRawPngImageData(asset.relPath, buster);
    if (rawImgData) {
      const result = await runAuditInWorker(rawImgData, asset);
      auditCache.set(asset.url, result);
      return result;
    }
  }

  const { imageData } = await loadImageElement(asset.url, asset.relPath);
  const result = await runAuditInWorker(imageData, asset);
  auditCache.set(asset.url, result);
  return result;
}
