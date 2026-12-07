import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchRawPngImageData,
  getGridSpec,
  isLargeReferenceAsset,
  loadImageElement,
  rgbToHex,
} from '../utils/pixelAudit';

const BG_CLASSES = {
  'checker-dark': 'checker-dark',
  'checker-light': 'checker-light',
  'solid-dark': 'bg-[#111113]',
  'solid-slate': 'bg-[#3a3a40]',
  'solid-light': 'bg-[#f4f4f5]',
};

function bresenhamLine(x0, y0, x1, y1) {
  const pts = [];
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let cx = x0;
  let cy = y0;
  while (true) {
    pts.push([cx, cy]);
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
  return pts;
}

function hexToRgba(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
    255,
  ];
}

export default memo(function SpriteNode({
  asset,
  pos,
  scaleFactor,
  audit,
  editedImageData,
  selectedPixels,
  brushColor,
  isSelected,
  zoomTier,
  registerNodeEl,
  bgMode,
  showPixelGrid,
  showCellGuides,
  showOnionSkin,
  grayscaleMode,
  showAuditOverlay,
  highlightedColorHex,
  notes,
  activeTool,
  onPointerDownNode,
  onHoverPixel,
  onLeavePixel,
  onAddPinAtPixel,
  onPickColor,
  onPaintPixels,
  onSelectPixels,
  onApplyMovedImage,
}) {
  const baseCanvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const [dims, setDims] = useState({ w: audit?.width || asset.width || 32, h: audit?.height || asset.height || 32 });
  const [hoverCoord, setHoverCoord] = useState(null);
  const [rawLoadedSeq, setRawLoadedSeq] = useState(0);
  const imageDataRef = useRef(null);
  const strokeRef = useRef(null);
  const lastReportedHoverRef = useRef('');

  // Ensure active stroke cannot remain stuck across tool/asset switches
  useEffect(() => {
    strokeRef.current = null;
  }, [activeTool, asset.id]);

  const displayW = dims.w * scaleFactor;
  const displayH = dims.h * scaleFactor;
  const isDirty = Boolean(editedImageData);
  const isLargeSheet = isLargeReferenceAsset(asset, dims.w, dims.h);

  const setRootRef = useCallback(
    (el) => {
      registerNodeEl?.(asset.id, el);
    },
    [registerNodeEl, asset.id]
  );

  const gridSpec = useMemo(
    () => getGridSpec(dims.w, dims.h, asset?.category),
    [dims.w, dims.h, asset?.category]
  );
  const canPixelGrid = showPixelGrid && dims.w <= 256 && dims.h <= 256 && scaleFactor * zoomTier >= 10;
  const canCellGuides =
    showCellGuides &&
    (zoomTier >= 0.45 || isSelected) &&
    dims.w <= 1024 &&
    dims.h <= 512 &&
    (gridSpec.isCell || gridSpec.isStrip || gridSpec.isSheet);
  const canOnionSkin = Boolean(
    showOnionSkin &&
      gridSpec.isStrip &&
      dims.w > gridSpec.cellSize &&
      dims.w <= 1024 &&
      dims.h <= 256
  );
  const hasAuditDots =
    showAuditOverlay &&
    audit?.overlayMap &&
    ((audit.overlayMap.stray?.length || 0) > 0 ||
      (audit.overlayMap.clipping?.length || 0) > 0);
  const needsOverlay =
    canPixelGrid ||
    canCellGuides ||
    canOnionSkin ||
    hasAuditDots ||
    Boolean(highlightedColorHex) ||
    Boolean(selectedPixels && selectedPixels.length > 0);

  // Coarse quantized overlay scale capped to keep GPU canvas textures tiny & prevent zoom redraw storms
  const rawOverlayScale = zoomTier >= 2.5 ? Math.min(10, Math.max(6, scaleFactor * 2)) : Math.min(6, Math.max(2, scaleFactor));
  const maxDim = Math.max(1, dims.w, dims.h);
  const overlayScale = Math.max(1, Math.min(rawOverlayScale, Math.floor(768 / maxDim) || 1));

  const selectedPixelSet = useMemo(() => {
    if (!selectedPixels || selectedPixels.length === 0) return null;
    return new Set(selectedPixels.map(([px, py]) => `${px},${py}`));
  }, [selectedPixels]);

  const isHoveringPixelSelection =
    activeTool === 'pixelSelect' &&
    hoverCoord != null &&
    selectedPixelSet != null &&
    selectedPixelSet.has(`${hoverCoord.x},${hoverCoord.y}`);

  // Draw crisp base pixel image onto canvas (prefers live editedImageData when dirty)
  useEffect(() => {
    let cancelled = false;
    if (editedImageData) {
      setDims({ w: editedImageData.width, h: editedImageData.height });
      imageDataRef.current = editedImageData;
      const canvas = baseCanvasRef.current;
      if (canvas) {
        canvas.width = editedImageData.width;
        canvas.height = editedImageData.height;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.putImageData(editedImageData, 0, 0);
      }
      return;
    }

    if (asset.category === 'sequence' && Array.isArray(asset.frames) && asset.frames.length > 0) {
      let timer = null;
      Promise.all(
        asset.frames.map((f) => loadImageElement(f.url, f.relPath))
      )
        .then((loaded) => {
          if (cancelled || loaded.length === 0) return;
          const w = loaded[0].width || 32;
          const h = loaded[0].height || 32;
          setDims({ w, h });
          imageDataRef.current = loaded[0].imageData;

          const drawFrame = (idx) => {
            const canvas = baseCanvasRef.current;
            if (!canvas) return;
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingEnabled = false;
            ctx.clearRect(0, 0, w, h);
            const item = loaded[idx % loaded.length];
            if (item.imageData && item.imageData.width === w && item.imageData.height === h) {
              ctx.putImageData(item.imageData, 0, 0);
            } else {
              ctx.drawImage(item.img, 0, 0);
            }
          };

          let frameCursor = 0;
          drawFrame(0);
          const lowerName = asset.name.toLowerCase();
          const fps = lowerName.includes('idle') ? 7 : lowerName.includes('death') ? 8 : 10;
          timer = window.setInterval(() => {
            frameCursor = (frameCursor + 1) % loaded.length;
            drawFrame(frameCursor);
          }, Math.round(1000 / fps));
        })
        .catch(() => {});
      return () => {
        cancelled = true;
        if (timer) window.clearInterval(timer);
      };
    }

    // Large preview/options/reference sheets skip eager RGBA readback on mount (loaded lazily on hover/eyedropper)
    if (isLargeReferenceAsset(asset, asset.width, asset.height)) {
      imageDataRef.current = null;
      return undefined;
    }

    // Small static PNGs reuse the cached /api/raw-png RGBA buffer from startup audit (0 duplicate HTTP/decode)
    if (asset.ext === 'png' && asset.relPath) {
      const buster = asset.mtimeMs ?? (asset.url?.includes('?t=') ? asset.url.split('?t=')[1] : '');
      fetchRawPngImageData(asset.relPath, buster)
        .then((raw) => {
          if (cancelled || !raw) return;
          setDims((prev) => (prev.w === raw.width && prev.h === raw.height ? prev : { w: raw.width, h: raw.height }));
          imageDataRef.current = raw;
          setRawLoadedSeq((s) => s + 1);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    loadImageElement(asset.url, asset.relPath)
      .then(({ img, width, height, imageData }) => {
        if (cancelled) return;
        setDims((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
        imageDataRef.current = imageData;
        setRawLoadedSeq((s) => s + 1);
        const canvas = baseCanvasRef.current;
        if (!canvas) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        if (imageData && imageData.width === width && imageData.height === height) {
          ctx.putImageData(imageData, 0, 0);
        } else {
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [asset.url, asset.relPath, asset.ext, asset.mtimeMs, asset.width, asset.height, editedImageData]);

  // Draw crisp overlays only when needed (eliminates 100+ redundant GPU canvases)
  useEffect(() => {
    if (!needsOverlay) return;
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;

    const effectiveScale = overlayScale;
    const cw = dims.w * effectiveScale;
    const ch = dims.h * effectiveScale;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    // 0. Onion Skinning (adjacent frame silhouettes on horizontal strips)
    if (canOnionSkin && imageDataRef.current) {
      const imgData = imageDataRef.current;
      const cs = gridSpec.cellSize;
      const cols = Math.floor(imgData.width / cs);
      const h = imgData.height;
      if (cols >= 2) {
        const data = imgData.data;
        const w = imgData.width;

        // Previous frame (c - 1) ghost in cool cyan
        ctx.fillStyle = 'rgba(56, 189, 248, 0.30)';
        for (let c = 1; c < cols; c++) {
          const dstX0 = c * cs;
          const srcX0 = (c - 1) * cs;
          for (let ly = 0; ly < h; ly++) {
            const rowOffset = ly * w;
            for (let lx = 0; lx < cs; lx++) {
              if (data[(rowOffset + dstX0 + lx) * 4 + 3] > 0) continue;
              if (data[(rowOffset + srcX0 + lx) * 4 + 3] > 0) {
                ctx.fillRect((dstX0 + lx) * effectiveScale, ly * effectiveScale, effectiveScale, effectiveScale);
              }
            }
          }
        }

        // Next frame (c + 1) ghost in warm amber
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        for (let c = 0; c < cols - 1; c++) {
          const dstX0 = c * cs;
          const srcX0 = (c + 1) * cs;
          for (let ly = 0; ly < h; ly++) {
            const rowOffset = ly * w;
            for (let lx = 0; lx < cs; lx++) {
              if (data[(rowOffset + dstX0 + lx) * 4 + 3] > 0) continue;
              if (data[(rowOffset + srcX0 + lx) * 4 + 3] > 0) {
                ctx.fillRect((dstX0 + lx) * effectiveScale, ly * effectiveScale, effectiveScale, effectiveScale);
              }
            }
          }
        }
      }
    }

    // 1. Pixel Grid
    if (canPixelGrid && effectiveScale >= 4) {
      const isLightSurface = bgMode === 'checker-light' || bgMode === 'solid-light';
      ctx.strokeStyle = isLightSurface ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < dims.w; x++) {
        const px = Math.floor(x * effectiveScale) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, ch);
      }
      for (let y = 1; y < dims.h; y++) {
        const py = Math.floor(y * effectiveScale) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(cw, py);
      }
      ctx.stroke();
    }

    // 2. Cell grid (32x32 / 48x48) & Ground Y baseline
    if (canCellGuides) {
      const cs = gridSpec.cellSize;
      const gyOffset = gridSpec.groundY + 1;
      const cols = dims.w / cs;
      const rows = dims.h / cs;

      ctx.strokeStyle = 'rgba(13, 153, 255, 0.45)';
      ctx.lineWidth = 1;
      for (let c = 1; c < cols; c++) {
        const px = Math.floor(c * cs * effectiveScale) + 0.5;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, ch);
        ctx.stroke();
      }
      for (let r = 1; r < rows; r++) {
        const py = Math.floor(r * cs * effectiveScale) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(cw, py);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.8)';
      ctx.setLineDash([4, 3]);
      for (let r = 0; r < rows; r++) {
        const gy = Math.floor((r * cs + gyOffset) * effectiveScale) - 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(cw, gy);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 3. Audit Defect Overlays
    if (showAuditOverlay && audit?.overlayMap) {
      const drawDots = (coords, fill, stroke) => {
        if (!coords || coords.length === 0) return;
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = Math.max(1, effectiveScale * 0.12);
        for (const [x, y] of coords) {
          ctx.fillRect(x * effectiveScale, y * effectiveScale, effectiveScale, effectiveScale);
          ctx.strokeRect(
            x * effectiveScale + 0.5,
            y * effectiveScale + 0.5,
            effectiveScale - 1,
            effectiveScale - 1
          );
        }
      };

      drawDots(audit.overlayMap.stray, 'rgba(245, 158, 11, 0.6)', '#fbbf24');
      drawDots(audit.overlayMap.clipping, 'rgba(239, 68, 68, 0.5)', '#ef4444');
    }

    // 4. Selected Palette Color Highlight
    if (highlightedColorHex && imageDataRef.current) {
      const imgData = imageDataRef.current;
      const tr = parseInt(highlightedColorHex.slice(1, 3), 16);
      const tg = parseInt(highlightedColorHex.slice(3, 5), 16);
      const tb = parseInt(highlightedColorHex.slice(5, 7), 16);

      ctx.fillStyle = 'rgba(0, 255, 255, 0.55)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      for (let y = 0; y < imgData.height; y++) {
        for (let x = 0; x < imgData.width; x++) {
          const idx = (y * imgData.width + x) * 4;
          if (
            imgData.data[idx + 3] === 255 &&
            imgData.data[idx] === tr &&
            imgData.data[idx + 1] === tg &&
            imgData.data[idx + 2] === tb
          ) {
            ctx.fillRect(x * effectiveScale, y * effectiveScale, effectiveScale, effectiveScale);
            ctx.strokeRect(
              x * effectiveScale + 0.5,
              y * effectiveScale + 0.5,
              effectiveScale - 1,
              effectiveScale - 1
            );
          }
        }
      }
    }

    // 5. Active Pixel Selection (user selected specific pixels to delete/fill/move)
    if (selectedPixels && selectedPixels.length > 0) {
      ctx.fillStyle = 'rgba(13, 153, 255, 0.35)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = Math.max(1, effectiveScale * 0.14);
      for (const [x, y] of selectedPixels) {
        ctx.fillRect(x * effectiveScale, y * effectiveScale, effectiveScale, effectiveScale);
        ctx.strokeRect(
          x * effectiveScale + 0.5,
          y * effectiveScale + 0.5,
          effectiveScale - 1,
          effectiveScale - 1
        );
      }
    }
  }, [
    needsOverlay,
    canPixelGrid,
    canCellGuides,
    canOnionSkin,
    gridSpec.cellSize,
    dims,
    overlayScale,
    bgMode,
    showAuditOverlay,
    audit,
    highlightedColorHex,
    selectedPixels,
    editedImageData,
    rawLoadedSeq,
  ]);

  const computePixelCoord = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.floor(((e.clientX - rect.left) / rect.width) * dims.w);
    const ny = Math.floor(((e.clientY - rect.top) / rect.height) * dims.h);
    return {
      x: Math.max(0, Math.min(dims.w - 1, nx)),
      y: Math.max(0, Math.min(dims.h - 1, ny)),
    };
  };

  const reportHover = (e, coord) => {
    const { x, y } = coord;
    const key = `${x},${y}`;
    if (lastReportedHoverRef.current === key) return;
    lastReportedHoverRef.current = key;
    setHoverCoord({ x, y });
    let rgba = null;
    if (imageDataRef.current) {
      const idx = (y * dims.w + x) * 4;
      const d = imageDataRef.current.data;
      rgba = [d[idx], d[idx + 1], d[idx + 2], d[idx + 3]];
    }
    onHoverPixel({ asset, x, y, rgba });
  };

  const isPixelTool = ['pencil', 'eraser', 'pixelSelect', 'eyedropper'].includes(activeTool);

  const ensureImageDataLoaded = () => {
    if (imageDataRef.current || asset.category === 'sequence') {
      return Promise.resolve(imageDataRef.current);
    }
    const buster = asset.mtimeMs ?? (asset.url?.includes('?t=') ? asset.url.split('?t=')[1] : '');
    if (asset.ext === 'png' && asset.relPath && !isLargeSheet) {
      return fetchRawPngImageData(asset.relPath, buster)
        .then((raw) => {
          if (raw) imageDataRef.current = raw;
          return raw;
        })
        .catch(() => null);
    }
    return loadImageElement(asset.url, asset.relPath)
      .then(({ imageData }) => {
        if (imageData) imageDataRef.current = imageData;
        return imageData;
      })
      .catch(() => null);
  };

  const pickColorAt = (x, y, silent = false) => {
    const readAndPick = (dataObj) => {
      if (!dataObj) return;
      const idx = (y * dataObj.width + x) * 4;
      const d = dataObj.data;
      if (d[idx + 3] > 0) {
        onPickColor(rgbToHex(d[idx], d[idx + 1], d[idx + 2]), silent);
      }
    };
    if (imageDataRef.current) {
      readAndPick(imageDataRef.current);
      return;
    }
    ensureImageDataLoaded().then(readAndPick);
  };

  const handleSurfacePointerDown = (e) => {
    if (e.button === 1 || activeTool === 'pan') return;

    // Right-click in pencil/eyedropper mode acts as quick Eyedropper
    if (e.button === 2 && (activeTool === 'pencil' || activeTool === 'eyedropper')) {
      e.preventDefault();
      e.stopPropagation();
      const { x, y } = computePixelCoord(e);
      pickColorAt(x, y);
      return;
    }

    if (e.button !== 0 || !isPixelTool) return;
    e.stopPropagation();

    const { x, y } = computePixelCoord(e);

    // Left-click in eyedropper mode OR Alt+Click while using Brush acts as quick Eyedropper
    if (activeTool === 'eyedropper' || (activeTool === 'pencil' && e.altKey)) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      strokeRef.current = { mode: 'eyedropper', lastX: x, lastY: y };
      pickColorAt(x, y);
      return;
    }

    if (asset.ext !== 'png') return;

    e.currentTarget.setPointerCapture?.(e.pointerId);

    if (activeTool === 'pencil' || activeTool === 'eraser') {
      const rgba = activeTool === 'pencil' ? hexToRgba(brushColor) : [0, 0, 0, 0];
      strokeRef.current = { mode: activeTool, lastX: x, lastY: y, rgba };
      onPaintPixels(asset.id, [[x, y]], rgba, true);
    } else if (activeTool === 'pixelSelect') {
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      const canMoveExisting =
        !additive &&
        selectedPixelSet != null &&
        selectedPixels.length > 0 &&
        selectedPixelSet.has(`${x},${y}`) &&
        imageDataRef.current &&
        onApplyMovedImage;

      if (canMoveExisting) {
        const cur = imageDataRef.current;
        const baseSnap = new ImageData(new Uint8ClampedArray(cur.data), cur.width, cur.height);
        const clearedData = new Uint8ClampedArray(cur.data);
        const movingPixels = [];
        for (const [px, py] of selectedPixels) {
          if (px < 0 || px >= cur.width || py < 0 || py >= cur.height) continue;
          const idx = (py * cur.width + px) * 4;
          movingPixels.push({
            x: px,
            y: py,
            rgba: [cur.data[idx], cur.data[idx + 1], cur.data[idx + 2], cur.data[idx + 3]],
          });
          clearedData[idx] = 0;
          clearedData[idx + 1] = 0;
          clearedData[idx + 2] = 0;
          clearedData[idx + 3] = 0;
        }
        strokeRef.current = {
          mode: 'move-pixels',
          startX: x,
          startY: y,
          lastDx: 0,
          lastDy: 0,
          w: cur.width,
          h: cur.height,
          baseSnap,
          clearedData,
          movingPixels,
          pushedUndo: false,
        };
        return;
      }

      strokeRef.current = {
        mode: 'pixelSelect',
        startX: x,
        startY: y,
        additive,
        basePixels: additive && selectedPixels ? selectedPixels : [],
      };
      onSelectPixels(asset.id, [[x, y]], strokeRef.current.additive, strokeRef.current.basePixels);
    }
  };

  const handleSurfacePointerMove = (e) => {
    const coord = computePixelCoord(e);
    reportHover(e, coord);

    const st = strokeRef.current;
    if (!st) return;

    // Abort stuck stroke immediately if primary mouse button is no longer pressed
    if ((e.buttons & 1) === 0) {
      strokeRef.current = null;
      return;
    }

    if (st.mode === 'eyedropper') {
      if (coord.x === st.lastX && coord.y === st.lastY) return;
      st.lastX = coord.x;
      st.lastY = coord.y;
      pickColorAt(coord.x, coord.y, true);
    } else if (st.mode === 'pencil' || st.mode === 'eraser') {
      if (coord.x === st.lastX && coord.y === st.lastY) return;
      const line = bresenhamLine(st.lastX, st.lastY, coord.x, coord.y);
      st.lastX = coord.x;
      st.lastY = coord.y;
      onPaintPixels(asset.id, line, st.rgba, false);
    } else if (st.mode === 'move-pixels') {
      const dx = coord.x - st.startX;
      const dy = coord.y - st.startY;
      if (dx === st.lastDx && dy === st.lastDy) return;
      st.lastDx = dx;
      st.lastDy = dy;

      const nextData = new Uint8ClampedArray(st.clearedData);
      const nextSelection = [];
      for (const p of st.movingPixels) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (nx < 0 || nx >= st.w || ny < 0 || ny >= st.h) continue;
        nextSelection.push([nx, ny]);
        if (p.rgba[3] > 0) {
          const nIdx = (ny * st.w + nx) * 4;
          nextData[nIdx] = p.rgba[0];
          nextData[nIdx + 1] = p.rgba[1];
          nextData[nIdx + 2] = p.rgba[2];
          nextData[nIdx + 3] = p.rgba[3];
        }
      }

      const nextImg = new ImageData(nextData, st.w, st.h);
      const shouldPushUndo = !st.pushedUndo;
      if (shouldPushUndo) st.pushedUndo = true;
      onApplyMovedImage(asset.id, nextImg, shouldPushUndo ? st.baseSnap : null, shouldPushUndo);
      onSelectPixels(asset.id, nextSelection, false, []);
    } else if (st.mode === 'pixelSelect') {
      const minX = Math.min(st.startX, coord.x);
      const maxX = Math.max(st.startX, coord.x);
      const minY = Math.min(st.startY, coord.y);
      const maxY = Math.max(st.startY, coord.y);
      const rect = [];
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          rect.push([px, py]);
        }
      }
      onSelectPixels(asset.id, rect, st.additive, st.basePixels);
    }
  };

  const handleSurfacePointerUp = (e) => {
    strokeRef.current = null;
    if (e?.currentTarget?.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const handleSurfaceClick = (e) => {
    if (activeTool === 'pin') {
      e.stopPropagation();
      const { x, y } = computePixelCoord(e);
      onAddPinAtPixel(asset.id, x, y);
    }
  };

  const issueCount = audit?.issues?.length || 0;
  const hasError = audit?.status === 'error';

  return (
    <div
      ref={setRootRef}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        width: `${displayW}px`,
      }}
      className="absolute top-0 left-0 group"
      onPointerDown={(e) => onPointerDownNode(e, asset.id)}
    >
      {/* Figma Artboard Header Label */}
      <div className="flex items-center justify-between gap-2 mb-1 px-0.5 pointer-events-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`text-[11px] font-medium truncate ${
              isSelected
                ? 'text-sky-600 dark:text-[#60b8ff]'
                : 'text-[var(--text-muted)] group-hover:text-[var(--text-main)]'
            }`}
          >
            {asset.name}
          </span>
          <span className="text-[10px] text-[var(--text-dim)] font-mono shrink-0">
            {dims.w}x{dims.h}{asset.category === 'sequence' ? ` · ${asset.frames?.length || 0}f` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isDirty && (
            <span className="px-1 rounded text-[9px] font-semibold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/50">
              Chưa lưu
            </span>
          )}
          {issueCount > 0 && (
            <span
              className={`px-1 rounded text-[9px] font-semibold ${
                hasError
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40'
              }`}
            >
              {issueCount} lỗi
            </span>
          )}
          {audit && issueCount === 0 && (
            <span className="px-1 rounded text-[9px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              OK
            </span>
          )}
        </div>
      </div>

      {/* Artboard Surface */}
      <div
        style={{ width: `${displayW}px`, height: `${displayH}px` }}
        className={`relative ${BG_CLASSES[bgMode] || 'checker-dark'} ${
          isHoveringPixelSelection ? 'cursor-move' : ''
        } ${
          isSelected
            ? 'ring-2 ring-[#0d99ff] shadow-[0_0_0_1px_rgba(13,153,255,0.4)]'
            : 'ring-1 ring-[var(--border-main)] group-hover:ring-[var(--text-muted)]'
        }`}
        onPointerEnter={() => {
          if (isLargeSheet && !imageDataRef.current) {
            ensureImageDataLoaded();
          }
        }}
        onPointerDown={handleSurfacePointerDown}
        onPointerMove={handleSurfacePointerMove}
        onPointerUp={handleSurfacePointerUp}
        onPointerCancel={handleSurfacePointerUp}
        onLostPointerCapture={() => {
          strokeRef.current = null;
        }}
        onMouseLeave={(e) => {
          if ((e.buttons & 1) === 0) {
            strokeRef.current = null;
          }
          lastReportedHoverRef.current = '';
          setHoverCoord(null);
          onLeavePixel();
        }}
        onClick={handleSurfaceClick}
      >
        {asset.category !== 'sequence' && !editedImageData ? (
          <img
            src={asset.url}
            alt={asset.name}
            draggable={false}
            decoding="async"
            style={{
              width: `${displayW}px`,
              height: `${displayH}px`,
              ...(grayscaleMode ? { filter: 'grayscale(100%)' } : {}),
            }}
            className="pixelated block pointer-events-none"
          />
        ) : (
          <canvas
            ref={baseCanvasRef}
            style={{
              width: `${displayW}px`,
              height: `${displayH}px`,
              ...(grayscaleMode ? { filter: 'grayscale(100%)' } : {}),
            }}
            className="pixelated block pointer-events-none"
          />
        )}

        {/* Overlay Canvas (mounted only when grid/guides/audit/highlight/selection applies) */}
        {needsOverlay && (
          <canvas
            ref={overlayCanvasRef}
            style={{ width: `${displayW}px`, height: `${displayH}px` }}
            className="absolute inset-0 pointer-events-none"
          />
        )}

        {/* Lightweight 1px Hover Reticle (no canvas redraw needed) */}
        {hoverCoord &&
          ['pencil', 'eraser', 'pixelSelect', 'eyedropper', 'pin'].includes(activeTool) && (
            <div
              style={{
                left: `${(hoverCoord.x / dims.w) * 100}%`,
                top: `${(hoverCoord.y / dims.h) * 100}%`,
                width: `${100 / dims.w}%`,
                height: `${100 / dims.h}%`,
                borderColor:
                  activeTool === 'eraser'
                    ? '#fb7185'
                    : activeTool === 'eyedropper'
                      ? '#38bdf8'
                      : '#ffffff',
                boxShadow: 'inset 0 0 0 1px rgba(0, 0, 0, 0.4)',
                backgroundColor: activeTool === 'pencil' ? `${brushColor}30` : 'transparent',
              }}
              className="absolute border pointer-events-none"
            />
          )}

        {/* Review Pins on Sprite */}
        {notes
          .filter((n) => typeof n.x === 'number' && typeof n.y === 'number')
          .map((note, idx) => (
            <div
              key={note.id}
              title={`${note.kind === 'good' ? 'Điểm tốt' : 'Cần sửa'} (${note.x},${note.y}): ${note.text}`}
              style={{
                left: `${((note.x + 0.5) / dims.w) * 100}%`,
                top: `${((note.y + 0.5) / dims.h) * 100}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white shadow border border-white/80 pointer-events-none ${
                note.kind === 'good' ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            >
              {idx + 1}
            </div>
          ))}
      </div>
    </div>
  );
});
