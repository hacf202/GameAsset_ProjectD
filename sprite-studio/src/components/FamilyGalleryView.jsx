import { memo, useEffect, useMemo, useState } from 'react';
import {
  Search,
  X,
  Plus,
  Trash2,
  Layers,
  Play,
  FolderPlus,
  ChevronLeft,
  ChevronRight,
  Tag,
  Check,
} from 'lucide-react';
import { useDebouncedValue } from '../utils/debounce';

const PAGE_SIZE = 12;

const GROUP_COLORS = ['#0d99ff', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

/**
 * Pure GPU-composited CSS sprite thumbnail (zero <canvas>, zero JS decode overhead!).
 * Crops the exact first cell (Idle_01) for strips & spritesheets cleanly.
 */
const SpriteThumb = memo(function SpriteThumb({ asset, size = 56 }) {
  if (!asset?.url) return <div style={{ width: size, height: size }} className="shrink-0" />;

  const w = asset.width || 32;
  const h = asset.height || 32;
  const isHorizontalStrip = asset.category === 'strip' && h > 0 && h <= 48 && w >= h * 2;
  const isSheet = asset.category === 'spritesheet' && w >= 64 && h >= 64;

  let backgroundSize = 'contain';
  let backgroundPosition = 'center';
  if (isHorizontalStrip) {
    backgroundSize = 'auto 100%';
    backgroundPosition = '0 0';
  } else if (isSheet) {
    backgroundSize = `${Math.round((w / 32) * 100)}% ${Math.round((h / 32) * 100)}%`;
    backgroundPosition = '0 0';
  }

  return (
    <div
      className="shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${asset.url}")`,
        backgroundSize,
        backgroundPosition,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
});

const FamilyCard = memo(function FamilyCard({
  family,
  isActive,
  customGroups,
  onOpenCanvas,
  onOpenPlayground,
  onToggleFamilyGroup,
}) {
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);

  const assignedGroups = useMemo(
    () => customGroups.filter((g) => (g.members || []).includes(family.id)),
    [customGroups, family.id]
  );

  return (
    <div
      className={`rounded-lg border transition-colors flex flex-col bg-[var(--bg-panel)] ${
        isActive
          ? 'border-[#0d99ff] ring-1 ring-[#0d99ff]/40'
          : 'border-[var(--border-main)] hover:border-[#0d99ff]/50'
      }`}
    >
      {/* Visual Sprite Preview Stage (shows T1 | T2 | T3 side-by-side cleanly!) */}
      <div
        onClick={() => onOpenCanvas(family.id, 'all')}
        className="relative h-24 sm:h-28 px-2 py-2 bg-[#967a48]/25 dark:bg-[#232735] border-b border-[var(--border-main)] rounded-t-lg flex items-center justify-center gap-2 cursor-pointer overflow-hidden group"
        title={`Mở ${family.name} trên Canvas`}
      >
        {family.tiers.slice(0, 3).map((t) => (
          <div key={t.tier} className="flex flex-col items-center gap-0.5">
            {t.thumbnailAsset ? (
              <SpriteThumb
                asset={t.thumbnailAsset}
                size={family.tiers.length > 1 ? 56 : 72}
              />
            ) : (
              <div className="w-12 h-12 rounded bg-[var(--bg-panel-alt)]" />
            )}
            {family.tiers.length > 1 && (
              <span className="text-[9px] font-mono text-[var(--text-dim)] leading-none">
                T{t.tier}
              </span>
            )}
          </div>
        ))}

        {/* Top-left Tier Badge */}
        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-tight ${
              family.hasFull3Tiers
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                : family.packType === 'roster'
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/35'
                  : 'bg-[var(--bg-panel)]/90 text-[var(--text-muted)] border border-[var(--border-main)]'
            }`}
          >
            {family.hasFull3Tiers
              ? '3 Tier'
              : family.tierCount > 1
                ? `${family.tierCount} Tier`
                : family.packType === 'roster'
                  ? 'Roster'
                  : 'Tier 1'}
          </span>
          {family.issueCount > 0 && (
            <span
              className={`px-1 py-0.5 rounded text-[9px] font-mono ${
                family.errorCount > 0
                  ? 'bg-rose-500/20 text-rose-400'
                  : 'bg-amber-500/20 text-amber-400'
              }`}
            >
              {family.issueCount} lỗi
            </span>
          )}
        </div>

        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[var(--bg-panel)]/85 text-[9px] font-mono text-[var(--text-dim)]">
          {family.totalAssets} file
        </span>
      </div>

      {/* Info & Actions */}
      <div className="p-2 flex flex-col gap-1.5 flex-1 justify-between">
        <div className="flex items-start justify-between gap-1">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[var(--text-main)] truncate" title={family.name}>
              {family.name}
            </h3>
            <p className="text-[10px] text-[var(--text-dim)] truncate font-mono">
              {family.id}
            </p>
          </div>

          {/* Group assign button */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setGroupMenuOpen((v) => !v)}
              title="Gán vào nhóm tùy chỉnh"
              className="p-1 rounded text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
            >
              <Tag className="w-3.5 h-3.5" />
            </button>
            {groupMenuOpen && (
              <div className="absolute right-0 mt-1 w-44 rounded-md border border-[var(--border-main)] bg-[var(--bg-panel)] shadow-xl p-1 z-30">
                <div className="text-[10px] font-medium text-[var(--text-muted)] px-1.5 py-1 border-b border-[var(--border-main)]">
                  Gán nhóm cho {family.name}
                </div>
                {customGroups.length === 0 ? (
                  <div className="text-[10px] text-[var(--text-dim)] px-1.5 py-1.5">
                    Chưa có nhóm tùy chỉnh.
                  </div>
                ) : (
                  <div className="py-1 space-y-0.5 max-h-40 overflow-y-auto">
                    {customGroups.map((g) => {
                      const inGroup = (g.members || []).includes(family.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => onToggleFamilyGroup(g.id, family.id)}
                          className="w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded text-[11px] text-[var(--text-main)] hover:bg-[var(--bg-hover)] text-left"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: g.color || '#0d99ff' }}
                            />
                            <span className="truncate">{g.name}</span>
                          </span>
                          {inGroup && <Check className="w-3 h-3 text-[#0d99ff] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Assigned custom group tags */}
        {assignedGroups.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {assignedGroups.map((g) => (
              <span
                key={g.id}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium bg-[var(--bg-panel-alt)] text-[var(--text-sub)] border border-[var(--border-main)]"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: g.color || '#0d99ff' }}
                />
                <span className="truncate max-w-[96px]">{g.name}</span>
              </span>
            ))}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={() => onOpenCanvas(family.id, 'all')}
            className="flex-1 px-2 py-1 rounded text-[11px] font-medium bg-[var(--bg-panel-alt)] hover:bg-[#0d99ff] hover:text-white text-[var(--text-main)] border border-[var(--border-main)] hover:border-[#0d99ff] flex items-center justify-center gap-1 transition-colors"
          >
            <Layers className="w-3 h-3" />
            <span>Mở Canvas</span>
          </button>
          {family.playable && (
            <button
              type="button"
              onClick={() => onOpenPlayground(family.id)}
              className="px-2 py-1 rounded text-[11px] font-medium bg-emerald-600/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-500/35 flex items-center justify-center gap-1 transition-colors"
              title="Giả lập điều khiển animation cho nhân vật này"
            >
              <Play className="w-3 h-3" />
              <span>Giả lập</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export default function FamilyGalleryView({
  families,
  activeFamilyId,
  customGroups,
  groupFilter,
  setGroupFilter,
  onCreateGroup,
  onDeleteGroup,
  onToggleFamilyGroup,
  onOpenCanvas,
  onOpenPlayground,
}) {
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 350);
  const isSearching = searchInput !== debouncedSearch;
  const [page, setPage] = useState(1);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState(GROUP_COLORS[0]);

  const filteredFamilies = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return families.filter((fam) => {
      if (groupFilter === '3tier' && !fam.hasFull3Tiers) return false;
      if (groupFilter === '1tier' && (fam.hasFull3Tiers || fam.packType !== 'animated')) return false;
      if (groupFilter === 'roster' && fam.packType !== 'roster') return false;
      if (groupFilter.startsWith('custom:')) {
        const gId = groupFilter.slice(7);
        const grp = customGroups.find((g) => g.id === gId);
        if (!grp || !(grp.members || []).includes(fam.id)) return false;
      }
      if (q) {
        const hay = `${fam.id} ${fam.name} ${fam.tiers.map((t) => t.pack).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [families, groupFilter, customGroups, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredFamilies.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [groupFilter, debouncedSearch]);

  const pagedFamilies = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredFamilies.slice(start, start + PAGE_SIZE);
  }, [filteredFamilies, safePage]);

  const counts = useMemo(() => {
    let full3 = 0;
    let singleAnim = 0;
    let roster = 0;
    for (const f of families) {
      if (f.hasFull3Tiers) full3 += 1;
      else if (f.packType === 'animated') singleAnim += 1;
      if (f.packType === 'roster') roster += 1;
    }
    return { all: families.length, full3, singleAnim, roster };
  }, [families]);

  const handleSubmitNewGroup = (e) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    onCreateGroup(trimmed, newGroupColor);
    setNewGroupName('');
    setShowCreateForm(false);
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--bg-canvas)] p-2 sm:p-4">
      <div className="max-w-7xl mx-auto flex flex-col gap-2 sm:gap-3">
        {/* Header & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-lg p-2 sm:p-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Thư viện Nhân vật &amp; Nhóm
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              {filteredFamilies.length} bộ phù hợp / {families.length} tổng số bộ ({PAGE_SIZE} bộ mỗi trang)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative flex-1 sm:flex-none sm:w-56">
              <Search className="w-3.5 h-3.5 text-[var(--text-dim)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm nhân vật..."
                className="w-full bg-[var(--bg-input)] border border-[var(--border-main)] focus:border-[#0d99ff] rounded pl-7 pr-6 py-1 text-xs text-[var(--text-main)] placeholder-[var(--text-dim)] outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--text-dim)] hover:text-[var(--text-main)]"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="px-2 py-1 rounded bg-[#0d99ff] hover:bg-[#0082dc] text-white text-xs font-medium flex items-center gap-1 shrink-0 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Tạo nhóm</span>
            </button>
          </div>
        </div>

        {/* Create custom group inline form */}
        {showCreateForm && (
          <form
            onSubmit={handleSubmitNewGroup}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[var(--bg-panel)] border border-[#0d99ff]/50 rounded-lg p-2 sm:p-2.5"
          >
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Tên nhóm mới (VD: Đội hình chính, Đang làm Tier 3...)"
              autoFocus
              className="flex-1 bg-[var(--bg-input)] border border-[var(--border-main)] focus:border-[#0d99ff] rounded px-2 py-1 text-xs text-[var(--text-main)] outline-none"
            />
            <div className="flex items-center gap-1.5">
              {GROUP_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setNewGroupColor(col)}
                  className={`w-4 h-4 rounded-full transition-transform ${
                    newGroupColor === col ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1 ml-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Lưu</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-2 py-1 rounded text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                Hủy
              </button>
            </div>
          </form>
        )}

        {/* Group Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `Tất cả (${counts.all})` },
            { id: '3tier', label: `Đã đủ 3 Tier (${counts.full3})` },
            { id: '1tier', label: `Chưa lên 3 Tier (${counts.singleAnim})` },
            { id: 'roster', label: `Concept Roster (${counts.roster})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGroupFilter(tab.id)}
              className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                groupFilter === tab.id
                  ? 'bg-[#0d99ff] text-white border-[#0d99ff]'
                  : 'bg-[var(--bg-panel)] text-[var(--text-sub)] border-[var(--border-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {customGroups.map((g) => {
            const fid = `custom:${g.id}`;
            const active = groupFilter === fid;
            const memberCount = (g.members || []).length;
            return (
              <div
                key={g.id}
                className={`inline-flex items-center rounded border transition-colors ${
                  active
                    ? 'bg-[#0d99ff] text-white border-[#0d99ff]'
                    : 'bg-[var(--bg-panel)] text-[var(--text-sub)] border-[var(--border-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setGroupFilter(fid)}
                  className="px-2 py-1 text-[11px] font-medium flex items-center gap-1.5"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: active ? '#ffffff' : g.color || '#0d99ff' }}
                  />
                  <span>
                    {g.name} ({memberCount})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (active) setGroupFilter('all');
                    onDeleteGroup(g.id);
                  }}
                  title={`Xóa nhóm ${g.name}`}
                  className="pr-1.5 pl-0.5 py-1 opacity-60 hover:opacity-100"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Paginated Cards Grid */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 transition-opacity duration-200 ${
            isSearching ? 'opacity-60' : 'opacity-100'
          }`}
        >
          {pagedFamilies.length === 0 ? (
            <div className="col-span-full py-12 text-center text-xs text-[var(--text-dim)] bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-lg">
              Không có bộ nhân vật nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            pagedFamilies.map((fam) => (
              <FamilyCard
                key={fam.id}
                family={fam}
                isActive={fam.id === activeFamilyId}
                customGroups={customGroups}
                onOpenCanvas={onOpenCanvas}
                onOpenPlayground={onOpenPlayground}
                onToggleFamilyGroup={onToggleFamilyGroup}
              />
            ))
          )}
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-2 pt-1 pb-2">
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
              Trang {safePage} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2 py-1 rounded text-xs border border-[var(--border-main)] bg-[var(--bg-panel)] text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-40 flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Trước</span>
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2 py-1 rounded text-xs border border-[var(--border-main)] bg-[var(--bg-panel)] text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-40 flex items-center gap-1"
              >
                <span>Sau</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
