import { useEffect, useRef, useState } from 'react';
import { X, Contrast, Grid3X3, Crosshair } from 'lucide-react';
import { getGridSpec, loadImageElement } from '../utils/pixelAudit';

export default function CompareModal({ assets, audits, bgMode = 'checker-dark', onClose }) {
  const [zoomScale, setZoomScale] = useState(8);
  const [grayscale, setGrayscale] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showGround, setShowGround] = useState(true);
  const [mode, setMode] = useState('side'); // 'side' | 'diff'
  const [overlayOpacity, setOverlayOpacity] = useState(50);
  const [diffStats, setDiffStats] = useState(null);

  const diffCanvasRef = useRef(null);

  const bgSurfaceClass =
    bgMode === 'checker-light'
      ? 'checker-light'
      : bgMode === 'solid-dark'
        ? 'bg-[#111113]'
        : bgMode === 'solid-slate'
          ? 'bg-[#3a3a40]'
          : bgMode === 'solid-light'
            ? 'bg-[#f4f4f5]'
            : 'checker-dark';

  // Compute Pixel Diff when comparing 2 sprites in 'diff' mode
  useEffect(() => {
    if (mode !== 'diff' || assets.length < 2) return;
    let cancelled = false;

    Promise.all([
      loadImageElement(assets[0].url, assets[0].relPath),
      loadImageElement(assets[1].url, assets[1].relPath),
    ])
      .then(([a, b]) => {
        if (cancelled) return;
        const w = Math.max(a.width, b.width);
        const h = Math.max(a.height, b.height);
        const canvas = diffCanvasRef.current;
        if (!canvas) return;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        const out = ctx.createImageData(w, h);

        let changed = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const outIdx = (y * w + x) * 4;
            const inA = x < a.width && y < a.height;
            const inB = x < b.width && y < b.height;
            const idxA = (y * a.width + x) * 4;
            const idxB = (y * b.width + x) * 4;

            const rA = inA ? a.imageData.data[idxA] : 0;
            const gA = inA ? a.imageData.data[idxA + 1] : 0;
            const bA = inA ? a.imageData.data[idxA + 2] : 0;
            const aA = inA ? a.imageData.data[idxA + 3] : 0;

            const rB = inB ? b.imageData.data[idxB] : 0;
            const gB = inB ? b.imageData.data[idxB + 1] : 0;
            const bB = inB ? b.imageData.data[idxB + 2] : 0;
            const aB = inB ? b.imageData.data[idxB + 3] : 0;

            if (rA === rB && gA === gB && bA === bB && aA === aB) {
              out.data[outIdx] = rA;
              out.data[outIdx + 1] = gA;
              out.data[outIdx + 2] = bA;
              out.data[outIdx + 3] = Math.round(aA * 0.35);
            } else {
              changed++;
              out.data[outIdx] = 255;
              out.data[outIdx + 1] = 45;
              out.data[outIdx + 2] = 140;
              out.data[outIdx + 3] = 255;
            }
          }
        }
        ctx.putImageData(out, 0, 0);
        setDiffStats({ total: w * h, changed });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [mode, assets]);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5">
      <div className="bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-lg w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-2 sm:px-4 sm:py-2.5 border-b border-[var(--border-main)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">
              Đối chiếu trực quan ({assets.length} ảnh)
            </h2>
            <div className="flex bg-[var(--bg-panel-alt)] rounded p-0.5 border border-[var(--border-main)]">
              <button
                type="button"
                onClick={() => setMode('side')}
                className={`px-2 py-0.5 rounded text-[11px] ${
                  mode === 'side' ? 'bg-[#0d99ff] text-white' : 'text-[var(--text-muted)]'
                }`}
              >
                Đặt cạnh nhau
              </button>
              {assets.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setMode('diff')}
                  className={`px-2 py-0.5 rounded text-[11px] ${
                    mode === 'diff' ? 'bg-[#0d99ff] text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  Chồng lớp &amp; So sai khác (Diff)
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 bg-[var(--bg-panel-alt)] px-2 py-0.5 rounded border border-[var(--border-main)]">
              <span className="text-[10px] text-[var(--text-muted)]">Zoom:</span>
              {[1, 4, 8, 12, 16].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoomScale(z)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                    zoomScale === z
                      ? 'bg-[#0d99ff] text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {z}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setGrayscale((v) => !v)}
              className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 border ${
                grayscale
                  ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40'
                  : 'bg-[var(--bg-panel-alt)] text-[var(--text-sub)] border-[var(--border-main)]'
              }`}
            >
              <Contrast className="w-3.5 h-3.5" />
              <span>Grayscale</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 border ${
                showGrid
                  ? 'bg-[#0d99ff]/15 text-sky-700 dark:text-[#60b8ff] border-[#0d99ff]/40'
                  : 'bg-[var(--bg-panel-alt)] text-[var(--text-sub)] border-[var(--border-main)]'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGround((v) => !v)}
              className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 border ${
                showGround
                  ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/40'
                  : 'bg-[var(--bg-panel-alt)] text-[var(--text-sub)] border-[var(--border-main)]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>Y=29</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-2 sm:p-4">
          {mode === 'side' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {assets.map((asset) => {
                const audit = audits[asset.id];
                const w = audit?.width || 32;
                const h = audit?.height || 32;
                const scale = w > 128 ? Math.min(zoomScale, 2) : zoomScale;

                return (
                  <div
                    key={asset.id}
                    className="bg-[var(--bg-panel-alt)] border border-[var(--border-sub)] rounded p-2 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-main)] truncate">
                        {asset.name}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        {w}x{h} | {audit?.colorCount || 0} màu
                      </span>
                    </div>

                    <div
                      className={`${bgSurfaceClass} rounded border border-[var(--border-main)] min-h-[180px] flex items-center justify-center overflow-auto p-3`}
                    >
                      <div
                        className="relative"
                        style={{
                          width: `${w * scale}px`,
                          height: `${h * scale}px`,
                          backgroundImage: showGrid
                            ? 'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)'
                            : undefined,
                          backgroundSize: showGrid ? `${scale}px ${scale}px` : undefined,
                        }}
                      >
                        <img
                          src={asset.url}
                          alt={asset.name}
                          className="pixelated w-full h-full block"
                          style={{ filter: grayscale ? 'grayscale(100%)' : 'none' }}
                        />
                        {(() => {
                          const gs = getGridSpec(w, h, asset.category);
                          return showGround && h % gs.cellSize === 0 ? (
                            <div
                              className="absolute left-0 right-0 border-t border-dashed border-cyan-400/80 pointer-events-none"
                              style={{ top: `${((gs.groundY + 1) / gs.cellSize) * 100}%` }}
                            />
                          ) : null;
                        })()}
                      </div>
                    </div>

                    <div className="text-[10px] space-y-0.5">
                      {audit?.issues?.length > 0 ? (
                        audit.issues.slice(0, 2).map((iss, idx) => (
                          <div key={idx} className="text-rose-600 dark:text-rose-300 truncate">
                            - {iss.title}
                          </div>
                        ))
                      ) : (
                        <div className="text-emerald-600 dark:text-emerald-400">
                          Đạt kiểm tra kỹ thuật
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {/* Onion Overlap */}
              <div className="bg-[var(--bg-panel-alt)] border border-[var(--border-sub)] rounded p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-main)]">
                    Chồng lớp: {assets[0].name} + {assets[1].name}
                  </span>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--text-sub)]">
                    <span>Opacity B:</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={overlayOpacity}
                      onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                      className="w-24 accent-[#0d99ff]"
                    />
                    <span className="font-mono w-8">{overlayOpacity}%</span>
                  </div>
                </div>

                <div
                  className={`${bgSurfaceClass} rounded border border-[var(--border-main)] min-h-[260px] flex items-center justify-center p-4 overflow-auto`}
                >
                  {(() => {
                    const w = audits[assets[0].id]?.width || 32;
                    const h = audits[assets[0].id]?.height || 32;
                    const scale = w > 128 ? Math.min(zoomScale, 2) : zoomScale;
                    return (
                      <div
                        className="relative"
                        style={{ width: `${w * scale}px`, height: `${h * scale}px` }}
                      >
                        <img
                          src={assets[0].url}
                          alt={assets[0].name}
                          className="pixelated absolute inset-0 w-full h-full"
                          style={{ filter: grayscale ? 'grayscale(100%)' : 'none' }}
                        />
                        <img
                          src={assets[1].url}
                          alt={assets[1].name}
                          className="pixelated absolute inset-0 w-full h-full"
                          style={{
                            opacity: overlayOpacity / 100,
                            filter: grayscale ? 'grayscale(100%)' : 'none',
                          }}
                        />
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Exact Pixel Diff */}
              <div className="bg-[var(--bg-panel-alt)] border border-[var(--border-sub)] rounded p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-main)]">
                    Pixel Diff (Hồng = Pixel thay đổi)
                  </span>
                  {diffStats && (
                    <span className="text-[11px] font-mono text-pink-600 dark:text-pink-300">
                      Khác: {diffStats.changed} / {diffStats.total} px
                    </span>
                  )}
                </div>

                <div
                  className={`${bgSurfaceClass} rounded border border-[var(--border-main)] min-h-[260px] flex items-center justify-center p-4 overflow-auto`}
                >
                  {(() => {
                    const w = audits[assets[0].id]?.width || 32;
                    const h = audits[assets[0].id]?.height || 32;
                    const scale = w > 128 ? Math.min(zoomScale, 2) : zoomScale;
                    return (
                      <canvas
                        ref={diffCanvasRef}
                        style={{ width: `${w * scale}px`, height: `${h * scale}px` }}
                        className="pixelated"
                      />
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
