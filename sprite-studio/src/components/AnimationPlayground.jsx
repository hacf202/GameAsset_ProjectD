import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Swords,
  Skull,
  Pause,
  Play,
  RotateCcw,
  StepBack,
  StepForward,
  User,
  Users,
  Crosshair,
  Grid3X3,
} from 'lucide-react';

const DEFAULT_FPS = {
  idle: 5,
  walk: 6,
  attack: 10,
  die: 10,
};

const STAGE_THEMES = [
  { id: 'sand', label: 'Nền Cát Classic', bg: '#967a48', floor: '#7c643a', grid: 'rgba(255,255,255,0.12)' },
  { id: 'dark', label: 'Nền Tối QA', bg: '#1e2230', floor: '#151824', grid: 'rgba(255,255,255,0.08)' },
  { id: 'grass', label: 'Nền Cỏ Đêm', bg: '#2c4236', floor: '#1f3027', grid: 'rgba(255,255,255,0.09)' },
  { id: 'light', label: 'Nền Sáng', bg: '#e5e7eb', floor: '#cbd5e1', grid: 'rgba(15,23,42,0.08)' },
];

const SPEEDS = [0.25, 0.5, 1, 1.5];
const SCALES = [4, 6, 8];

function getStripFrameCount(asset, img) {
  if (asset?.animFrames && asset.animFrames > 0) return asset.animFrames;
  const w = img?.naturalWidth || asset?.width || 32;
  const h = img?.naturalHeight || asset?.height || 32;
  if (h > 0 && w >= h) return Math.max(1, Math.round(w / h));
  return 1;
}

function getStripFps(asset, action) {
  if (asset?.animFps && asset.animFps > 0) return asset.animFps;
  return DEFAULT_FPS[action] || 6;
}

export default function AnimationPlayground({
  families,
  activeFamilyId,
  onSelectFamily,
  editedMap,
}) {
  const playableFamilies = useMemo(() => families.filter((f) => f.playable), [families]);

  const currentFamily = useMemo(() => {
    const exact = playableFamilies.find((f) => f.id === activeFamilyId);
    return exact || playableFamilies[0] || null;
  }, [playableFamilies, activeFamilyId]);

  const [selectedTier, setSelectedTier] = useState(1);
  const [squadSync, setSquadSync] = useState(false);
  const [scale, setScale] = useState(6);
  const [speed, setSpeed] = useState(1);
  const [stageThemeId, setStageThemeId] = useState('sand');
  const [showGroundLine, setShowGroundLine] = useState(true);
  const [showCellBox, setShowCellBox] = useState(false);
  const [paused, setPaused] = useState(false);

  // Sync valid tier when switching family
  useEffect(() => {
    if (!currentFamily) return;
    const valid = currentFamily.tiers.some((t) => t.tier === selectedTier);
    if (!valid) {
      setSelectedTier(currentFamily.tiers[0]?.tier || 1);
    }
  }, [currentFamily, selectedTier]);

  const visibleTiers = useMemo(() => {
    if (!currentFamily) return [];
    if (squadSync && currentFamily.tiers.length > 1) return currentFamily.tiers;
    const match = currentFamily.tiers.find((t) => t.tier === selectedTier) || currentFamily.tiers[0];
    return match ? [match] : [];
  }, [currentFamily, selectedTier, squadSync]);

  // HUD snapshot updated only when state/frame changes (zero 60fps React spam!)
  const [hud, setHud] = useState({
    action: 'idle',
    frameIdx: 0,
    frameCount: 4,
    fps: 5,
    facing: 1,
  });

  // Simulation mutable state in refs for smooth zero-GC rAF loop
  const canvasRef = useRef(null);
  const loadedImagesRef = useRef(new Map());
  const simRef = useRef({
    x: 0, // offset in pixels from stage center
    facing: 1, // 1 = right, -1 = left
    action: 'idle',
    frameIdx: 0,
    frameTimer: 0,
    moveLeft: false,
    moveRight: false,
    dead: false,
    paused: false,
    speed: 1,
    scale: 6,
    showGroundLine: true,
    showCellBox: false,
    theme: STAGE_THEMES[0],
  });

  simRef.current.paused = paused;
  simRef.current.speed = speed;
  simRef.current.scale = scale;
  simRef.current.showGroundLine = showGroundLine;
  simRef.current.showCellBox = showCellBox;
  simRef.current.theme = STAGE_THEMES.find((t) => t.id === stageThemeId) || STAGE_THEMES[0];

  // Preload strip images (including live unsaved edits from editedMap if present!)
  useEffect(() => {
    let cancelled = false;
    const needed = [];
    for (const tierObj of visibleTiers) {
      for (const act of ['idle', 'walk', 'attack', 'die']) {
        const asset = tierObj.strips[act];
        if (asset) needed.push(asset);
      }
    }

    for (const asset of needed) {
      const editedImgData = editedMap?.[asset.id];
      if (editedImgData) {
        const off = document.createElement('canvas');
        off.width = editedImgData.width;
        off.height = editedImgData.height;
        off.getContext('2d').putImageData(editedImgData, 0, 0);
        loadedImagesRef.current.set(asset.id, {
          source: off,
          naturalWidth: editedImgData.width,
          naturalHeight: editedImgData.height,
        });
        continue;
      }

      const existing = loadedImagesRef.current.get(asset.id);
      if (existing && existing.url === asset.url) continue;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        loadedImagesRef.current.set(asset.id, {
          source: img,
          url: asset.url,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        });
      };
      img.src = asset.url;
    }

    return () => {
      cancelled = true;
    };
  }, [visibleTiers, editedMap]);

  const setAction = useCallback((nextAction) => {
    const s = simRef.current;
    if (nextAction === 'die') {
      s.dead = true;
      s.moveLeft = false;
      s.moveRight = false;
      s.action = 'die';
      s.frameIdx = 0;
      s.frameTimer = 0;
      return;
    }
    if (nextAction === 'idle') {
      s.dead = false;
      s.moveLeft = false;
      s.moveRight = false;
      s.action = 'idle';
      s.frameIdx = 0;
      s.frameTimer = 0;
      return;
    }
    if (nextAction === 'attack') {
      s.dead = false;
      s.action = 'attack';
      s.frameIdx = 0;
      s.frameTimer = 0;
      return;
    }
    if (nextAction === 'walk') {
      s.dead = false;
      s.action = 'walk';
      s.frameIdx = 0;
      s.frameTimer = 0;
    }
  }, []);

  const resetStage = useCallback(() => {
    const s = simRef.current;
    s.x = 0;
    s.facing = 1;
    s.dead = false;
    s.moveLeft = false;
    s.moveRight = false;
    s.action = 'idle';
    s.frameIdx = 0;
    s.frameTimer = 0;
    setPaused(false);
  }, []);

  const stepFrame = useCallback(
    (delta) => {
      setPaused(true);
      const s = simRef.current;
      const primaryTier = visibleTiers[0];
      const strip = primaryTier?.strips[s.action] || primaryTier?.strips.idle;
      const loaded = strip ? loadedImagesRef.current.get(strip.id) : null;
      const count = getStripFrameCount(strip, loaded);
      s.frameIdx = (s.frameIdx + delta + count) % count;
      s.frameTimer = 0;
      setHud((prev) => ({
        ...prev,
        action: s.action,
        frameIdx: s.frameIdx,
        frameCount: count,
      }));
    },
    [visibleTiers]
  );

  // Keyboard controls (A/D/Arrows move, Space/J attack, K die, S idle, R reset, 1/2/3 tier switch)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      const s = simRef.current;

      if (k === 'a' || e.key === 'ArrowLeft') {
        e.preventDefault();
        s.dead = false;
        s.moveLeft = true;
        s.facing = -1;
        if (s.action !== 'attack' && s.action !== 'walk') {
          s.action = 'walk';
          s.frameIdx = 0;
          s.frameTimer = 0;
        }
      } else if (k === 'd' || e.key === 'ArrowRight') {
        e.preventDefault();
        s.dead = false;
        s.moveRight = true;
        s.facing = 1;
        if (s.action !== 'attack' && s.action !== 'walk') {
          s.action = 'walk';
          s.frameIdx = 0;
          s.frameTimer = 0;
        }
      } else if (e.key === ' ' || k === 'j') {
        e.preventDefault();
        setAction('attack');
      } else if (k === 'k') {
        e.preventDefault();
        setAction('die');
      } else if (k === 's') {
        e.preventDefault();
        setAction('idle');
      } else if (k === 'r') {
        e.preventDefault();
        resetStage();
      } else if (['1', '2', '3'].includes(k) && currentFamily) {
        const tierNum = Number(k);
        if (currentFamily.tiers.some((t) => t.tier === tierNum)) {
          setSquadSync(false);
          setSelectedTier(tierNum);
        }
      }
    };

    const onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      const s = simRef.current;
      if (k === 'a' || e.key === 'ArrowLeft') s.moveLeft = false;
      if (k === 'd' || e.key === 'ArrowRight') s.moveRight = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [setAction, resetStage, currentFamily]);

  // Main zero-GC animation & movement loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastHudKey = '';

    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      const s = simRef.current;
      const primaryTier = visibleTiers[0];

      if (canvas && primaryTier) {
        const rect = canvas.getBoundingClientRect();
        const cw = Math.max(320, Math.floor(rect.width));
        const ch = Math.max(220, Math.floor(rect.height));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }

        // Update movement & state transitions when unpaused
        if (!s.paused) {
          const movingDir = (s.moveRight ? 1 : 0) - (s.moveLeft ? 1 : 0);
          if (!s.dead && movingDir !== 0) {
            s.facing = movingDir;
            const moveSpeed = (s.action === 'attack' ? 45 : 155) * s.speed;
            const maxOffset = Math.max(80, cw / 2 - 32 * s.scale * 0.7);
            s.x = Math.max(-maxOffset, Math.min(maxOffset, s.x + movingDir * moveSpeed * dt));
            if (s.action === 'idle') {
              s.action = 'walk';
              s.frameIdx = 0;
              s.frameTimer = 0;
            }
          } else if (!s.dead && s.action === 'walk') {
            s.action = 'idle';
            s.frameIdx = 0;
            s.frameTimer = 0;
          }

          const activeStrip = primaryTier.strips[s.action] || primaryTier.strips.idle;
          const loaded = activeStrip ? loadedImagesRef.current.get(activeStrip.id) : null;
          const frameCount = getStripFrameCount(activeStrip, loaded);
          const fps = getStripFps(activeStrip, s.action);
          const frameDur = 1 / Math.max(0.5, fps * s.speed);

          s.frameTimer += dt;
          if (s.frameTimer >= frameDur) {
            s.frameTimer -= frameDur;
            if (s.action === 'attack') {
              if (s.frameIdx + 1 < frameCount) {
                s.frameIdx += 1;
              } else {
                const nextMove = (s.moveRight ? 1 : 0) - (s.moveLeft ? 1 : 0);
                s.action = nextMove !== 0 ? 'walk' : 'idle';
                s.frameIdx = 0;
              }
            } else if (s.action === 'die') {
              if (s.frameIdx + 1 < frameCount) {
                s.frameIdx += 1;
              }
            } else {
              s.frameIdx = (s.frameIdx + 1) % frameCount;
            }
          }

          const hudKey = `${s.action}:${s.frameIdx}:${frameCount}:${fps}:${s.facing}`;
          if (hudKey !== lastHudKey) {
            lastHudKey = hudKey;
            setHud({
              action: s.action,
              frameIdx: s.frameIdx,
              frameCount,
              fps,
              facing: s.facing,
            });
          }
        }

        // Draw stage
        const ctx = canvas.getContext('2d');
        const theme = s.theme;
        const cellPx = 32 * s.scale;
        const groundY = Math.round(ch * 0.74);

        ctx.fillStyle = theme.bg;
        ctx.fillRect(0, 0, cw, ch);

        // Subtle pixel tile grid background
        ctx.strokeStyle = theme.grid;
        ctx.lineWidth = 1;
        const tileStep = 32;
        for (let gx = (cw / 2) % tileStep; gx < cw; gx += tileStep) {
          ctx.beginPath();
          ctx.moveTo(gx + 0.5, 0);
          ctx.lineTo(gx + 0.5, groundY);
          ctx.stroke();
        }
        for (let gy = groundY; gy > 0; gy -= tileStep) {
          ctx.beginPath();
          ctx.moveTo(0, gy + 0.5);
          ctx.lineTo(cw, gy + 0.5);
          ctx.stroke();
        }

        // Floor strip
        ctx.fillStyle = theme.floor;
        ctx.fillRect(0, groundY, cw, ch - groundY);

        if (s.showGroundLine) {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(0, groundY + 0.5);
          ctx.lineTo(cw, groundY + 0.5);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Draw each visible tier (1 hero or all 3 tiers side-by-side in Squad Sync!)
        const count = visibleTiers.length;
        const spacing = Math.min(cellPx * 1.15, (cw - 60) / Math.max(1, count));

        ctx.imageSmoothingEnabled = false;

        visibleTiers.forEach((tierObj, idx) => {
          const strip = tierObj.strips[s.action] || tierObj.strips.idle;
          const loaded = strip ? loadedImagesRef.current.get(strip.id) : null;

          const formationOffset = (idx - (count - 1) / 2) * spacing;
          const centerX = Math.round(cw / 2 + s.x + formationOffset);
          // Ground Y=29 inside a 32px cell sits at 30/32 from top
          const topY = Math.round(groundY - 30 * s.scale);

          // Ground shadow ellipse
          ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
          ctx.beginPath();
          ctx.ellipse(centerX, groundY + 2, 10 * s.scale * 0.72, 2.2 * s.scale * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();

          if (s.showCellBox) {
            ctx.strokeStyle = 'rgba(13, 153, 255, 0.55)';
            ctx.lineWidth = 1;
            ctx.strokeRect(Math.round(centerX - cellPx / 2) + 0.5, topY + 0.5, cellPx, cellPx);
          }

          if (loaded?.source) {
            const cellH = loaded.naturalHeight || 32;
            const totalFrames = getStripFrameCount(strip, loaded);
            const fIdx = Math.min(s.frameIdx, totalFrames - 1);
            const sx = fIdx * cellH;

            ctx.save();
            ctx.translate(centerX, topY);
            if (s.facing < 0) {
              ctx.scale(-1, 1);
            }
            ctx.drawImage(
              loaded.source,
              sx,
              0,
              cellH,
              cellH,
              -cellPx / 2,
              0,
              cellPx,
              cellPx
            );
            ctx.restore();
          }

          // Tier label beneath ground when comparing 3 tiers together
          if (count > 1) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`Tier ${tierObj.tier}`, centerX, groundY + 18);
          }
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [visibleTiers]);

  const holdMove = (dir, active) => {
    const s = simRef.current;
    if (active) {
      s.dead = false;
      s.facing = dir;
    }
    if (dir < 0) s.moveLeft = active;
    else s.moveRight = active;
  };

  if (!currentFamily) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[var(--bg-canvas)] text-xs text-[var(--text-dim)] p-2">
        Không tìm thấy bộ nhân vật có dải animation (Idle/Walk/Attack/Die) để giả lập.
      </div>
    );
  }

  return (
    <div className="flex-1 h-full flex flex-col bg-[var(--bg-canvas)] overflow-hidden select-none">
      {/* Playground Top Controls */}
      <div className="p-2 sm:px-3 sm:py-2 bg-[var(--bg-panel)] border-b border-[var(--border-main)] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Hero Family selector */}
          <select
            value={currentFamily.id}
            onChange={(e) => {
              onSelectFamily(e.target.value);
              resetStage();
            }}
            className="bg-[var(--bg-input)] text-[var(--text-main)] text-xs font-medium border border-[var(--border-main)] rounded px-2 py-1 outline-none focus:border-[#0d99ff]"
          >
            {playableFamilies.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} {f.tierCount > 1 ? `(${f.tierCount} Tier)` : ''}
              </option>
            ))}
          </select>

          {/* Tier Switcher */}
          <div className="flex items-center bg-[var(--bg-panel-alt)] border border-[var(--border-main)] rounded p-0.5 gap-0.5">
            {currentFamily.tiers.map((t) => (
              <button
                key={t.tier}
                type="button"
                onClick={() => {
                  setSquadSync(false);
                  setSelectedTier(t.tier);
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  !squadSync && selectedTier === t.tier
                    ? 'bg-[#0d99ff] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                Tier {t.tier}
              </button>
            ))}
            {currentFamily.tiers.length > 1 && (
              <button
                type="button"
                onClick={() => setSquadSync((v) => !v)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
                  squadSync
                    ? 'bg-emerald-600 text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
                title="Điều khiển đồng bộ cả 3 Tier cùng lúc trên 1 hàng"
              >
                <Users className="w-3 h-3" />
                <span>Cả {currentFamily.tiers.length} Tier</span>
              </button>
            )}
          </div>
        </div>

        {/* Visual Stage Options */}
        <div className="flex flex-wrap items-center gap-1">
          <div className="flex items-center bg-[var(--bg-panel-alt)] border border-[var(--border-main)] rounded p-0.5">
            {SCALES.map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setScale(sc)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  scale === sc ? 'bg-[#0d99ff] text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {sc}x
              </button>
            ))}
          </div>

          <div className="flex items-center bg-[var(--bg-panel-alt)] border border-[var(--border-main)] rounded p-0.5">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  speed === sp ? 'bg-amber-500 text-zinc-950 font-semibold' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowGroundLine((v) => !v)}
            title="Hiện đường chuẩn Ground Y=29"
            className={`px-1.5 py-1 rounded text-[10px] border flex items-center gap-1 ${
              showGroundLine
                ? 'bg-[#0d99ff]/15 text-sky-700 dark:text-[#60b8ff] border-[#0d99ff]/50'
                : 'border-[var(--border-main)] text-[var(--text-muted)]'
            }`}
          >
            <Crosshair className="w-3 h-3" />
            <span>Y=29</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCellBox((v) => !v)}
            title="Hiện khung ô 32x32"
            className={`px-1.5 py-1 rounded text-[10px] border flex items-center gap-1 ${
              showCellBox
                ? 'bg-[#0d99ff]/15 text-sky-700 dark:text-[#60b8ff] border-[#0d99ff]/50'
                : 'border-[var(--border-main)] text-[var(--text-muted)]'
            }`}
          >
            <Grid3X3 className="w-3 h-3" />
            <span>32x32</span>
          </button>

          <select
            value={stageThemeId}
            onChange={(e) => setStageThemeId(e.target.value)}
            className="bg-[var(--bg-input)] text-[var(--text-main)] text-[11px] border border-[var(--border-main)] rounded px-1.5 py-1 outline-none"
          >
            {STAGE_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live 2D Stage */}
      <div className="relative flex-1 min-h-[240px] w-full overflow-hidden">
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Minimal HUD overlay */}
        <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1.5 pointer-events-none">
          <span className="px-2 py-0.5 rounded bg-black/55 text-white text-[11px] font-mono uppercase">
            {hud.action}
          </span>
          <span className="px-2 py-0.5 rounded bg-black/55 text-zinc-200 text-[11px] font-mono tabular-nums">
            Frame {hud.frameIdx + 1}/{hud.frameCount} @ {hud.fps}fps
          </span>
          <span className="px-2 py-0.5 rounded bg-black/55 text-zinc-300 text-[11px] font-mono">
            {hud.facing > 0 ? 'Hướng Phải' : 'Hướng Trái'}
          </span>
        </div>

        {/* Keyboard legend */}
        <div className="hidden md:flex absolute top-2 right-2 items-center gap-2 px-2 py-1 rounded bg-black/50 text-[10px] text-zinc-200 font-mono pointer-events-none">
          <span>A/D hoặc ←/→: Đi</span>
          <span>Space/J: Đánh</span>
          <span>K: Chết</span>
          <span>S: Đứng</span>
          <span>R: Reset</span>
          {currentFamily.tiers.length > 1 && <span>1/2/3: Đổi Tier</span>}
        </div>
      </div>

      {/* Interactive Control Deck */}
      <div className="p-2 sm:p-3 bg-[var(--bg-panel)] border-t border-[var(--border-main)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 shrink-0">
        {/* Movement & Action Pad */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onPointerDown={() => holdMove(-1, true)}
            onPointerUp={() => holdMove(-1, false)}
            onPointerLeave={() => holdMove(-1, false)}
            onPointerCancel={() => holdMove(-1, false)}
            className="px-3 py-1.5 rounded bg-[var(--bg-panel-alt)] hover:bg-[#0d99ff] hover:text-white active:bg-[#0082dc] text-[var(--text-main)] border border-[var(--border-main)] text-xs font-medium flex items-center gap-1.5 transition-colors touch-none"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Đi Trái (A)</span>
          </button>

          <button
            type="button"
            onPointerDown={() => holdMove(1, true)}
            onPointerUp={() => holdMove(1, false)}
            onPointerLeave={() => holdMove(1, false)}
            onPointerCancel={() => holdMove(1, false)}
            className="px-3 py-1.5 rounded bg-[var(--bg-panel-alt)] hover:bg-[#0d99ff] hover:text-white active:bg-[#0082dc] text-[var(--text-main)] border border-[var(--border-main)] text-xs font-medium flex items-center gap-1.5 transition-colors touch-none"
          >
            <span>Đi Phải (D)</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setAction('idle')}
            className={`px-2.5 py-1.5 rounded text-xs font-medium border flex items-center gap-1.5 transition-colors ${
              hud.action === 'idle'
                ? 'bg-[#0d99ff] text-white border-[#0d99ff]'
                : 'bg-[var(--bg-panel-alt)] text-[var(--text-main)] border-[var(--border-main)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Đứng im (S)</span>
          </button>

          <button
            type="button"
            onClick={() => setAction('attack')}
            className={`px-3 py-1.5 rounded text-xs font-medium border flex items-center gap-1.5 transition-colors ${
              hud.action === 'attack'
                ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 hover:bg-amber-500 hover:text-zinc-950'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Tấn công (Space)</span>
          </button>

          <button
            type="button"
            onClick={() => setAction('die')}
            className={`px-2.5 py-1.5 rounded text-xs font-medium border flex items-center gap-1.5 transition-colors ${
              hud.action === 'die'
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-600 hover:text-white'
            }`}
          >
            <Skull className="w-3.5 h-3.5" />
            <span>Ngã / Die (K)</span>
          </button>
        </div>

        {/* Playback Stepper & Reset */}
        <div className="flex items-center gap-1 justify-end">
          <button
            type="button"
            onClick={() => stepFrame(-1)}
            title="Lùi 1 frame"
            className="p-1.5 rounded border border-[var(--border-main)] bg-[var(--bg-panel-alt)] text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
          >
            <StepBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPaused((v) => !v)}
            title={paused ? 'Tiếp tục phát' : 'Tạm dừng'}
            className="px-2.5 py-1.5 rounded border border-[var(--border-main)] bg-[var(--bg-panel-alt)] text-[var(--text-main)] hover:bg-[var(--bg-hover)] text-xs font-medium flex items-center gap-1"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{paused ? 'Phát' : 'Dừng'}</span>
          </button>
          <button
            type="button"
            onClick={() => stepFrame(1)}
            title="Tiến 1 frame"
            className="p-1.5 rounded border border-[var(--border-main)] bg-[var(--bg-panel-alt)] text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
          >
            <StepForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetStage}
            title="Hồi sinh & đưa về giữa sân (R)"
            className="px-2.5 py-1.5 rounded border border-[var(--border-main)] bg-[var(--bg-panel-alt)] text-[var(--text-main)] hover:bg-[var(--bg-hover)] text-xs font-medium flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
