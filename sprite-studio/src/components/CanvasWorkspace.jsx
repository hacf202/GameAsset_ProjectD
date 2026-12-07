import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SpriteNode from './SpriteNode';
import { rgbToHex, getLuminance } from '../utils/pixelAudit';

const EMPTY_NOTES = [];

function PixelHoverHud({ zoom, zoomTextRef, hudApiRef, measureReadout }) {
  const [hoverInfo, setHoverInfo] = useState(null);

  useEffect(() => {
    hudApiRef.current = setHoverInfo;
    return () => {
      hudApiRef.current = null;
    };
  }, [hudApiRef]);

  return (
    <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2 pointer-events-none z-20">
      <div className="bg-[var(--bg-panel)] border border-[var(--border-main)] rounded px-2.5 py-1 text-[11px] text-[var(--text-main)] flex items-center gap-3 shadow-lg">
        <span ref={zoomTextRef} className="font-mono text-[var(--text-muted)]">
          {Math.round(zoom * 100)}%
        </span>

        {hoverInfo ? (
          <>
            <span className="text-sky-600 dark:text-[#60b8ff] font-medium truncate max-w-[140px]">
              {hoverInfo.asset.name}
            </span>
            <span className="font-mono text-[var(--text-main)]">
              ({hoverInfo.x}, {hoverInfo.y})
            </span>
            {hoverInfo.rgba && (
              <span className="flex items-center gap-1.5 font-mono">
                <span
                  className="w-3 h-3 rounded-sm border border-[var(--border-main)] inline-block"
                  style={{
                    backgroundColor: `rgba(${hoverInfo.rgba[0]},${hoverInfo.rgba[1]},${hoverInfo.rgba[2]},${
                      hoverInfo.rgba[3] / 255
                    })`,
                  }}
                />
                {hoverInfo.rgba[3] === 0 ? (
                  <span className="text-[var(--text-dim)]">Alpha 0</span>
                ) : (
                  <>
                    <span>{rgbToHex(hoverInfo.rgba[0], hoverInfo.rgba[1], hoverInfo.rgba[2])}</span>
                    <span className="text-[var(--text-muted)]">
                      {`L${getLuminance(
                        hoverInfo.rgba[0],
                        hoverInfo.rgba[1],
                        hoverInfo.rgba[2]
                      )}`}
                    </span>
                  </>
                )}
              </span>
            )}
          </>
        ) : (
          <span className="text-[var(--text-muted)]">
            Ctrl+Cuộn: Zoom | Alt+Cuộn: Kéo trái/phải | Kéo vùng trống hoặc Shift+Click: Chọn nhiều
          </span>
        )}
      </div>

      {measureReadout && (measureReadout.worldDx > 0 || measureReadout.worldDy > 0) && (
        <div className="bg-[#ff3b8b]/90 text-white rounded px-2 py-1 text-[11px] font-mono shadow">
          Đo: dx {measureReadout.pxDx}px | dy {measureReadout.pxDy}px | d {measureReadout.pxDist}px
        </div>
      )}
    </div>
  );
}

export default function CanvasWorkspace({
  assets,
  sections,
  positions,
  scaleFactors,
  audits,
  notesByAsset,
  selectedIds,
  hiddenIds,
  activeTool,
  zoom,
  setZoom,
  pan,
  setPan,
  bgMode,
  showPixelGrid,
  showCellGuides,
  showOnionSkin,
  grayscaleMode,
  showAuditOverlay,
  highlightedColorHex,
  editedMap,
  pixelSelection,
  brushColor,
  savedPalette,
  onSelectAsset,
  onSelectMany,
  onClearSelection,
  onUpdatePositions,
  onAddPinAtPixel,
  onPickColor,
  onSaveColor,
  onRemoveSavedColor,
  onSaveSpritePalette,
  onPaintPixels,
  onSelectPixels,
  onApplyMovedImage,
  onFillSelectedPixels,
  onEraseSelectedPixels,
  onClearPixelSelection,
  containerRef,
}) {
  const [spacePressed, setSpacePressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const [measureLine, setMeasureLine] = useState(null);
  const [marquee, setMarquee] = useState(null);
  const [viewportSize, setViewportSize] = useState({ w: 1400, h: 900 });

  const dragStateRef = useRef(null);
  const worldLayerRef = useRef(null);
  const nodeElsRef = useRef(new Map());
  const zoomTextRef = useRef(null);
  const hudApiRef = useRef(null);
  const hoverAssetIdRef = useRef(null);
  const lastHoverInfoRef = useRef(null);
  const liveViewRef = useRef({ pan, zoom });
  const commitViewTimerRef = useRef(null);

  const registerNodeEl = useCallback((id, el) => {
    if (el) {
      nodeElsRef.current.set(id, el);
    } else {
      nodeElsRef.current.delete(id);
    }
  }, []);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const zoomTier = useMemo(() => {
    if (zoom < 0.45) return 0.3;
    if (zoom < 1.66) return 1.0;
    if (zoom < 2.5) return 1.8;
    if (zoom < 3.34) return 2.5;
    if (zoom < 5.0) return 3.4;
    if (zoom < 10.0) return 5.0;
    return 10.0;
  }, [zoom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setViewportSize({ w: Math.max(320, r.width), h: Math.max(240, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  useEffect(() => {
    liveViewRef.current = { pan, zoom };
    if (worldLayerRef.current) {
      worldLayerRef.current.style.transform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`;
    }
    if (zoomTextRef.current) {
      zoomTextRef.current.textContent = `${Math.round(zoom * 100)}%`;
    }
  }, [pan, zoom]);

  // Clear temporary canvas overlays when switching tools
  useEffect(() => {
    setMeasureLine(null);
    setMarquee(null);
    if (activeTool !== 'pencil') setAltPressed(false);
  }, [activeTool]);

  const applyLiveTransform = useCallback((nextPan, nextZoom) => {
    liveViewRef.current = { pan: nextPan, zoom: nextZoom };
    if (worldLayerRef.current) {
      worldLayerRef.current.style.transform = `translate3d(${nextPan.x}px, ${nextPan.y}px, 0) scale(${nextZoom})`;
    }
    if (zoomTextRef.current) {
      zoomTextRef.current.textContent = `${Math.round(nextZoom * 100)}%`;
    }
  }, []);

  const handleHoverPixel = useCallback((info) => {
    hoverAssetIdRef.current = info?.asset?.id || null;
    lastHoverInfoRef.current = info || null;
    hudApiRef.current?.(info);
  }, []);

  const handleLeavePixel = useCallback(() => {
    hoverAssetIdRef.current = null;
    lastHoverInfoRef.current = null;
    hudApiRef.current?.(null);
  }, []);

  // Spacebar for temporary Pan, Alt (hold) / Q (tap under cursor) for quick Eyedropper in Brush mode
  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }
      if (activeTool === 'pencil' && e.key === 'Alt') {
        e.preventDefault();
        setAltPressed(true);
        return;
      }
      if (
        activeTool === 'pencil' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'q'
      ) {
        const info = lastHoverInfoRef.current;
        if (info?.rgba && info.rgba[3] > 0) {
          e.preventDefault();
          onPickColor?.(rgbToHex(info.rgba[0], info.rgba[1], info.rgba[2]));
        }
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
      if (e.key === 'Alt') {
        if (activeTool === 'pencil') e.preventDefault();
        setAltPressed(false);
      }
    };
    const onBlur = () => {
      setSpacePressed(false);
      setAltPressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [activeTool, onPickColor]);

  const screenToWorld = useCallback(
    (clientX, clientY) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const { pan: curPan, zoom: curZoom } = liveViewRef.current;
      return {
        x: (clientX - rect.left - curPan.x) / curZoom,
        y: (clientY - rect.top - curPan.y) / curZoom,
      };
    },
    [containerRef]
  );

  // Native non-passive wheel listener so Ctrl+Wheel zooms canvas smoothly via DOM transform,
  // committing React state only once scrolling settles
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scheduleCommit = (nextPan, nextZoom, commitZoom) => {
      if (commitViewTimerRef.current) clearTimeout(commitViewTimerRef.current);
      commitViewTimerRef.current = setTimeout(() => {
        setPan(nextPan);
        if (commitZoom) setZoom(nextZoom);
      }, 90);
    };

    const onNativeWheel = (e) => {
      e.preventDefault();
      const { zoom: curZoom, pan: curPan } = liveViewRef.current;

      // Ctrl/Cmd + Wheel => Zoom toward mouse cursor
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
        const factor = Math.exp(-clampedDelta * 0.0025);
        const nextZoom = Math.max(0.06, Math.min(48, curZoom * factor));
        const ratio = nextZoom / curZoom;

        const nextPan = {
          x: mouseX - (mouseX - curPan.x) * ratio,
          y: mouseY - (mouseY - curPan.y) * ratio,
        };
        applyLiveTransform(nextPan, nextZoom);
        scheduleCommit(nextPan, nextZoom, true);
        return;
      }

      // Alt + Wheel (or Shift + Wheel) => Horizontal pan (left / right)
      if (e.altKey || e.shiftKey) {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const nextPan = {
          x: curPan.x - delta,
          y: curPan.y,
        };
        applyLiveTransform(nextPan, curZoom);
        scheduleCommit(nextPan, curZoom, false);
        return;
      }

      // Plain Wheel => Vertical (and trackpad horizontal) pan
      const nextPan = {
        x: curPan.x - e.deltaX,
        y: curPan.y - e.deltaY,
      };
      applyLiveTransform(nextPan, curZoom);
      scheduleCommit(nextPan, curZoom, false);
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
      if (commitViewTimerRef.current) clearTimeout(commitViewTimerRef.current);
    };
  }, [containerRef, applyLiveTransform, setZoom, setPan]);

  const handlePointerDownCanvas = (e) => {
    const isPanGesture =
      e.button === 1 || e.button === 2 || activeTool === 'pan' || spacePressed;

    if (isPanGesture) {
      e.preventDefault();
      dragStateRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPan: { ...liveViewRef.current.pan },
      };
      return;
    }

    if (activeTool === 'measure' && e.button === 0) {
      const world = screenToWorld(e.clientX, e.clientY);
      dragStateRef.current = {
        mode: 'measure',
        startWorld: world,
      };
      setMeasureLine({ x1: world.x, y1: world.y, x2: world.x, y2: world.y });
      return;
    }

    if (e.button === 0 && activeTool === 'select') {
      const world = screenToWorld(e.clientX, e.clientY);
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      dragStateRef.current = {
        mode: 'marquee',
        startX: e.clientX,
        startY: e.clientY,
        startWorld: world,
        endWorld: world,
        additive,
      };
      setMarquee({ x1: world.x, y1: world.y, x2: world.x, y2: world.y });
    }
  };

  const nodeDownArgsRef = useRef(null);
  nodeDownArgsRef.current = {
    activeTool,
    spacePressed,
    selectedIds,
    positions,
    onSelectAsset,
  };

  const handlePointerDownNode = useCallback((e, assetId) => {
    const {
      activeTool: curTool,
      spacePressed: isSpace,
      selectedIds: curSelected,
      positions: curPos,
      onSelectAsset: selectFn,
    } = nodeDownArgsRef.current;

    if (e.button === 1 || e.button === 2 || curTool === 'pan' || isSpace) {
      return; // let canvas pan handler take over
    }
    if (curTool === 'pin' || curTool === 'measure') {
      return;
    }

    e.stopPropagation();
    const multi = e.shiftKey || e.ctrlKey || e.metaKey;
    const willBeSelected = curSelected.includes(assetId)
      ? curSelected
      : multi
        ? [...curSelected, assetId]
        : [assetId];

    selectFn(assetId, multi);

    if (curTool === 'select' && e.button === 0) {
      const startPositions = {};
      for (const id of willBeSelected) {
        if (curPos[id]) {
          startPositions[id] = { ...curPos[id] };
        }
      }
      dragStateRef.current = {
        mode: 'move-nodes',
        startX: e.clientX,
        startY: e.clientY,
        startPositions,
      };
    }
  }, []);

  useEffect(() => {
    const onPointerMove = (e) => {
      const st = dragStateRef.current;
      if (!st) return;

      if (st.mode === 'pan') {
        const nextPan = {
          x: st.origPan.x + (e.clientX - st.startX),
          y: st.origPan.y + (e.clientY - st.startY),
        };
        applyLiveTransform(nextPan, liveViewRef.current.zoom);
      } else if (st.mode === 'move-nodes') {
        const curZoom = liveViewRef.current.zoom;
        const dx = (e.clientX - st.startX) / curZoom;
        const dy = (e.clientY - st.startY) / curZoom;
        const updates = {};
        for (const [id, orig] of Object.entries(st.startPositions)) {
          const nx = Math.round(orig.x + dx);
          const ny = Math.round(orig.y + dy);
          updates[id] = { x: nx, y: ny };
          const el = nodeElsRef.current.get(id);
          if (el) {
            el.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
          }
        }
        st.latestUpdates = updates;
      } else if (st.mode === 'measure') {
        const world = screenToWorld(e.clientX, e.clientY);
        setMeasureLine((prev) => (prev ? { ...prev, x2: world.x, y2: world.y } : null));
      } else if (st.mode === 'marquee') {
        const world = screenToWorld(e.clientX, e.clientY);
        st.endWorld = world;
        setMarquee({ x1: st.startWorld.x, y1: st.startWorld.y, x2: world.x, y2: world.y });
      }
    };

    const onPointerUp = (e) => {
      const st = dragStateRef.current;
      dragStateRef.current = null;

      if (st?.mode === 'pan') {
        setPan(liveViewRef.current.pan);
        return;
      }

      if (st?.mode === 'move-nodes') {
        if (st.latestUpdates) {
          onUpdatePositions(st.latestUpdates);
        }
        return;
      }

      if (st?.mode === 'marquee') {
        setMarquee(null);
        const moved = Math.hypot(e.clientX - st.startX, e.clientY - st.startY);
        if (moved < 4) {
          if (!st.additive) onClearSelection();
          return;
        }
        const minX = Math.min(st.startWorld.x, st.endWorld.x);
        const maxX = Math.max(st.startWorld.x, st.endWorld.x);
        const minY = Math.min(st.startWorld.y, st.endWorld.y);
        const maxY = Math.max(st.startWorld.y, st.endWorld.y);

        const hits = [];
        for (const a of assets) {
          if (hiddenIds.has(a.id)) continue;
          const pos = positions[a.id];
          if (!pos) continue;
          const sf = scaleFactors[a.id] || 4;
          const w = (audits[a.id]?.width || 32) * sf;
          const h = (audits[a.id]?.height || 32) * sf;
          const ax1 = pos.x;
          const ay1 = pos.y;
          const ax2 = pos.x + w;
          const ay2 = pos.y + h;
          if (ax1 <= maxX && ax2 >= minX && ay1 <= maxY && ay2 >= minY) {
            hits.push(a.id);
          }
        }
        if (hits.length > 0) {
          onSelectMany(hits, st.additive);
        } else if (!st.additive) {
          onClearSelection();
        }
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    applyLiveTransform,
    setPan,
    onUpdatePositions,
    screenToWorld,
    assets,
    hiddenIds,
    positions,
    scaleFactors,
    audits,
    onSelectMany,
    onClearSelection,
  ]);

  const effectiveTool = activeTool === 'pencil' && altPressed ? 'eyedropper' : activeTool;

  const cursorClass =
    spacePressed || effectiveTool === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : ['pin', 'eyedropper', 'measure', 'pencil', 'eraser', 'pixelSelect'].includes(effectiveTool)
        ? 'cursor-crosshair'
        : 'cursor-default';

  const viewportBounds = useMemo(() => {
    const padWorld = Math.min(480 / Math.max(0.08, zoom), 900);
    return {
      minX: -pan.x / zoom - padWorld,
      minY: -pan.y / zoom - padWorld,
      maxX: (viewportSize.w - pan.x) / zoom + padWorld,
      maxY: (viewportSize.h - pan.y) / zoom + padWorld,
    };
  }, [pan, zoom, viewportSize]);

  const visibleSections = useMemo(
    () =>
      sections.filter(
        (sec) =>
          sec.x <= viewportBounds.maxX &&
          sec.x + sec.w >= viewportBounds.minX &&
          sec.y <= viewportBounds.maxY &&
          sec.y + sec.h >= viewportBounds.minY
      ),
    [sections, viewportBounds]
  );

  const visibleAssets = useMemo(() => {
    const { minX, minY, maxX, maxY } = viewportBounds;
    return assets.filter((a) => {
      if (hiddenIds.has(a.id)) return false;
      if (selectedIdSet.has(a.id) || editedMap[a.id]) return true;
      const pos = positions[a.id];
      if (!pos) return true;
      const sf = scaleFactors[a.id] || 4;
      const w = (audits[a.id]?.width || a.width || 32) * sf;
      const h = (audits[a.id]?.height || a.height || 32) * sf;
      return pos.x <= maxX && pos.x + w >= minX && pos.y <= maxY && pos.y + h >= minY;
    });
  }, [assets, hiddenIds, selectedIdSet, editedMap, positions, scaleFactors, audits, viewportBounds]);
  const primarySelectedPng = useMemo(
    () =>
      selectedIds.length === 1
        ? assets.find((a) => a.id === selectedIds[0] && a.ext === 'png') || null
        : null,
    [selectedIds, assets]
  );

  // Measure readout in native sprite pixels if hovered sprite is available
  const measureReadout = measureLine
    ? (() => {
        const dx = Math.abs(measureLine.x2 - measureLine.x1);
        const dy = Math.abs(measureLine.y2 - measureLine.y1);
        const hoverId = hoverAssetIdRef.current;
        const factor = hoverId ? scaleFactors[hoverId] || 1 : 4;
        return {
          worldDx: Math.round(dx),
          worldDy: Math.round(dy),
          pxDx: (dx / factor).toFixed(1),
          pxDy: (dy / factor).toFixed(1),
          pxDist: (Math.hypot(dx, dy) / factor).toFixed(1),
        };
      })()
    : null;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDownCanvas}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative flex-1 h-full overflow-hidden canvas-dots ${cursorClass}`}
    >
      {/* Transformed Figma World */}
      <div
        ref={worldLayerRef}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className="absolute top-0 left-0 will-change-transform"
      >
        {/* Figma Character Section Frames */}
        {visibleSections.map((sec) => (
          <div
            key={sec.id}
            style={{
              transform: `translate3d(${sec.x}px, ${sec.y}px, 0)`,
              width: `${sec.w}px`,
              height: `${sec.h}px`,
              backgroundColor: 'var(--bg-section)',
              borderColor: 'var(--border-section)',
            }}
            className="absolute top-0 left-0 rounded-lg border pointer-events-none"
          >
            <div className="px-2 sm:px-3 py-1.5 border-b border-[var(--border-sub)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-semibold text-[var(--text-main)] tracking-tight truncate">
                  {sec.label}
                </span>
                {(sec.tierLabel || sec.subLabel) && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-panel-alt)] border border-[var(--border-main)] text-[9px] font-medium text-[var(--text-muted)] shrink-0">
                    {sec.tierLabel || sec.subLabel}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {sec.issueCount > 0 && (
                  <span className="text-[10px] font-medium text-amber-500">
                    {sec.issueCount} cảnh báo
                  </span>
                )}
                <span className="text-[10px] text-[var(--text-dim)] font-mono">{sec.count} ảnh</span>
              </div>
            </div>
          </div>
        ))}

        {/* Sprite Artboards */}
        {visibleAssets.map((asset) => {
          const pos = positions[asset.id] || { x: 0, y: 0 };
          const scaleFactor = scaleFactors[asset.id] || 4;
          return (
            <SpriteNode
              key={asset.id}
              asset={asset}
              pos={pos}
              scaleFactor={scaleFactor}
              audit={audits[asset.id]}
              editedImageData={editedMap[asset.id]}
              selectedPixels={pixelSelection?.assetId === asset.id ? pixelSelection.pixels : null}
              brushColor={brushColor}
              isSelected={selectedIdSet.has(asset.id)}
              zoomTier={zoomTier}
              registerNodeEl={registerNodeEl}
              bgMode={bgMode}
              showPixelGrid={showPixelGrid}
              showCellGuides={showCellGuides}
              showOnionSkin={showOnionSkin}
              grayscaleMode={grayscaleMode}
              showAuditOverlay={showAuditOverlay}
              highlightedColorHex={highlightedColorHex}
              notes={notesByAsset[asset.id] || EMPTY_NOTES}
              activeTool={effectiveTool}
              onPointerDownNode={handlePointerDownNode}
              onHoverPixel={handleHoverPixel}
              onLeavePixel={handleLeavePixel}
              onAddPinAtPixel={onAddPinAtPixel}
              onPickColor={onPickColor}
              onPaintPixels={onPaintPixels}
              onSelectPixels={onSelectPixels}
              onApplyMovedImage={onApplyMovedImage}
            />
          );
        })}

        {/* Marquee Multi-Select Box */}
        {marquee && (
          <div
            style={{
              transform: `translate3d(${Math.min(marquee.x1, marquee.x2)}px, ${Math.min(
                marquee.y1,
                marquee.y2
              )}px, 0)`,
              width: `${Math.abs(marquee.x2 - marquee.x1)}px`,
              height: `${Math.abs(marquee.y2 - marquee.y1)}px`,
              borderWidth: `${1.5 / zoom}px`,
            }}
            className="absolute top-0 left-0 border-[#0d99ff] bg-[#0d99ff]/15 pointer-events-none"
          />
        )}

        {/* Active Measure Overlay */}
        {measureLine && (
          <svg
            className="overflow-visible pointer-events-none absolute top-0 left-0"
            width="1"
            height="1"
          >
            <line
              x1={measureLine.x1}
              y1={measureLine.y1}
              x2={measureLine.x2}
              y2={measureLine.y2}
              stroke="#ff3b8b"
              strokeWidth={1.5 / zoom}
              strokeDasharray={`${4 / zoom} ${3 / zoom}`}
            />
            <circle cx={measureLine.x1} cy={measureLine.y1} r={3 / zoom} fill="#ff3b8b" />
            <circle cx={measureLine.x2} cy={measureLine.y2} r={3 / zoom} fill="#ff3b8b" />
          </svg>
        )}
      </div>

      {/* Bottom-Left Pixel Inspector HUD (isolated so hover does not re-render canvas) */}
      <PixelHoverHud
        zoom={zoom}
        zoomTextRef={zoomTextRef}
        hudApiRef={hudApiRef}
        measureReadout={measureReadout}
      />

      {/* Floating Saved Palette Bar */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute top-3 left-3 z-20 bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-md px-2 py-1.5 shadow-lg max-w-[280px]"
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[10px] font-semibold text-[var(--text-main)]">
            Bảng màu ({savedPalette?.length || 0})
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSaveColor?.(brushColor)}
              title={`Lưu màu đang chọn ${brushColor} vào bảng màu`}
              className="px-1.5 py-0.5 rounded bg-[var(--bg-panel-alt)] hover:bg-[var(--bg-hover)] border border-[var(--border-sub)] text-[10px] text-[var(--text-main)] font-medium"
            >
              + Lưu
            </button>
            {primarySelectedPng && (
              <button
                type="button"
                onClick={() => onSaveSpritePalette?.(primarySelectedPng.id)}
                title={`Lấy toàn bộ màu từ ${primarySelectedPng.name}`}
                className="px-1.5 py-0.5 rounded bg-[var(--bg-panel-alt)] hover:bg-[var(--bg-hover)] border border-[var(--border-sub)] text-[10px] text-sky-600 dark:text-[#60b8ff] font-medium"
              >
                + Từ ảnh
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {(savedPalette || []).map((hex) => {
            const active = brushColor?.toUpperCase() === hex.toUpperCase();
            return (
              <div key={hex} className="relative group">
                <button
                  type="button"
                  title={`Chọn màu ${hex}`}
                  onClick={() => onPickColor?.(hex, true)}
                  style={{ backgroundColor: hex }}
                  className={`w-5 h-5 rounded-sm border block transition-transform ${
                    active
                      ? 'ring-2 ring-[#0d99ff] border-white scale-110 z-10 relative'
                      : 'border-black/40 dark:border-white/25 hover:scale-105'
                  }`}
                />
                <button
                  type="button"
                  title={`Xóa màu ${hex}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveSavedColor?.(hex);
                  }}
                  className="hidden group-hover:flex items-center justify-center absolute -top-1 -right-1 w-3 h-3 rounded-full bg-rose-600 text-white text-[8px] leading-none font-bold z-20 shadow"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating Pixel Selection Action Bar */}
      {pixelSelection && pixelSelection.pixels.length > 0 && (
        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 z-30 bg-[var(--bg-panel)] border border-[#0d99ff] rounded-md px-2.5 py-1.5 shadow-xl flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-medium text-sky-600 dark:text-[#60b8ff]">
            Đã chọn {pixelSelection.pixels.length} pixel
          </span>
          <span className="text-[10px] text-[var(--text-dim)] hidden sm:inline">
            Kéo vùng chọn hoặc phím mũi tên để di chuyển
          </span>
          <button
            type="button"
            onClick={onFillSelectedPixels}
            className="px-2 py-0.5 rounded bg-[#0d99ff] hover:bg-[#0082dc] text-white font-medium flex items-center gap-1"
          >
            <span
              className="w-2.5 h-2.5 rounded-xs border border-white/60 inline-block"
              style={{ backgroundColor: brushColor }}
            />
            <span>Tô {brushColor}</span>
          </button>
          <button
            type="button"
            onClick={onEraseSelectedPixels}
            className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium"
            title="Xóa các pixel đang chọn thành trong suốt (Del)"
          >
            Xóa pixel (Del)
          </button>
          <button
            type="button"
            onClick={onClearPixelSelection}
            className="px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
          >
            Bỏ chọn
          </button>
        </div>
      )}
    </div>
  );
}
