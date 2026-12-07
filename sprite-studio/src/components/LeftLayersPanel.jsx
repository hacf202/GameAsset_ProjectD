import { memo, useCallback, useEffect, useMemo } from 'react';
import {
  Search,
  ChevronRight,
  ChevronDown,
  ChevronsDownUp,
  LayoutGrid,
  Image as ImageIcon,
  Eye,
  EyeOff,
  X,
  Play,
  Layers,
} from 'lucide-react';
import { useDebouncedValue } from '../utils/debounce';
import { usePersistedState } from '../utils/storage';
import {
  CATEGORY_TABS,
  SORT_MODES,
  matchesCategoryFilter,
} from '../utils/assetOrganizer';

const STATUS_BADGE = {
  pass: 'bg-emerald-400',
  warn: 'bg-amber-400',
  error: 'bg-rose-500',
};

const ROLE_SHORT = {
  spritesheet: 'SHEET',
  strip: 'STRIP',
  weapon: 'WPN',
  projectile: 'PROJ',
  concept: 'CNCPT',
  preview: 'PREV',
  reference: 'REF',
  sequence: 'ANIM',
  master: 'BASE',
};

const MiniSpriteIcon = memo(function MiniSpriteIcon({ asset }) {
  if (!asset?.url) {
    return <div className="w-5 h-5 rounded-sm bg-[#967a48]/30 dark:bg-[#232735] shrink-0" />;
  }
  const w = asset.width || 32;
  const h = asset.height || 32;
  const isStrip = asset.category === 'strip' && h > 0 && h <= 48 && w >= h * 2;
  const isSheet = asset.category === 'spritesheet' && w >= 64 && h >= 64;
  let backgroundSize = 'contain';
  let backgroundPosition = 'center';
  if (isStrip) {
    backgroundSize = 'auto 100%';
    backgroundPosition = '0 0';
  } else if (isSheet) {
    backgroundSize = `${Math.round((w / 32) * 100)}% ${Math.round((h / 32) * 100)}%`;
    backgroundPosition = '0 0';
  }
  return (
    <div
      className="w-5 h-5 rounded-sm bg-[#967a48]/30 dark:bg-[#232735] shrink-0"
      style={{
        backgroundImage: `url("${asset.url}")`,
        backgroundSize,
        backgroundPosition,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
});

const FamilyTreeRow = memo(function FamilyTreeRow({
  family,
  expanded,
  isFocused,
  activeTierFilter,
  hiddenIds,
  selectedIdSet,
  audits,
  notesByAsset,
  categoryFilter,
  statusFilter,
  onToggleExpand,
  onOpenFamilyCanvas,
  onOpenFamilyPlayground,
  onToggleGroupHide,
  onSelectAsset,
  onFocusAsset,
  onToggleHide,
}) {
  const visibleTiers = useMemo(() => {
    return family.tiers
      .map((tierObj) => {
        const items = tierObj.items.filter((a) => {
          if (!matchesCategoryFilter(a, categoryFilter)) return false;
          if (statusFilter !== 'all') {
            const rep = audits[a.id];
            if (statusFilter === 'issues' && (!rep || rep.status === 'pass')) return false;
            if (statusFilter === 'pass' && (!rep || rep.status !== 'pass')) return false;
          }
          return true;
        });
        return { ...tierObj, filteredItems: items };
      })
      .filter((t) => t.filteredItems.length > 0);
  }, [family.tiers, categoryFilter, statusFilter, audits]);

  const totalVisible = visibleTiers.reduce((sum, t) => sum + t.filteredItems.length, 0);
  if (totalVisible === 0) return null;

  const allIds = visibleTiers.flatMap((t) => t.filteredItems.map((i) => i.id));
  const allHidden = allIds.length > 0 && allIds.every((id) => hiddenIds.has(id));

  return (
    <div className="rounded overflow-hidden">
      {/* Family Row Header */}
      <div
        className={`flex items-center justify-between px-1 py-1 rounded hover:bg-[var(--bg-hover)] group ${
          isFocused ? 'bg-[#0d99ff]/12 ring-1 ring-[#0d99ff]/40' : ''
        }`}
      >
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onToggleExpand(family.id)}
            className="p-0.5 text-[var(--text-dim)] hover:text-[var(--text-main)] shrink-0"
            title={expanded ? 'Thu gọn' : 'Mở rộng các file'}
          >
            {expanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenFamilyCanvas(family.id, 'all')}
            className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
            title={`Mở ${family.name} trên Canvas`}
          >
            <MiniSpriteIcon asset={family.thumbnailAsset} />
            <span className="text-[11px] font-medium text-[var(--text-main)] truncate">
              {family.name}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {family.issueCount > 0 && (
            <span
              title={`${family.issueCount} cảnh báo QA`}
              className={`px-1 rounded text-[9px] font-mono ${
                family.errorCount > 0
                  ? 'bg-rose-500/20 text-rose-400'
                  : 'bg-amber-500/20 text-amber-400'
              }`}
            >
              {family.issueCount}
            </span>
          )}
          {family.tierCount > 1 && (
            <span className="px-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-mono">
              {family.tierCount}T
            </span>
          )}
          <span className="text-[10px] text-[var(--text-dim)] tabular-nums">{totalVisible}</span>
          {family.playable && (
            <button
              type="button"
              onClick={() => onOpenFamilyPlayground(family.id)}
              title={`Giả lập animation ${family.name}`}
              className="p-0.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 rounded opacity-70 group-hover:opacity-100"
            >
              <Play className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleGroupHide(allIds, !allHidden)}
            title={allHidden ? 'Hiện cả bộ' : 'Ẩn cả bộ'}
            className="p-0.5 text-[var(--text-dim)] hover:text-[var(--text-main)] opacity-60 group-hover:opacity-100"
          >
            {allHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Expanded Tiers & Files */}
      {expanded && (
        <div className="pl-2.5 pt-0.5 pb-1 space-y-1">
          {visibleTiers.map((tierObj) => {
            const tierFocused = isFocused && activeTierFilter === tierObj.tier;
            return (
              <div key={tierObj.tier} className="space-y-0.5">
                {visibleTiers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onOpenFamilyCanvas(family.id, tierObj.tier)}
                    className={`w-full flex items-center justify-between px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                      tierFocused
                        ? 'bg-[#0d99ff]/20 text-sky-700 dark:text-[#60b8ff]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <Layers className="w-3 h-3" />
                      <span>Tier {tierObj.tier}</span>
                    </span>
                    <span className="font-mono text-[9px] text-[var(--text-dim)]">
                      {tierObj.filteredItems.length}
                    </span>
                  </button>
                )}

                {tierObj.filteredItems.map((asset) => {
                  const isSelected = selectedIdSet.has(asset.id);
                  const isHidden = hiddenIds.has(asset.id);
                  const audit = audits[asset.id];
                  const noteCount = (notesByAsset[asset.id] || []).length;
                  const roleBadge = ROLE_SHORT[asset.category];

                  return (
                    <div
                      key={asset.id}
                      className={`flex items-center justify-between px-1.5 py-0.5 rounded text-xs cursor-pointer group ${
                        isSelected
                          ? 'bg-[#0d99ff]/20 text-[var(--text-main)] ring-1 ring-[#0d99ff]/60'
                          : 'text-[var(--text-sub)] hover:bg-[var(--bg-hover)]'
                      } ${isHidden ? 'opacity-45' : ''}`}
                      onClick={(e) => onSelectAsset(asset.id, e.shiftKey || e.ctrlKey || e.metaKey)}
                      onDoubleClick={() => onFocusAsset(asset.id)}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            audit ? STATUS_BADGE[audit.status] : 'bg-zinc-500/40'
                          }`}
                          title={
                            audit
                              ? audit.status === 'pass'
                                ? 'Đạt QA'
                                : `${audit.issues.length} điểm cần chú ý`
                              : 'Chưa quét QA (mở bộ để quét tự động)'
                          }
                        />
                        <ImageIcon className="w-3 h-3 text-[var(--text-dim)] shrink-0" />
                        <span className="truncate text-[11px]" title={asset.relPath}>
                          {asset.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 ml-1">
                        {noteCount > 0 && (
                          <span className="px-1 rounded bg-[#0d99ff]/20 text-sky-700 dark:text-[#7cc4ff] text-[9px] font-mono">
                            {noteCount}
                          </span>
                        )}
                        {roleBadge && (
                          <span className="text-[8px] font-mono px-1 rounded bg-[var(--bg-panel-alt)] text-[var(--text-dim)]">
                            {roleBadge}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleHide(asset.id);
                          }}
                          className="p-0.5 text-[var(--text-dim)] hover:text-[var(--text-main)] opacity-0 group-hover:opacity-100"
                          title={isHidden ? 'Hiện' : 'Ẩn'}
                        >
                          {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

export default function LeftLayersPanel({
  families,
  customGroups,
  groupFilter,
  setGroupFilter,
  activeFamilyId,
  activeTierFilter,
  audits,
  notesByAsset,
  selectedIds,
  hiddenIds,
  onOpenFamilyCanvas,
  onOpenFamilyPlayground,
  onSelectAsset,
  onFocusAsset,
  onToggleHide,
  onToggleGroupHide,
  includeScratch,
  onToggleScratch,
  categoryFilter,
  setCategoryFilter,
  statusFilter,
  setStatusFilter,
  sortMode,
  setSortMode,
  onAutoArrange,
}) {
  const [searchInput, setSearchInput] = usePersistedState('sprite_studio_search', '');
  const debouncedSearch = useDebouncedValue(searchInput, 350);
  const isSearching = searchInput !== debouncedSearch;
  const hasSearch = Boolean(debouncedSearch.trim());

  const [expandedArray, setExpandedArray] = usePersistedState('sprite_studio_expanded_families', []);
  const expandedSet = useMemo(() => new Set(expandedArray), [expandedArray]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  useEffect(() => {
    if (!activeFamilyId) return;
    setExpandedArray((prev) => (prev.includes(activeFamilyId) ? prev : [...prev, activeFamilyId]));
  }, [activeFamilyId, setExpandedArray]);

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
        const hay = [
          fam.id,
          fam.name,
          ...fam.items.map((i) => `${i.name} ${i.category} ${i.conceptMeta?.race || ''} ${i.conceptMeta?.job || ''}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [families, groupFilter, customGroups, debouncedSearch]);

  const toggleExpand = useCallback(
    (famId) => {
      setExpandedArray((prev) => {
        const next = new Set(prev);
        if (next.has(famId)) next.delete(famId);
        else next.add(famId);
        return Array.from(next);
      });
    },
    [setExpandedArray]
  );

  const allExpanded =
    filteredFamilies.length > 0 && filteredFamilies.every((f) => expandedSet.has(f.id));

  const toggleExpandAll = () => {
    if (allExpanded) setExpandedArray([]);
    else setExpandedArray(filteredFamilies.map((f) => f.id));
  };

  return (
    <aside className="absolute md:static inset-y-0 left-0 w-64 sm:w-72 bg-[var(--bg-panel)] border-r border-[var(--border-main)] flex flex-col shrink-0 h-full select-none z-20 shadow-xl md:shadow-none">
      {/* Header & Search */}
      <div className="p-2 border-b border-[var(--border-main)] flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] truncate">
            Nhân vật &amp; Nhóm ({filteredFamilies.length})
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleExpandAll}
              title={allExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
              className="p-0.5 rounded text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
            >
              <ChevronsDownUp className="w-3.5 h-3.5" />
            </button>
            <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={includeScratch}
                onChange={(e) => onToggleScratch(e.target.checked)}
                className="accent-[#0d99ff] rounded"
              />
              <span>scratch/</span>
            </label>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-dim)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm nhân vật, sprite..."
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

        {/* Group Filter Selector */}
        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          title="Lọc theo nhóm nhân vật"
          className="w-full bg-[var(--bg-input)] text-[var(--text-main)] text-[11px] border border-[var(--border-main)] rounded px-1.5 py-1 outline-none focus:border-[#0d99ff] cursor-pointer"
        >
          <option value="all">Nhóm: Tất cả ({families.length} bộ)</option>
          <option value="3tier">Nhóm: Đã đủ 3 Tier</option>
          <option value="1tier">Nhóm: Chưa lên 3 Tier</option>
          <option value="roster">Nhóm: Concept Roster</option>
          {customGroups.map((g) => (
            <option key={g.id} value={`custom:${g.id}`}>
              Nhóm tự tạo: {g.name} ({(g.members || []).length})
            </option>
          ))}
        </select>

        {/* Smart Sort Selector + Arrange Canvas */}
        <div className="flex items-center gap-1">
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value)}
            title="Chế độ sắp xếp"
            className="flex-1 min-w-0 bg-[var(--bg-input)] text-[var(--text-main)] text-[11px] border border-[var(--border-main)] rounded px-1.5 py-1 outline-none focus:border-[#0d99ff] cursor-pointer"
          >
            {SORT_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                Sắp xếp: {m.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onAutoArrange?.(sortMode)}
            title="Xếp gọn lại các ảnh trên Canvas"
            className="px-1.5 py-1 rounded border border-[var(--border-main)] bg-[var(--bg-panel-alt)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] text-[10px] font-medium flex items-center gap-1 shrink-0 transition-colors"
          >
            <LayoutGrid className="w-3 h-3 text-[#0d99ff]" />
            <span>Xếp gọn</span>
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                categoryFilter === tab.id
                  ? 'bg-[#0d99ff] text-white'
                  : 'bg-[var(--bg-panel-alt)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* QA Status Filter */}
        <div className="flex flex-wrap items-center gap-1 text-[10px]">
          {[
            { id: 'all', label: 'Tất cả QA' },
            { id: 'issues', label: 'Có lỗi' },
            { id: 'pass', label: 'Đạt chuẩn' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatusFilter(s.id)}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                statusFilter === s.id
                  ? 'bg-[var(--bg-active)] text-[var(--text-main)] font-medium'
                  : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Family Tree */}
      <div
        className={`flex-1 overflow-y-auto p-1 space-y-0.5 transition-opacity duration-200 ${
          isSearching ? 'opacity-60' : 'opacity-100'
        }`}
      >
        {filteredFamilies.length === 0 && (
          <div className="p-2 sm:p-4 text-center text-xs text-[var(--text-dim)]">
            Không tìm thấy bộ nhân vật phù hợp.
          </div>
        )}

        {filteredFamilies.map((fam) => (
          <FamilyTreeRow
            key={fam.id}
            family={fam}
            expanded={hasSearch || expandedSet.has(fam.id)}
            isFocused={activeFamilyId === fam.id}
            activeTierFilter={activeTierFilter}
            hiddenIds={hiddenIds}
            selectedIdSet={selectedIdSet}
            audits={audits}
            notesByAsset={notesByAsset}
            categoryFilter={categoryFilter}
            statusFilter={statusFilter}
            onToggleExpand={toggleExpand}
            onOpenFamilyCanvas={onOpenFamilyCanvas}
            onOpenFamilyPlayground={onOpenFamilyPlayground}
            onToggleGroupHide={onToggleGroupHide}
            onSelectAsset={onSelectAsset}
            onFocusAsset={onFocusAsset}
            onToggleHide={onToggleHide}
          />
        ))}
      </div>
    </aside>
  );
}
