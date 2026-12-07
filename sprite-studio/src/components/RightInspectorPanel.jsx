import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Layers,
  Plus,
  Trash2,
  Copy,
  Check,
  Columns2,
  Pencil,
} from 'lucide-react';
import { getGridSpec, loadImageElement } from '../utils/pixelAudit';
import { usePersistedState } from '../utils/storage';

const TABS = [
  { id: 'inspect', label: 'Kiểm tra QA' },
  { id: 'animate', label: 'Animation' },
  { id: 'notes', label: 'Ghi chú sửa' },
];

const QUICK_NOTE_PRESETS = [
  { kind: 'good', text: 'Silhouette đọc rõ ở 1x, tách khối tốt' },
  { kind: 'good', text: 'Bảng màu sạch, độ tương phản Grayscale rõ' },
  { kind: 'issue', text: 'Bệt khối trên Grayscale, cần tăng tách sáng-tối' },
  { kind: 'issue', text: 'Đứt nét / thiếu pixel nối vùng cổ hoặc chân' },
  { kind: 'issue', text: 'Chuyển động Run/Attack còn cứng, cần thêm smear/bù pixel' },
  { kind: 'issue', text: 'Lệch pivot Ground Y=29 hoặc rung khi loop' },
];

export default function RightInspectorPanel({
  selectedAssets,
  allAssets,
  audits,
  notes,
  pendingPin,
  onClearPendingPin,
  onAddNote,
  onUpdateNotes,
  onDeleteNote,
  onSelectAsset,
  highlightedColorHex,
  setHighlightedColorHex,
  showAuditOverlay,
  setShowAuditOverlay,
  grayscaleMode,
  bgMode = 'checker-dark',
  brushColor,
  setBrushColor,
  onSaveColor,
  onSaveSpritePalette,
  onAutoFixIssue,
  onSelectIssuePixels,
  onOpenCompare,
}) {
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
  const [activeTab, setActiveTab] = usePersistedState('sprite_studio_right_tab', 'inspect');
  const [copiedPath, setCopiedPath] = useState(false);

  // Switch to notes tab automatically if user placed a pin on canvas
  useEffect(() => {
    if (pendingPin) {
      setActiveTab('notes');
    }
  }, [pendingPin, setActiveTab]);

  const primary = selectedAssets[0] || null;
  const primaryAudit = primary ? audits[primary.id] : null;
  const selectedIdSet = useMemo(() => new Set(selectedAssets.map((a) => a.id)), [selectedAssets]);

  // Note composer & inline/batch edit state
  const [noteKind, setNoteKind] = useState('issue');
  const [noteText, setNoteText] = useState('');
  const [editingGroupKey, setEditingGroupKey] = useState(null);
  const [editKind, setEditKind] = useState('issue');
  const [editText, setEditText] = useState('');

  // Animation Player state (persisted)
  const [isPlaying, setIsPlaying] = useState(true);
  const [fps, setFps] = usePersistedState('sprite_studio_anim_fps', 8);
  const [frameIdx, setFrameIdx] = useState(0);
  const [onionSkin, setOnionSkin] = usePersistedState('sprite_studio_anim_onion', false);
  const [sheetRow, setSheetRow] = usePersistedState('sprite_studio_anim_row', 0);
  const [animFrames, setAnimFrames] = useState([]);

  const animCanvas1xRef = useRef(null);
  const animCanvas8xRef = useRef(null);

  // Build animation frames from selected asset (Spritesheet row, Strip, or sibling frames/*.png)
  useEffect(() => {
    let cancelled = false;
    setFrameIdx(0);

    if (!primary) {
      setAnimFrames([]);
      return;
    }

    const buildFrames = async () => {
      // Case 1: Synthesized Frame Sequence (from .../frames/)
      if (primary.category === 'sequence' && Array.isArray(primary.frames)) {
        const loaded = await Promise.all(
          primary.frames.map(async (s) => {
            const res = await loadImageElement(s.url, s.relPath);
            return { label: s.name, img: res.img, sx: 0, sy: 0, sw: res.width, sh: res.height };
          })
        );
        if (!cancelled) setAnimFrames(loaded);
        return;
      }

      // Case 2: Sibling frames in .../frames/
      if (primary.category === 'frame') {
        const siblings = allAssets
          .filter((a) => a.group === primary.group && a.ext === 'png')
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        const loaded = await Promise.all(
          siblings.map(async (s) => {
            const res = await loadImageElement(s.url, s.relPath);
            return { label: s.name, img: res.img, sx: 0, sy: 0, sw: res.width, sh: res.height };
          })
        );
        if (!cancelled) setAnimFrames(loaded);
        return;
      }

      // Case 2: Strip or Spritesheet
      const { img, width, height, imageData } = await loadImageElement(primary.url, primary.relPath);
      const grid = getGridSpec(width, height, primary.category);
      const cellSize = grid.cellSize;
      if (grid.isStrip || grid.isSheet) {
        const cols = width / cellSize;
        const rows = height / cellSize;
        const targetRow = Math.min(sheetRow, rows - 1);
        const rgba = imageData.data;
        const startY = targetRow * cellSize;

        // Check non-empty cells directly from cached RGBA buffer (avoids Canvas2D readback warnings)
        const frames = [];
        for (let c = 0; c < cols; c++) {
          const startX = c * cellSize;
          let hasOpaque = false;
          for (let y = 0; y < cellSize && !hasOpaque; y++) {
            const rowOffset = (startY + y) * width + startX;
            for (let x = 0; x < cellSize; x++) {
              if (rgba[(rowOffset + x) * 4 + 3] > 0) {
                hasOpaque = true;
                break;
              }
            }
          }
          if (hasOpaque) {
            frames.push({
              label: `r${targetRow}_c${c}`,
              img,
              sx: startX,
              sy: startY,
              sw: cellSize,
              sh: cellSize,
            });
          }
        }
        if (!cancelled) setAnimFrames(frames);
        return;
      }

      // Case 3: Master single frame -> check if character folder has Idle/Run/Attack/Death strips
      if (!cancelled) {
        setAnimFrames([{ label: primary.name, img, sx: 0, sy: 0, sw: width, sh: height }]);
      }
    };

    buildFrames().catch(() => {
      if (!cancelled) setAnimFrames([]);
    });

    return () => {
      cancelled = true;
    };
  }, [primary, allAssets, sheetRow]);

  // Playback timer (only active while Animation tab is open)
  useEffect(() => {
    if (activeTab !== 'animate' || !isPlaying || animFrames.length <= 1) return;
    const ms = Math.max(40, Math.round(1000 / fps));
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % animFrames.length);
    }, ms);
    return () => clearInterval(id);
  }, [activeTab, isPlaying, fps, animFrames.length]);

  // Draw current animation frame to 1x and 8x preview canvases
  useEffect(() => {
    if (animFrames.length === 0) return;
    const f = animFrames[frameIdx % animFrames.length];
    if (!f) return;
    const prevF =
      onionSkin && animFrames.length > 1
        ? animFrames[(frameIdx - 1 + animFrames.length) % animFrames.length]
        : null;

    for (const [ref, scale] of [
      [animCanvas1xRef, 1],
      [animCanvas8xRef, 6],
    ]) {
      const canvas = ref.current;
      if (!canvas) continue;
      canvas.width = f.sw * scale;
      canvas.height = f.sh * scale;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (prevF) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.drawImage(
          prevF.img,
          prevF.sx,
          prevF.sy,
          prevF.sw,
          prevF.sh,
          0,
          0,
          canvas.width,
          canvas.height
        );
        ctx.restore();
      }

      ctx.drawImage(
        f.img,
        f.sx,
        f.sy,
        f.sw,
        f.sh,
        0,
        0,
        canvas.width,
        canvas.height
      );
    }
  }, [animFrames, frameIdx, onionSkin]);

  const sheetRowsCount = useMemo(() => {
    if (!primaryAudit) return 1;
    const cs = primaryAudit.cellSize || 32;
    if (primaryAudit.height % cs !== 0) return 1;
    return Math.max(1, primaryAudit.height / cs);
  }, [primaryAudit]);

  const selectedNotes = useMemo(() => {
    if (selectedAssets.length === 0) return [];
    return notes.filter((n) => selectedIdSet.has(n.assetId));
  }, [notes, selectedAssets.length, selectedIdSet]);

  // Group identical (kind + text) notes when multiple images are selected so user can edit/delete in 1 shot
  const groupedSelectedNotes = useMemo(() => {
    if (selectedAssets.length <= 1) {
      return selectedNotes.map((n) => ({
        key: n.id,
        ids: [n.id],
        kind: n.kind,
        text: n.text,
        x: n.x,
        y: n.y,
        assetNames: [n.assetId.split('/').pop()],
      }));
    }
    const map = new Map();
    for (const n of selectedNotes) {
      const k = `${n.kind}::${n.text}`;
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          ids: [],
          kind: n.kind,
          text: n.text,
          x: n.x,
          y: n.y,
          assetNames: [],
        });
      }
      const entry = map.get(k);
      entry.ids.push(n.id);
      entry.assetNames.push(n.assetId.split('/').pop());
    }
    return Array.from(map.values());
  }, [selectedNotes, selectedAssets.length]);

  const handleCopyPath = () => {
    if (!primary) return;
    navigator.clipboard?.writeText(primary.relPath);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 1200);
  };

  const handleSubmitNote = (e) => {
    e.preventDefault();
    if (selectedAssets.length === 0 || !noteText.trim()) return;
    onAddNote({
      assetId: primary.id,
      assetIds: selectedAssets.map((a) => a.id),
      kind: noteKind,
      text: noteText.trim(),
      x: selectedAssets.length === 1 && pendingPin?.assetId === primary.id ? pendingPin.x : null,
      y: selectedAssets.length === 1 && pendingPin?.assetId === primary.id ? pendingPin.y : null,
    });
    setNoteText('');
    onClearPendingPin();
  };

  const startEditGroup = (grp) => {
    setEditingGroupKey(grp.key);
    setEditKind(grp.kind);
    setEditText(grp.text);
  };

  const handleSaveEdit = (grp) => {
    if (!editText.trim()) return;
    onUpdateNotes(grp.ids, { kind: editKind, text: editText.trim() });
    setEditingGroupKey(null);
  };

  return (
    <aside className="absolute md:static inset-y-0 right-0 w-76 sm:w-84 bg-[var(--bg-panel)] border-l border-[var(--border-main)] flex flex-col shrink-0 h-full select-none z-20 shadow-xl md:shadow-none">
      {/* Tabs */}
      <div className="flex border-b border-[var(--border-main)] bg-[var(--bg-panel-tab)]">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`flex-1 py-2 text-[11px] font-medium border-b-2 transition-colors ${
              activeTab === t.id
                ? 'border-[#0d99ff] text-[var(--text-main)] bg-[var(--bg-panel)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            {t.label}
            {t.id === 'notes' && selectedNotes.length > 0 ? ` (${selectedNotes.length})` : ''}
          </button>
        ))}
      </div>

      {/* Multi-selection shortcut banner */}
      {selectedAssets.length >= 2 && (
        <div className="p-2 bg-[#0d99ff]/15 border-b border-[#0d99ff]/30 flex items-center justify-between gap-2">
          <span className="text-[11px] text-sky-700 dark:text-[#7cc4ff]">
            Đang chọn {selectedAssets.length} ảnh
          </span>
          <button
            type="button"
            onClick={onOpenCompare}
            className="px-2 py-1 rounded bg-[#0d99ff] hover:bg-[#0082dc] text-white text-[11px] font-medium flex items-center gap-1"
          >
            <Columns2 className="w-3 h-3" />
            <span>Mở đối chiếu</span>
          </button>
        </div>
      )}

      {!primary ? (
        <div className="flex-1 flex flex-col items-center justify-center p-5 text-center text-xs text-[var(--text-dim)] gap-2">
          <p className="font-medium text-[var(--text-main)]">Chưa chọn sprite nào</p>
          <p className="text-[11px] leading-relaxed">
            Click vào một ảnh trên khung Figma hoặc danh sách Layers bên trái để xem đánh giá điểm
            tốt / chưa tốt, bảng màu và phát animation.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
          {/* Selected Asset Header */}
          <div className="bg-[var(--bg-panel-alt)] border border-[var(--border-sub)] rounded p-2 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-[var(--text-main)] truncate">{primary.name}</h3>
                <p className="text-[10px] text-[var(--text-dim)] truncate" title={primary.relPath}>
                  {primary.relPath}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyPath}
                title="Copy đường dẫn"
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0"
              >
                {copiedPath ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            {primaryAudit && (
              <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[var(--border-sub)] text-[10px]">
                <div>
                  <span className="text-[var(--text-dim)] block">Kích thước</span>
                  <span className="font-mono text-[var(--text-main)]">
                    {primaryAudit.width}x{primaryAudit.height}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--text-dim)] block">Số màu</span>
                  <span className="font-mono text-[var(--text-main)]">{primaryAudit.colorCount}</span>
                </div>
                <div>
                  <span className="text-[var(--text-dim)] block">Ground Y</span>
                  <span className="font-mono text-[var(--text-main)]">
                    {primaryAudit.whole?.bbox ? primaryAudit.whole.bbox.groundY : '-'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* TAB 1: INSPECT & QA */}
          {activeTab === 'inspect' && primaryAudit && (
            <div className="space-y-3">
              {/* Issues (Chưa tốt) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--text-main)]">
                    Điểm chưa tốt / Cần kiểm tra ({primaryAudit.issues.length})
                  </span>
                  {primaryAudit.issues.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAuditOverlay((v) => !v)}
                      className={`text-[10px] px-1.5 py-0.5 rounded border ${
                        showAuditOverlay
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40'
                          : 'bg-[var(--bg-panel-alt)] text-[var(--text-muted)] border-[var(--border-main)]'
                      }`}
                    >
                      {showAuditOverlay ? 'Đang highlight' : 'Soi lên ảnh'}
                    </button>
                  )}
                </div>

                {primaryAudit.issues.length === 0 ? (
                  <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Không phát hiện lỗi kỹ thuật pixel tự động.</span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {primaryAudit.issues.map((issue, i) => {
                      const Icon =
                        issue.severity === 'error'
                          ? AlertCircle
                          : issue.severity === 'warn'
                            ? AlertTriangle
                            : Info;
                      const style =
                        issue.severity === 'error'
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
                          : issue.severity === 'warn'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                            : 'bg-sky-500/10 border-sky-500/30 text-sky-800 dark:text-sky-200';
                      return (
                        <div key={i} className={`p-2 rounded border text-[11px] space-y-1 ${style}`}>
                          <div className="flex items-start gap-1.5 font-medium">
                            <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{issue.title}</span>
                          </div>
                          <p className="text-[10px] opacity-85 pl-5 leading-snug">{issue.detail}</p>
                          {primary.ext === 'png' &&
                            issue.type === 'stray' && (
                              <div className="pl-5 pt-0.5 flex flex-wrap gap-1.5">
                                {issue.coords?.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => onSelectIssuePixels(primary.id, issue.coords)}
                                    className="px-1.5 py-0.5 rounded bg-[var(--bg-panel)] border border-[var(--border-main)] text-[var(--text-main)] text-[10px] hover:bg-[var(--bg-hover)]"
                                  >
                                    Chọn {issue.coords.length} pixel lỗi
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onAutoFixIssue(primary.id, issue.type)}
                                  className="px-1.5 py-0.5 rounded bg-[#0d99ff] hover:bg-[#0082dc] text-white text-[10px] font-medium"
                                >
                                  Xóa pixel rác
                                </button>
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Goods (Điểm tốt) */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-[var(--text-main)] block">
                  Điểm tốt đạt chuẩn ({primaryAudit.goods.length})
                </span>
                <div className="space-y-1">
                  {primaryAudit.goods.map((g, i) => (
                    <div
                      key={i}
                      className="px-2 py-1.5 rounded bg-[var(--bg-panel-alt)] border border-[var(--border-sub)] text-[11px] text-[var(--text-sub)] flex items-start gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{g}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Palette & Luminance Value Strip */}
              {primaryAudit.palette.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-[var(--border-sub)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--text-main)]">
                      Bảng màu &amp; Sắc độ ({primaryAudit.palette.length})
                    </span>
                    <div className="flex items-center gap-2">
                      {primary?.ext === 'png' && onSaveSpritePalette && (
                        <button
                          type="button"
                          onClick={() => onSaveSpritePalette(primary.id)}
                          className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                        >
                          + Lưu bảng màu
                        </button>
                      )}
                      {highlightedColorHex && (
                        <button
                          type="button"
                          onClick={() => setHighlightedColorHex(null)}
                          className="text-[10px] text-sky-600 dark:text-[#60b8ff] hover:underline"
                        >
                          Bỏ lọc màu
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Grayscale Value Distribution Bar */}
                  <div className="h-3 rounded overflow-hidden flex border border-[var(--border-main)]">
                    {[...primaryAudit.palette]
                      .sort((a, b) => a.luminance - b.luminance)
                      .map((c) => (
                        <div
                          key={`lum-${c.hex}`}
                          title={`${c.hex} | Độ sáng L=${c.luminance}`}
                          style={{
                            backgroundColor: grayscaleMode
                              ? `rgb(${c.luminance},${c.luminance},${c.luminance})`
                              : c.hex,
                            flex: 1,
                          }}
                        />
                      ))}
                  </div>

                  <div className="grid grid-cols-2 gap-1 max-h-48 overflow-y-auto pr-0.5">
                    {primaryAudit.palette.map((c) => {
                      const active = highlightedColorHex === c.hex;
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          title={`Click để soi vị trí & chọn màu vẽ ${c.hex}`}
                          onClick={() => {
                            setHighlightedColorHex(active ? null : c.hex);
                            setBrushColor?.(c.hex);
                            onSaveColor?.(c.hex, true);
                          }}
                          className={`flex items-center justify-between px-1.5 py-1 rounded border text-[10px] font-mono transition-colors ${
                            active
                              ? 'bg-[#0d99ff]/20 border-[#0d99ff] text-[var(--text-main)]'
                              : 'bg-[var(--bg-panel-alt)] border-[var(--border-sub)] text-[var(--text-sub)] hover:border-[var(--text-muted)]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <span
                              className="w-3 h-3 rounded-sm border border-[var(--border-main)] shrink-0"
                              style={{ backgroundColor: c.hex }}
                            />
                            <span>{c.hex}</span>
                          </span>
                          <span className="text-[var(--text-dim)]">
                            {c.count}px L{c.luminance}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ANIMATION PLAYER */}
          {activeTab === 'animate' && (
            <div className="space-y-3">
              {animFrames.length === 0 ? (
                <div className="p-3 rounded bg-[var(--bg-panel-alt)] border border-[var(--border-sub)] text-[11px] text-[var(--text-muted)]">
                  Ảnh hiện tại không phải chuỗi frame 32x32. Hãy chọn file `_strip.png`,
                  `_Spritesheet.png` hoặc file trong `frames/` để phát animation.
                </div>
              ) : (
                <>
                  {/* Dual 1x + 6x Viewport */}
                  <div className={`${bgSurfaceClass} border border-[var(--border-main)] rounded p-3 flex items-center justify-around`}>
                    <div className="flex flex-col items-center gap-1">
                      <canvas
                        ref={animCanvas1xRef}
                        className="pixelated border border-[#444]/50"
                        style={{ filter: grayscaleMode ? 'grayscale(100%)' : 'none' }}
                      />
                      <span className="text-[10px] text-white bg-black/50 px-1 rounded">1x thực tế</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <canvas
                        ref={animCanvas8xRef}
                        className="pixelated border border-[#0d99ff]/40"
                        style={{ filter: grayscaleMode ? 'grayscale(100%)' : 'none' }}
                      />
                      <span className="text-[10px] text-white bg-black/50 px-1 rounded">
                        6x ({animFrames[frameIdx % animFrames.length]?.label})
                      </span>
                    </div>
                  </div>

                  {/* Sheet Row Selector */}
                  {sheetRowsCount > 1 && (
                    <div className="flex items-center justify-between gap-2 bg-[var(--bg-panel-alt)] p-1.5 rounded border border-[var(--border-sub)]">
                      <span className="text-[11px] text-[var(--text-muted)]">Hàng Sheet:</span>
                      <div className="flex flex-wrap gap-1">
                        {Array.from({ length: sheetRowsCount }).map((_, r) => {
                          const rowNames = ['Idle', 'Run', 'Attack', 'Death', 'Hurt', 'Skill'];
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setSheetRow(r)}
                              className={`px-1.5 py-0.5 rounded text-[10px] ${
                                sheetRow === r
                                  ? 'bg-[#0d99ff] text-white'
                                  : 'bg-[var(--bg-panel)] text-[var(--text-sub)] hover:bg-[var(--bg-hover)]'
                              }`}
                            >
                              {r + 1}:{rowNames[r] || `R${r + 1}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Playback Controls */}
                  <div className="flex items-center justify-between bg-[var(--bg-panel-alt)] p-2 rounded border border-[var(--border-sub)]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setFrameIdx((p) => (p - 1 + animFrames.length) % animFrames.length);
                        }}
                        className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-main)]"
                        title="Frame trước"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPlaying((v) => !v)}
                        className="p-1.5 rounded bg-[#0d99ff] hover:bg-[#0082dc] text-white"
                        title={isPlaying ? 'Tạm dừng' : 'Phát'}
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setFrameIdx((p) => (p + 1) % animFrames.length);
                        }}
                        className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-main)]"
                        title="Frame sau"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="text-[11px] font-mono text-[var(--text-main)]">
                      F{(frameIdx % animFrames.length) + 1}/{animFrames.length}
                    </span>

                    <button
                      type="button"
                      onClick={() => setOnionSkin((v) => !v)}
                      className={`px-1.5 py-1 rounded text-[10px] flex items-center gap-1 border ${
                        onionSkin
                          ? 'bg-[#0d99ff]/15 text-sky-700 dark:text-[#60b8ff] border-[#0d99ff]/50'
                          : 'text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)]'
                      }`}
                      title="Hiển thị bóng mờ frame trước để soi trượt chân"
                    >
                      <Layers className="w-3 h-3" />
                      <span>Onion</span>
                    </button>
                  </div>

                  {/* FPS Presets */}
                  <div className="flex items-center justify-between gap-1 bg-[var(--bg-panel-alt)] p-1.5 rounded border border-[var(--border-sub)]">
                    <span className="text-[10px] text-[var(--text-dim)]">FPS:</span>
                    <div className="flex gap-1">
                      {[5, 6, 8, 10, 12].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setFps(val)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                            fps === val
                              ? 'bg-[#0d99ff] text-white'
                              : 'bg-[var(--bg-panel)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                        >
                          {val}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: REVIEW NOTES (Single & Batch) */}
          {activeTab === 'notes' && (
            <div className="space-y-3">
              <form
                onSubmit={handleSubmitNote}
                className="bg-[var(--bg-panel-alt)] border border-[var(--border-sub)] rounded p-2 space-y-2"
              >
                {selectedAssets.length >= 2 && (
                  <div className="px-2 py-1 rounded bg-[#0d99ff]/15 border border-[#0d99ff]/30 text-[10px] text-sky-700 dark:text-[#7cc4ff]">
                    Ghi chú hàng loạt cho <strong>{selectedAssets.length} ảnh</strong> đang chọn:{' '}
                    <span className="opacity-85">
                      {selectedAssets.map((a) => a.name).join(', ')}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setNoteKind('issue')}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                        noteKind === 'issue'
                          ? 'bg-rose-500 text-white'
                          : 'bg-[var(--bg-panel)] text-[var(--text-muted)]'
                      }`}
                    >
                      Chưa tốt / Cần sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoteKind('good')}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                        noteKind === 'good'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[var(--bg-panel)] text-[var(--text-muted)]'
                      }`}
                    >
                      Điểm tốt
                    </button>
                  </div>
                  {selectedAssets.length === 1 && pendingPin && pendingPin.assetId === primary.id && (
                    <span className="text-[10px] font-mono text-sky-600 dark:text-[#60b8ff]">
                      @({pendingPin.x},{pendingPin.y})
                    </span>
                  )}
                </div>

                <textarea
                  rows={2}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder={
                    selectedAssets.length >= 2
                      ? `Nhập ghi chú áp dụng cho cả ${selectedAssets.length} ảnh...`
                      : 'Ghi chú điểm tốt hoặc vị trí cần chỉnh sửa...'
                  }
                  className="w-full bg-[var(--bg-input)] border border-[var(--border-main)] focus:border-[#0d99ff] rounded p-1.5 text-xs text-[var(--text-main)] placeholder-[var(--text-dim)] outline-none resize-none"
                />

                {/* Quick tags */}
                <div className="flex flex-wrap gap-1">
                  {QUICK_NOTE_PRESETS.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setNoteKind(p.kind);
                        setNoteText(p.text);
                      }}
                      className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)] border border-[var(--border-sub)] text-[var(--text-sub)] text-left truncate max-w-full"
                    >
                      + {p.text}
                    </button>
                  ))}
                </div>

                <div className="flex justify-end gap-1.5">
                  {pendingPin && (
                    <button
                      type="button"
                      onClick={onClearPendingPin}
                      className="px-2 py-1 rounded text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    >
                      Bỏ ghim
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!noteText.trim()}
                    className="px-2.5 py-1 rounded bg-[#0d99ff] hover:bg-[#0082dc] disabled:opacity-40 text-white text-[11px] font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>
                      {selectedAssets.length >= 2
                        ? `Lưu cho ${selectedAssets.length} ảnh`
                        : 'Lưu ghi chú'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Notes for selected sprite(s) */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-[var(--text-main)] block">
                  {selectedAssets.length >= 2
                    ? `Ghi chú của ${selectedAssets.length} ảnh đang chọn (${selectedNotes.length})`
                    : `Ghi chú của ảnh này (${selectedNotes.length})`}
                </span>
                {groupedSelectedNotes.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-dim)]">
                    Chưa có ghi chú. Dùng công cụ Pin (C) hoặc chọn nhiều ảnh rồi lưu ghi chú hàng loạt.
                  </p>
                ) : (
                  groupedSelectedNotes.map((grp) => {
                    const isEditing = editingGroupKey === grp.key;
                    return (
                      <div
                        key={grp.key}
                        className={`p-2 rounded border text-[11px] space-y-1.5 ${
                          grp.kind === 'good'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => setEditKind('issue')}
                                className={`px-1.5 py-0.5 rounded text-[10px] ${
                                  editKind === 'issue'
                                    ? 'bg-rose-500 text-white'
                                    : 'bg-[var(--bg-panel)] text-[var(--text-muted)]'
                                }`}
                              >
                                Cần sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditKind('good')}
                                className={`px-1.5 py-0.5 rounded text-[10px] ${
                                  editKind === 'good'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-[var(--bg-panel)] text-[var(--text-muted)]'
                                }`}
                              >
                                Điểm tốt
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              className="w-full bg-[var(--bg-input)] border border-[var(--border-main)] rounded p-1 text-xs text-[var(--text-main)] outline-none resize-none"
                            />
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingGroupKey(null)}
                                className="px-2 py-0.5 rounded text-[10px] text-[var(--text-muted)] hover:text-[var(--text-main)]"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(grp)}
                                className="px-2 py-0.5 rounded text-[10px] bg-[#0d99ff] text-white font-medium"
                              >
                                {grp.ids.length > 1 ? `Cập nhật ${grp.ids.length} ghi chú` : 'Lưu'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                                <span>{grp.kind === 'good' ? 'Điểm tốt' : 'Cần sửa'}</span>
                                {typeof grp.x === 'number' && grp.ids.length === 1 && (
                                  <span className="font-mono opacity-80">
                                    ({grp.x}, {grp.y})
                                  </span>
                                )}
                                {selectedAssets.length >= 2 && (
                                  <span className="font-normal opacity-80 truncate">
                                    [{grp.assetNames.join(', ')}]
                                  </span>
                                )}
                              </div>
                              <p className="text-[var(--text-main)] break-words">{grp.text}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditGroup(grp)}
                                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                                title={grp.ids.length > 1 ? `Sửa đồng loạt ${grp.ids.length} ghi chú` : 'Sửa ghi chú'}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteNote(grp.ids)}
                                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                                title={grp.ids.length > 1 ? `Xóa ${grp.ids.length} ghi chú` : 'Xóa ghi chú'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Project-wide recent notes */}
              {notes.length > selectedNotes.length && (
                <div className="pt-2 border-t border-[var(--border-sub)] space-y-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] block">
                    Tất cả ghi chú trong dự án ({notes.length})
                  </span>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {notes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => onSelectAsset(n.assetId, false)}
                        className="w-full text-left p-1.5 rounded bg-[var(--bg-panel-alt)] hover:bg-[var(--bg-hover)] border border-[var(--border-sub)] text-[10px] flex items-center justify-between gap-2"
                      >
                        <span className="truncate text-[var(--text-sub)]">
                          <strong
                            className={
                              n.kind === 'good'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }
                          >
                            [{n.kind === 'good' ? 'Tốt' : 'Sửa'}]
                          </strong>{' '}
                          {n.assetId.split('/').pop()}: {n.text}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
