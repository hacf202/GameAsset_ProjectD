import {
  MousePointer,
  Hand,
  Pipette,
  Ruler,
  MessageSquarePlus,
  Pencil,
  Eraser,
  BoxSelect,
  Undo2,
  Save,
  Grid3X3,
  Crosshair,
  Contrast,
  AlertTriangle,
  RefreshCw,
  LayoutGrid,
  Maximize2,
  Columns2,
  Download,
  PanelLeft,
  PanelRight,
  Sun,
  Moon,
  Focus,
  ImageOff,
  Play,
  Layers,
  Layers2,
  Grid2X2,
  ShieldCheck,
} from 'lucide-react';

const TOOLS = [
  { id: 'select', label: 'Chọn & Di chuyển (V)', icon: MousePointer, shortcut: 'V' },
  { id: 'pan', label: 'Kéo vùng làm việc (H)', icon: Hand, shortcut: 'H' },
  {
    id: 'pencil',
    label: 'Bút vẽ 1px (B) — Giữ Alt+Click, nhấn Q hoặc Chuột phải để hút màu nhanh',
    icon: Pencil,
    shortcut: 'B',
  },
  { id: 'eraser', label: 'Tẩy 1px (E)', icon: Eraser, shortcut: 'E' },
  { id: 'pixelSelect', label: 'Chọn vùng pixel (P)', icon: BoxSelect, shortcut: 'P' },
  { id: 'eyedropper', label: 'Soi & hút màu pixel (I)', icon: Pipette, shortcut: 'I' },
  { id: 'measure', label: 'Đo khoảng cách pixel (M)', icon: Ruler, shortcut: 'M' },
  { id: 'pin', label: 'Ghim nhận xét tại pixel (C)', icon: MessageSquarePlus, shortcut: 'C' },
];

const BG_MODES = [
  { id: 'checker-dark', label: 'Nền: Caro tối' },
  { id: 'checker-light', label: 'Nền: Caro sáng' },
  { id: 'solid-dark', label: 'Nền: Đen #111' },
  { id: 'solid-slate', label: 'Nền: Xám #3A3A40' },
  { id: 'solid-light', label: 'Nền: Trắng #F4F4F5' },
];

const WORKSPACE_MODES = [
  { id: 'gallery', label: 'Thư viện', icon: Grid2X2, title: 'Xem thư viện nhân vật gom nhóm & phân trang' },
  { id: 'canvas', label: 'Canvas', icon: Layers, title: 'Soi & chỉnh sửa pixel tập trung theo bộ' },
  { id: 'playtest', label: 'Giả lập', icon: Play, title: 'Điều khiển & chạy thử animation (Đi, Đánh, Chết)' },
];

export default function TopToolbar({
  workspaceMode,
  setWorkspaceMode,
  theme,
  onToggleTheme,
  activeTool,
  setActiveTool,
  brushColor,
  setBrushColor,
  canUndo,
  onUndo,
  dirtyCount,
  isSaving,
  onSaveAll,
  zoom,
  onSetZoom,
  onZoomToFit,
  onAutoArrange,
  onRefreshAssets,
  onAuditAll,
  isAuditingAll,
  isRefreshing,
  showPixelGrid,
  setShowPixelGrid,
  showCellGuides,
  setShowCellGuides,
  showOnionSkin,
  setShowOnionSkin,
  grayscaleMode,
  setGrayscaleMode,
  showAuditOverlay,
  setShowAuditOverlay,
  focusPackOnly,
  onToggleFocusPack,
  hideLargePreviews,
  onToggleHideLargePreviews,
  bgMode,
  setBgMode,
  selectedCount,
  onOpenCompare,
  onExportReport,
  leftOpen,
  setLeftOpen,
  rightOpen,
  setRightOpen,
  totalFamilies,
  issueAssetCount,
}) {
  const isCanvas = workspaceMode === 'canvas';

  return (
    <header className="h-11 bg-[var(--bg-toolbar)] border-b border-[var(--border-main)] flex items-center justify-between px-1.5 sm:px-3 gap-1 sm:gap-2 shrink-0 z-30">
      {/* Left: Panel Toggle, Mode Switcher & Canvas Tools */}
      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
        <button
          type="button"
          onClick={() => setLeftOpen((v) => !v)}
          title="Ẩn/Hiện danh sách Nhân vật & Nhóm"
          className={`p-1.5 rounded text-xs transition-colors ${
            leftOpen
              ? 'bg-[var(--bg-active)] text-[var(--text-main)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        {/* Primary 3-Mode Workspace Switcher */}
        <div className="flex items-center bg-[var(--bg-panel-alt)] rounded p-0.5 border border-[var(--border-main)] shrink-0">
          {WORKSPACE_MODES.map((m) => {
            const Icon = m.icon;
            const active = workspaceMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setWorkspaceMode(m.id)}
                title={m.title}
                className={`px-2 py-1 rounded flex items-center gap-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#0d99ff] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Canvas-only Drawing Tools */}
        {isCanvas && (
          <>
            <div className="flex items-center bg-[var(--bg-panel-alt)] rounded p-0.5 border border-[var(--border-main)]">
              {TOOLS.map((t) => {
                const Icon = t.icon;
                const active = activeTool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setActiveTool(t.id);
                    }}
                    title={t.label}
                    className={`p-1 sm:px-1.5 sm:py-1 rounded flex items-center gap-1 text-xs transition-colors outline-none focus:outline-none ${
                      active
                        ? 'bg-[#0d99ff] text-white'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden 2xl:inline text-[10px] font-medium">{t.shortcut}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 bg-[var(--bg-panel-alt)] border border-[var(--border-main)] rounded px-1 py-0.5">
              <label
                title={`Màu vẽ hiện tại: ${brushColor}`}
                className="flex items-center gap-1 cursor-pointer"
              >
                <input
                  type="color"
                  value={brushColor}
                  onChange={(e) => setBrushColor(e.target.value.toUpperCase())}
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer rounded-sm"
                />
              </label>
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Hoàn tác chỉnh sửa pixel (Ctrl+Z)"
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}

        {/* Always show Save button whenever there are unsaved pixel edits */}
        {dirtyCount > 0 && (
          <button
            type="button"
            onClick={onSaveAll}
            disabled={isSaving}
            title="Lưu tất cả ảnh PNG đã chỉnh sửa xuống ổ đĩa (Ctrl+S)"
            className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium flex items-center gap-1 transition-colors shrink-0"
          >
            <Save className="w-3 h-3" />
            <span>{isSaving ? 'Đang lưu...' : `Lưu PNG (${dirtyCount})`}</span>
          </button>
        )}
      </div>

      {/* Center: Canvas View Overlays (shown in Canvas mode) */}
      {isCanvas ? (
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setShowPixelGrid((v) => !v)}
            title="Lưới 1px (')"
            className={`px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              showPixelGrid
                ? 'bg-[#0d99ff]/15 text-sky-700 dark:text-[#60b8ff] border-[#0d99ff]/50'
                : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)]'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Grid</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCellGuides((v) => !v)}
            title="Khung 32x32 & Neo Ground Y=29 (;)"
            className={`px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              showCellGuides
                ? 'bg-[#0d99ff]/15 text-sky-700 dark:text-[#60b8ff] border-[#0d99ff]/50'
                : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Y=29</span>
          </button>

          <button
            type="button"
            onClick={() => setShowOnionSkin((v) => !v)}
            title="Onion Skin: Hiện bóng mờ frame trước (xanh) / sau (vàng) trên strip (O)"
            className={`px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              showOnionSkin
                ? 'bg-[#0d99ff]/15 text-sky-700 dark:text-[#60b8ff] border-[#0d99ff]/50'
                : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)]'
            }`}
          >
            <Layers2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Onion</span>
          </button>

          <button
            type="button"
            onClick={() => setGrayscaleMode((v) => !v)}
            title="Chế độ Grayscale (G)"
            className={`px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              grayscaleMode
                ? 'bg-amber-500/20 text-amber-700 dark:text-[#fbbf24] border-amber-500/50'
                : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)]'
            }`}
          >
            <Contrast className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowAuditOverlay((v) => !v)}
            title="Highlight điểm lỗi pixel trực tiếp trên ảnh"
            className={`px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              showAuditOverlay
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/50'
                : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleFocusPack}
            title={
              focusPackOnly
                ? 'Đang bật chế độ Tập trung 1 Bộ (click để xem nhiều bộ)'
                : 'Bật chế độ Tập trung 1 Bộ để mượt tối đa'
            }
            className={`px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              focusPackOnly
                ? 'bg-[#0d99ff]/20 text-sky-700 dark:text-[#60b8ff] border-[#0d99ff]/60'
                : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)]'
            }`}
          >
            <Focus className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{focusPackOnly ? '1 Bộ' : 'Tất cả'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleHideLargePreviews}
            title="Ẩn ảnh preview cỡ lớn khỏi Canvas để gọn hơn"
            className={`px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
              hideLargePreviews
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/50'
                : 'text-[var(--text-muted)] border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)]'
            }`}
          >
            <ImageOff className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Ẩn Preview</span>
          </button>

          <select
            value={bgMode}
            onChange={(e) => setBgMode(e.target.value)}
            title="Đổi nền kiểm tra Alpha"
            className="hidden lg:block bg-[var(--bg-input)] text-[var(--text-main)] text-[11px] border border-[var(--border-main)] rounded px-1.5 py-1 outline-none focus:border-[#0d99ff]"
          >
            {BG_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="hidden md:flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <span>{totalFamilies} bộ nhân vật</span>
          {issueAssetCount > 0 && (
            <span className="text-amber-500 font-mono">{issueAssetCount} cảnh báo QA</span>
          )}
        </div>
      )}

      {/* Right: Compare, Zoom, QA Scan, Theme, Refresh, Export */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {isCanvas && selectedCount >= 2 && (
          <button
            type="button"
            onClick={onOpenCompare}
            className="px-2 py-1 rounded bg-[#0d99ff] hover:bg-[#0082dc] text-white text-[11px] font-medium flex items-center gap-1 transition-colors"
            title="Đối chiếu trực quan các ảnh đang chọn"
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">So sánh ({selectedCount})</span>
          </button>
        )}

        {isCanvas && (
          <div className="hidden sm:flex items-center bg-[var(--bg-input)] border border-[var(--border-main)] rounded px-1 py-0.5 gap-0.5">
            <button
              type="button"
              onClick={onZoomToFit}
              title="Thu phóng vừa khung nhìn (0)"
              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] rounded hover:bg-[var(--bg-hover)]"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <select
              value={Math.round(zoom * 100)}
              onChange={(e) => onSetZoom(Number(e.target.value) / 100)}
              className="bg-transparent text-[11px] text-[var(--text-main)] font-mono outline-none px-1 cursor-pointer"
            >
              {[25, 50, 100, 200, 400, 800, 1200, 1600, 2400, 3200].map((pct) => (
                <option key={pct} value={pct} className="bg-[var(--bg-panel)] text-[var(--text-main)]">
                  {pct}%
                </option>
              ))}
              {![25, 50, 100, 200, 400, 800, 1200, 1600, 2400, 3200].includes(Math.round(zoom * 100)) && (
                <option value={Math.round(zoom * 100)} className="bg-[var(--bg-panel)] text-[var(--text-main)]">
                  {Math.round(zoom * 100)}%
                </option>
              )}
            </select>
            <button
              type="button"
              onClick={() => onAutoArrange()}
              title="Sắp xếp lại bố cục Canvas"
              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] rounded hover:bg-[var(--bg-hover)]"
            >
              <LayoutGrid className="w-3 h-3" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onAuditAll}
          disabled={isAuditingAll}
          title="Chạy quét QA kiểm tra lỗi pixel cho toàn bộ workspace (On-Demand)"
          className="hidden lg:flex items-center gap-1 px-1.5 py-1 rounded border border-[var(--border-main)] bg-[var(--bg-panel-alt)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] text-[11px] font-medium disabled:opacity-50"
        >
          <ShieldCheck className={`w-3.5 h-3.5 text-emerald-500 ${isAuditingAll ? 'animate-pulse' : ''}`} />
          <span>{isAuditingAll ? 'Đang quét...' : 'Quét QA'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Chuyển sang Light Mode' : 'Chuyển sang Dark Mode'}
          className="px-1.5 py-1 rounded border border-[var(--border-main)] bg-[var(--bg-panel-alt)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] text-[11px] font-medium flex items-center gap-1 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-sky-600" />}
        </button>

        <button
          type="button"
          onClick={onRefreshAssets}
          disabled={isRefreshing}
          title="Quét lại file PNG mới nhất từ ổ đĩa"
          className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>

        <button
          type="button"
          onClick={onExportReport}
          title="Xuất báo cáo QA ra file sprite-qa-report.md"
          className="px-2 py-1 rounded bg-[var(--bg-panel-alt)] hover:bg-[var(--bg-hover)] border border-[var(--border-main)] text-[11px] font-medium text-[var(--text-main)] flex items-center gap-1 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Xuất QA</span>
        </button>

        {isCanvas && (
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            title="Ẩn/Hiện bảng Kiểm định & Ghi chú"
            className={`p-1.5 rounded text-xs transition-colors ${
              rightOpen
                ? 'bg-[var(--bg-active)] text-[var(--text-main)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
}
