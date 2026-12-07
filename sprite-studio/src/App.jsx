import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Play, Tag, Check } from 'lucide-react';
import TopToolbar from './components/TopToolbar';
import LeftLayersPanel from './components/LeftLayersPanel';
import FamilyGalleryView from './components/FamilyGalleryView';

const CanvasWorkspace = lazy(() => import('./components/CanvasWorkspace'));
const RightInspectorPanel = lazy(() => import('./components/RightInspectorPanel'));
const CompareModal = lazy(() => import('./components/CompareModal'));
const AnimationPlayground = lazy(() => import('./components/AnimationPlayground'));

function LazyPanelFallback({ label = 'Đang tải...' }) {
  return (
    <div className="flex-1 flex items-center justify-center bg-[var(--bg-app)] text-xs text-[var(--text-muted)]">
      {label}
    </div>
  );
}
import {
  SORT_MODES,
  buildFamilyWorkspaceLayout,
  buildHeroFamilies,
  buildSmartWorkspaceLayout,
  computeScaleFactor,
  parseAssetFamily,
} from './utils/assetOrganizer';
import {
  analyzeSpriteAsset,
  auditImageData,
  clearAuditCaches,
  invalidateAssetCache,
  isLargeReferenceAsset,
  loadImageElement,
} from './utils/pixelAudit';
import { usePersistedState } from './utils/storage';

export default function App() {
  const [assets, setAssets] = useState([]);
  const [audits, setAudits] = useState({});
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAuditingAll, setIsAuditingAll] = useState(false);
  const [includeScratch, setIncludeScratch] = usePersistedState('sprite_studio_include_scratch', false);

  // Primary Workspace Mode & Family Grouping (defaults to clean Gallery + Focus 1 Family on Canvas!)
  const [workspaceMode, setWorkspaceMode] = usePersistedState('sprite_studio_workspace_mode_v1', 'gallery');
  const [activeFamilyId, setActiveFamilyId] = usePersistedState('sprite_studio_active_family_v1', '');
  const [activeTierFilter, setActiveTierFilter] = usePersistedState('sprite_studio_active_tier_v1', 'all');
  const [groupFilter, setGroupFilter] = usePersistedState('sprite_studio_group_filter_v1', 'all');
  const [customGroups, setCustomGroups] = useState([]);
  const [canvasGroupMenuOpen, setCanvasGroupMenuOpen] = useState(false);

  // Reusable In-Memory Audit Cache keyed by `${asset.id}@${asset.mtimeMs}` + in-flight dedupe
  const auditCacheRef = useRef(new Map());
  const inFlightAuditsRef = useRef(new Set());
  const activeFamilyIdRef = useRef(activeFamilyId);
  activeFamilyIdRef.current = activeFamilyId;

  // Canvas & Tool State (persisted across page reloads)
  const [activeTool, setActiveTool] = usePersistedState('sprite_studio_active_tool', 'select');
  const [zoom, setZoom] = usePersistedState('sprite_studio_zoom', 0.85);
  const [pan, setPan] = usePersistedState('sprite_studio_pan', { x: 30, y: 20 });
  const [positions, setPositions] = usePersistedState('sprite_studio_positions_v3', {});

  const scaleFactors = useMemo(() => {
    const map = {};
    for (const a of assets) {
      map[a.id] = computeScaleFactor(a, audits[a.id]);
    }
    return map;
  }, [assets, audits]);

  // Theme & Visual Inspection Toggles (persisted in localStorage)
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('sprite_studio_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return 'dark';
  });

  useEffect(() => {
    try {
      localStorage.setItem('sprite_studio_theme', theme);
    } catch {}
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
  }, [theme]);

  const [showPixelGrid, setShowPixelGrid] = usePersistedState('sprite_studio_pixel_grid', true);
  const [showCellGuides, setShowCellGuides] = usePersistedState('sprite_studio_cell_guides', true);
  const [showOnionSkin, setShowOnionSkin] = usePersistedState('sprite_studio_onion_skin', false);
  const [grayscaleMode, setGrayscaleMode] = usePersistedState('sprite_studio_grayscale', false);
  const [showAuditOverlay, setShowAuditOverlay] = usePersistedState('sprite_studio_audit_overlay', true);
  const [focusPackOnly, setFocusPackOnly] = usePersistedState('sprite_studio_focus_pack_v2', true);
  const [hideLargePreviews, setHideLargePreviews] = usePersistedState('sprite_studio_hide_previews_v2', true);
  const [focusedPackKey, setFocusedPackKey] = usePersistedState('sprite_studio_focused_pack', '');
  const [bgMode, setBgMode] = usePersistedState('sprite_studio_bg_mode', 'checker-dark');
  const [highlightedColorHex, setHighlightedColorHex] = useState(null);

  // Selection & Filters (persisted)
  const [selectedIds, setSelectedIds] = usePersistedState('sprite_studio_selected_ids', []);
  const [hiddenIdsArray, setHiddenIdsArray] = usePersistedState('sprite_studio_hidden_ids', []);
  const hiddenIds = useMemo(() => new Set(hiddenIdsArray), [hiddenIdsArray]);
  const [categoryFilter, setCategoryFilter] = usePersistedState('sprite_studio_category_filter', 'all');
  const [statusFilter, setStatusFilter] = usePersistedState('sprite_studio_status_filter', 'all');
  const [sortMode, setSortMode] = usePersistedState('sprite_studio_sort_mode', 'smart');

  // Panels & Compare
  const [leftOpen, setLeftOpen] = usePersistedState('sprite_studio_left_open', true);
  const [rightOpen, setRightOpen] = usePersistedState('sprite_studio_right_open', true);
  const [compareOpen, setCompareOpen] = useState(false);

  // Review Notes & Pinning
  const [notes, setNotes] = useState([]);
  const [pendingPin, setPendingPin] = useState(null);
  const [toast, setToast] = useState(null);

const DEFAULT_SAVED_PALETTE = [
  '#1E1A24',
  '#3F3445',
  '#4D1D22',
  '#7D2E28',
  '#A84732',
  '#D94A26',
  '#F59D2A',
  '#FF4C52',
  '#FFBE38',
];

  // Live Pixel Editing & Selection State
  const [brushColor, setBrushColor] = usePersistedState('sprite_studio_brush_color', '#7D2E28');
  const [savedPalette, setSavedPalette] = usePersistedState(
    'sprite_studio_saved_palette',
    DEFAULT_SAVED_PALETTE
  );
  const [editedMap, setEditedMap] = useState({});
  const [undoStack, setUndoStack] = useState({});
  const [pixelSelection, setPixelSelection] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const canvasContainerRef = useRef(null);
  const recentlySavedRef = useRef(new Map());
  const reportSyncTimerRef = useRef(null);
  const assetsRef = useRef(assets);
  const auditsRef = useRef(audits);
  const notesRef = useRef(notes);
  const editedMapRef = useRef(editedMap);
  const sortModeRef = useRef(sortMode);
  assetsRef.current = assets;
  auditsRef.current = audits;
  notesRef.current = notes;
  editedMapRef.current = editedMap;
  sortModeRef.current = sortMode;
  const hasSavedViewportRef = useRef(
    (() => {
      try {
        return localStorage.getItem('sprite_studio_zoom') !== null;
      } catch {
        return false;
      }
    })()
  );
  const hasAutoFittedRef = useRef(hasSavedViewportRef.current);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  // Load saved review notes & custom workspace groups
  useEffect(() => {
    fetch('/api/reviews')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.notes)) {
          setNotes(data.notes);
        }
      })
      .catch(() => {
        try {
          const raw = localStorage.getItem('sprite_studio_notes');
          if (raw) setNotes(JSON.parse(raw));
        } catch {}
      });

    fetch('/api/groups')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.groups)) {
          setCustomGroups(data.groups);
        }
      })
      .catch(() => {
        try {
          const raw = localStorage.getItem('sprite_studio_custom_groups');
          if (raw) setCustomGroups(JSON.parse(raw));
        } catch {}
      });
  }, []);

  const persistCustomGroups = useCallback((nextGroups) => {
    setCustomGroups(nextGroups);
    try {
      localStorage.setItem('sprite_studio_custom_groups', JSON.stringify(nextGroups));
    } catch {}
    fetch('/api/groups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groups: nextGroups }),
    }).catch(() => {});
  }, []);

  const handleCreateGroup = useCallback(
    (name, color) => {
      const id = `grp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      persistCustomGroups([...customGroups, { id, name, color, members: [] }]);
      showToast(`Đã tạo nhóm "${name}"`);
    },
    [customGroups, persistCustomGroups, showToast]
  );

  const handleDeleteGroup = useCallback(
    (groupId) => {
      const target = customGroups.find((g) => g.id === groupId);
      persistCustomGroups(customGroups.filter((g) => g.id !== groupId));
      if (target) showToast(`Đã xóa nhóm "${target.name}"`);
    },
    [customGroups, persistCustomGroups, showToast]
  );

  const handleToggleFamilyGroup = useCallback(
    (groupId, familyId) => {
      const next = customGroups.map((g) => {
        if (g.id !== groupId) return g;
        const members = new Set(g.members || []);
        if (members.has(familyId)) members.delete(familyId);
        else members.add(familyId);
        return { ...g, members: Array.from(members) };
      });
      persistCustomGroups(next);
    },
    [customGroups, persistCustomGroups]
  );

  const buildReportMarkdown = useCallback((assetsList, auditsMap, notesList) => {
    const lines = [
      '# BÁO CÁO KIỂM TRA SPRITE (SPRITE STUDIO QA)',
      `Thời gian: ${new Date().toLocaleString('vi-VN')}`,
      `Tổng số ảnh quét: ${assetsList.length}`,
      '',
      '## 1. CÁC ẢNH CÓ CẢNH BÁO / LỖI KỸ THUẬT TỰ ĐỘNG',
    ];

    const issueAssets = assetsList.filter((a) => auditsMap[a.id]?.issues?.length > 0);
    if (issueAssets.length === 0) {
      lines.push('- Không phát hiện lỗi pixel tự động nào.');
    } else {
      for (const a of issueAssets) {
        const rep = auditsMap[a.id];
        lines.push(`### ${a.relPath} (${rep.width}x${rep.height}, ${rep.colorCount} màu)`);
        for (const iss of rep.issues) {
          lines.push(`- [${iss.severity.toUpperCase()}] ${iss.title} — ${iss.detail}`);
        }
        lines.push('');
      }
    }

    lines.push('## 2. GHI CHÚ ĐÁNH GIÁ TRỰC QUAN (ĐIỂM TỐT / CẦN SỬA)');
    if (notesList.length === 0) {
      lines.push('- Chưa có ghi chú thủ công.');
    } else {
      for (const n of notesList) {
        const coord = typeof n.x === 'number' ? ` @(${n.x},${n.y})` : '';
        const tag = n.kind === 'good' ? '[ĐIỂM TỐT]' : '[CẦN SỬA]';
        lines.push(`- ${tag} \`${n.assetId}\`${coord}: ${n.text}`);
      }
    }

    return lines.join('\n') + '\n';
  }, []);

  const syncReportToDisk = useCallback(
    (assetsList, auditsMap, notesList) => {
      if (reportSyncTimerRef.current) clearTimeout(reportSyncTimerRef.current);
      reportSyncTimerRef.current = setTimeout(() => {
        const md = buildReportMarkdown(assetsList, auditsMap, notesList);
        fetch('/api/export-report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ markdown: md }),
        }).catch(() => {});
      }, 220);
    },
    [buildReportMarkdown]
  );

  const persistNotes = useCallback(
    (nextNotes) => {
      setNotes(nextNotes);
      try {
        localStorage.setItem('sprite_studio_notes', JSON.stringify(nextNotes));
      } catch {}
      fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: nextNotes }),
      }).catch(() => {});
      // Auto-sync sprite-qa-report.md immediately whenever feedback changes
      syncReportToDisk(assetsRef.current, auditsRef.current, nextNotes);
    },
    [syncReportToDisk]
  );

  // On-Demand Pixel Audit with In-Memory Cache & strict identity bailout (zero infinite loops!)
  const auditAssetsOnDemand = useCallback(async (targetAssets) => {
    if (!Array.isArray(targetAssets) || targetAssets.length === 0) return {};
    const toFetch = [];
    const cachedToCommit = {};
    const curAudits = auditsRef.current;

    for (const item of targetAssets) {
      const cacheKey = `${item.id}@${item.mtimeMs}`;
      const hit = auditCacheRef.current.get(cacheKey);
      if (hit) {
        if (curAudits[item.id] !== hit) {
          cachedToCommit[item.id] = hit;
        }
      } else if (!inFlightAuditsRef.current.has(cacheKey)) {
        inFlightAuditsRef.current.add(cacheKey);
        toFetch.push({ item, cacheKey });
      }
    }

    const commitUpdates = (entriesMap) => {
      const keys = Object.keys(entriesMap);
      if (keys.length === 0) return;
      setAudits((prev) => {
        let changed = false;
        for (const k of keys) {
          if (prev[k] !== entriesMap[k]) {
            changed = true;
            break;
          }
        }
        return changed ? { ...prev, ...entriesMap } : prev;
      });
    };

    if (toFetch.length === 0) {
      commitUpdates(cachedToCommit);
      return cachedToCommit;
    }

    const fresh = { ...cachedToCommit };
    const batchSize = 12;
    try {
      for (let i = 0; i < toFetch.length; i += batchSize) {
        const slice = toFetch.slice(i, i + batchSize);
        const results = await Promise.all(
          slice.map(async ({ item, cacheKey }) => {
            try {
              const rep = await analyzeSpriteAsset(item);
              return [item, cacheKey, rep];
            } catch {
              return [item, cacheKey, null];
            } finally {
              inFlightAuditsRef.current.delete(cacheKey);
            }
          })
        );
        for (const [item, cacheKey, rep] of results) {
          if (rep) {
            auditCacheRef.current.set(cacheKey, rep);
            fresh[item.id] = rep;
          }
        }
      }
    } finally {
      for (const { cacheKey } of toFetch) {
        inFlightAuditsRef.current.delete(cacheKey);
      }
    }

    commitUpdates(fresh);
    return fresh;
  }, []);

  // Fast metadata-only startup scan (no eager 400-image pixel audit!)
  const fetchAssets = useCallback(
    async (scratchFlag = includeScratch, force = false) => {
      setIsRefreshing(true);
      clearAuditCaches();
      auditCacheRef.current.clear();
      try {
        const res = await fetch(
          `/api/assets?scratch=${scratchFlag ? '1' : '0'}${force ? '&force=1' : ''}`
        );
        const data = await res.json();
        const list = data.assets || [];
        setAssets(list);
      } catch {
        showToast('Không đọc được danh sách ảnh từ server Vite');
      } finally {
        setIsRefreshing(false);
      }
    },
    [includeScratch, showToast]
  );

  const handleAuditAllWorkspace = useCallback(async () => {
    if (isAuditingAll || assets.length === 0) return;
    setIsAuditingAll(true);
    try {
      await auditAssetsOnDemand(assets);
      showToast(`Đã hoàn tất quét QA cho ${assets.length} ảnh`);
    } finally {
      setIsAuditingAll(false);
    }
  }, [isAuditingAll, assets, auditAssetsOnDemand, showToast]);

  useEffect(() => {
    fetchAssets(includeScratch);
  }, [includeScratch]); // eslint-disable-line react-hooks/exhaustive-deps

  // Incremental live sync when files on disk change (zero-F5, zero layout jitter)
  const syncIncrementalAssets = useCallback(
    async (changedRelPaths = null) => {
      try {
        const res = await fetch(`/api/assets?scratch=${includeScratch ? '1' : '0'}`);
        const data = await res.json();
        const nextList = data.assets || [];
        const prevList = assetsRef.current;
        const prevMap = new Map(prevList.map((a) => [a.id, a]));
        const changedSet = changedRelPaths ? new Set(changedRelPaths) : null;

        const mergedList = [];
        const toAudit = [];
        let structureChanged = nextList.length !== prevList.length;

        for (const item of nextList) {
          const old = prevMap.get(item.id);
          if (!old) {
            structureChanged = true;
            mergedList.push(item);
            toAudit.push(item);
          } else if (old.mtimeMs !== item.mtimeMs || (changedSet && changedSet.has(item.relPath))) {
            invalidateAssetCache(item.relPath);
            mergedList.push(item);
            toAudit.push(item);
          } else {
            mergedList.push(old);
          }
        }

        if (toAudit.length === 0 && !structureChanged) return;

        const nextAudits = { ...auditsRef.current };
        // Remove deleted assets & invalidate changed cache entries (re-audit lazily only if active!)
        const nextIds = new Set(nextList.map((a) => a.id));
        for (const id of Object.keys(nextAudits)) {
          if (!nextIds.has(id)) delete nextAudits[id];
        }
        for (const item of toAudit) {
          delete nextAudits[item.id];
        }

        setAssets(mergedList);
        setAudits(nextAudits);

        if (toAudit.length > 0) {
          const curFamId = activeFamilyIdRef.current;
          const activeOnly = toAudit.filter((item) => parseAssetFamily(item).familyId === curFamId);
          if (activeOnly.length > 0) {
            await auditAssetsOnDemand(activeOnly);
          }
        }
      } catch {}
    },
    [includeScratch, auditAssetsOnDemand]
  );

  useEffect(() => {
    const es = new EventSource('/api/events');
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'assets-changed' && Array.isArray(msg.paths)) {
          const now = Date.now();
          const externalPaths = msg.paths.filter((p) => {
            const savedAt = recentlySavedRef.current.get(p);
            return !savedAt || now - savedAt > 1500;
          });
          if (externalPaths.length > 0) {
            syncIncrementalAssets(externalPaths);
          }
        }
      } catch {}
    };
    return () => es.close();
  }, [syncIncrementalAssets]);

  // Shared viewport-fit calculation for sections
  const fitSectionsToViewport = useCallback(
    (targetSections) => {
      const el = canvasContainerRef.current;
      if (!el || !targetSections || targetSections.length === 0) return;
      const rect = el.getBoundingClientRect();

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const s of targetSections) {
        minX = Math.min(minX, s.x);
        minY = Math.min(minY, s.y);
        maxX = Math.max(maxX, s.x + s.w);
        maxY = Math.max(maxY, s.y + s.h);
      }

      const worldW = maxX - minX + 80;
      const worldH = maxY - minY + 80;
      const nextZoom = Math.max(0.08, Math.min(2, Math.min(rect.width / worldW, rect.height / worldH)));
      setZoom(nextZoom);
      setPan({
        x: (rect.width - worldW * nextZoom) / 2 - minX * nextZoom + 40 * nextZoom,
        y: (rect.height - worldH * nextZoom) / 2 - minY * nextZoom + 40 * nextZoom,
      });
    },
    [setZoom, setPan]
  );

  const assetsById = useMemo(() => {
    const map = new Map();
    for (const a of assets) map.set(a.id, a);
    return map;
  }, [assets]);

  const families = useMemo(
    () => buildHeroFamilies(assets, audits, sortMode),
    [assets, audits, sortMode]
  );

  const activeFamily = useMemo(() => {
    if (families.length === 0) return null;
    if (activeFamilyId) {
      const hit = families.find((f) => f.id === activeFamilyId);
      if (hit) return hit;
    }
    return families.find((f) => f.hasFull3Tiers) || families[0];
  }, [families, activeFamilyId]);

  const resolvedFamilyId = activeFamily?.id || '';

  useEffect(() => {
    if (resolvedFamilyId && resolvedFamilyId !== activeFamilyId) {
      setActiveFamilyId(resolvedFamilyId);
    }
  }, [resolvedFamilyId, activeFamilyId, setActiveFamilyId]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  // Decoupled strictly from `audits` so audit updates NEVER recompute canvasAssets or loop!
  const canvasAssets = useMemo(() => {
    let base = assets;
    if (focusPackOnly && resolvedFamilyId) {
      base = assets.filter((a) => {
        const info = parseAssetFamily(a);
        if (info.familyId !== resolvedFamilyId) return false;
        if (activeTierFilter !== 'all' && info.tier !== Number(activeTierFilter)) {
          return false;
        }
        return true;
      });
    }
    if (!hideLargePreviews) return base;
    return base.filter((a) => {
      if (selectedIdSet.has(a.id) || editedMap[a.id]) return true;
      if (isLargeReferenceAsset(a)) return false;
      return true;
    });
  }, [assets, focusPackOnly, resolvedFamilyId, activeTierFilter, hideLargePreviews, selectedIdSet, editedMap]);

  // Compute crisp layout for active Hero Family (or full workspace when Focus Mode is toggled off)
  const layoutSnapshot = useMemo(() => {
    if (canvasAssets.length === 0) return { positions: {}, scaleFactors: {}, sections: [] };
    if (focusPackOnly && resolvedFamilyId) {
      return buildFamilyWorkspaceLayout(canvasAssets, audits, hiddenIds, { sortMode });
    }
    return buildSmartWorkspaceLayout(canvasAssets, audits, hiddenIds, { sortMode });
  }, [canvasAssets, audits, hiddenIds, sortMode, focusPackOnly, resolvedFamilyId]);

  const canvasSections = layoutSnapshot.sections;

  // Merge auto-computed positions without clobbering user manual drags inside the current family
  const effectivePositions = useMemo(() => {
    const merged = { ...layoutSnapshot.positions };
    for (const [id, p] of Object.entries(positions || {})) {
      if (merged[id] && p && typeof p.x === 'number' && typeof p.y === 'number') {
        merged[id] = p;
      }
    }
    return merged;
  }, [layoutSnapshot.positions, positions]);

  // Trigger On-Demand QA Audit ONLY for assets currently visible on Canvas (cached by id@mtimeMs!)
  useEffect(() => {
    if (workspaceMode !== 'canvas' || canvasAssets.length === 0) return;
    auditAssetsOnDemand(canvasAssets);
  }, [workspaceMode, canvasAssets, auditAssetsOnDemand]);

  // Auto-fit Canvas neatly whenever switching Hero Family, Tier tab, or entering Canvas mode
  const lastFitKeyRef = useRef('');
  useEffect(() => {
    if (workspaceMode !== 'canvas' || canvasSections.length === 0) return;
    const key = `${focusPackOnly ? resolvedFamilyId : 'ALL'}|${activeTierFilter}|${hideLargePreviews}`;
    if (lastFitKeyRef.current !== key) {
      lastFitKeyRef.current = key;
      const raf = requestAnimationFrame(() => fitSectionsToViewport(canvasSections));
      return () => cancelAnimationFrame(raf);
    }
  }, [workspaceMode, canvasSections, focusPackOnly, resolvedFamilyId, activeTierFilter, hideLargePreviews, fitSectionsToViewport]);

  // Zoom to fit visible sections
  const handleZoomToFit = useCallback(() => {
    fitSectionsToViewport(canvasSections);
  }, [canvasSections, fitSectionsToViewport]);

  const handleToggleFocusPack = useCallback(() => {
    setFocusPackOnly((v) => !v);
    setPositions({});
  }, [setFocusPackOnly, setPositions]);

  const handleOpenFamilyCanvas = useCallback(
    (familyId, tier = 'all') => {
      setActiveFamilyId(familyId);
      setActiveTierFilter(tier);
      setFocusPackOnly(true);
      setPositions({});
      setWorkspaceMode('canvas');
      setCanvasGroupMenuOpen(false);
    },
    [setActiveFamilyId, setActiveTierFilter, setFocusPackOnly, setPositions, setWorkspaceMode]
  );

  const handleOpenFamilyPlayground = useCallback(
    (familyId) => {
      if (familyId) setActiveFamilyId(familyId);
      setWorkspaceMode('playtest');
    },
    [setActiveFamilyId, setWorkspaceMode]
  );

  // Reset all artboards to smart layout positions & fit viewport
  const handleResetPositions = useCallback(
    (modeOverride) => {
      const activeMode = typeof modeOverride === 'string' ? modeOverride : sortMode;
      if (activeMode !== sortMode) setSortMode(activeMode);
      setPositions({});
      lastFitKeyRef.current = '';
      const modeLabel = SORT_MODES.find((m) => m.id === activeMode)?.label || activeMode;
      showToast(`Đã xếp gọn theo chế độ: ${modeLabel}`);
    },
    [sortMode, setSortMode, setPositions, showToast]
  );

  // Focus & pan to a specific asset
  const handleFocusAsset = useCallback(
    (assetId) => {
      const target = assetsById.get(assetId);
      if (target) {
        const { familyId } = parseAssetFamily(target);
        if (focusPackOnly && familyId !== resolvedFamilyId) {
          setActiveFamilyId(familyId);
          setActiveTierFilter('all');
          setPositions({});
        }
      }
      setWorkspaceMode('canvas');
      const pos = effectivePositions[assetId];
      const audit = audits[assetId];
      const el = canvasContainerRef.current;
      if (!pos || !el) return;

      const sf = scaleFactors[assetId] || 4;
      const dispW = (audit?.width || target?.width || 32) * sf;
      const dispH = (audit?.height || target?.height || 32) * sf;
      const rect = el.getBoundingClientRect();

      const targetZoom = Math.max(1.2, Math.min(6, (rect.height * 0.45) / dispH));
      setZoom(targetZoom);
      setPan({
        x: rect.width / 2 - (pos.x + dispW / 2) * targetZoom,
        y: rect.height / 2 - (pos.y + dispH / 2) * targetZoom,
      });
    },
    [assetsById, focusPackOnly, resolvedFamilyId, setActiveFamilyId, setActiveTierFilter, setPositions, setWorkspaceMode, effectivePositions, audits, scaleFactors, setZoom, setPan]
  );

  const getBaseImageData = useCallback(async (assetId) => {
    if (editedMapRef.current[assetId]) return editedMapRef.current[assetId];
    const asset = assetsRef.current.find((a) => a.id === assetId);
    if (!asset) return null;
    const { imageData } = await loadImageElement(asset.url, asset.relPath);
    return imageData;
  }, []);

  const commitImageEdit = useCallback(
    (asset, nextImgData, pushUndo = true, prevSnapshot = null) => {
      if (pushUndo && prevSnapshot) {
        setUndoStack((prev) => ({
          ...prev,
          [asset.id]: [...(prev[asset.id] || []).slice(-29), prevSnapshot],
        }));
      }
      editedMapRef.current = { ...editedMapRef.current, [asset.id]: nextImgData };
      setEditedMap((prev) => ({ ...prev, [asset.id]: nextImgData }));
      const newAudit = auditImageData(nextImgData, asset);
      setAudits((prev) => ({ ...prev, [asset.id]: newAudit }));
    },
    []
  );

  const handlePaintPixels = useCallback(
    async (assetId, coords, rgba, pushUndo = false) => {
      const asset = assetsRef.current.find((a) => a.id === assetId);
      if (!asset || asset.ext !== 'png') return;
      const cur = await getBaseImageData(assetId);
      if (!cur) return;

      const prevSnap = pushUndo ? new ImageData(new Uint8ClampedArray(cur.data), cur.width, cur.height) : null;
      const nextData = new Uint8ClampedArray(cur.data);
      for (const [x, y] of coords) {
        if (x < 0 || x >= cur.width || y < 0 || y >= cur.height) continue;
        const idx = (y * cur.width + x) * 4;
        nextData[idx] = rgba[0];
        nextData[idx + 1] = rgba[1];
        nextData[idx + 2] = rgba[2];
        nextData[idx + 3] = rgba[3];
      }
      const nextImg = new ImageData(nextData, cur.width, cur.height);
      commitImageEdit(asset, nextImg, pushUndo, prevSnap);
    },
    [getBaseImageData, commitImageEdit]
  );

  const handleSelectTool = useCallback(
    (nextTool) => {
      if (document.activeElement && document.activeElement instanceof HTMLElement) {
        if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
          document.activeElement.blur();
        }
      }
      setActiveTool((prevTool) => {
        if (prevTool !== nextTool) {
          setHighlightedColorHex(null);
        }
        return nextTool;
      });
      if (nextTool !== 'pixelSelect') setPixelSelection(null);
      if (nextTool !== 'pin') setPendingPin(null);
    },
    [setActiveTool]
  );

  const handleSelectPixels = useCallback((assetId, coords, additive = false, basePixels = []) => {
    setSelectedIds((prev) => (prev.length === 1 && prev[0] === assetId ? prev : [assetId]));
    if (!additive) {
      setPixelSelection({ assetId, pixels: coords });
      return;
    }
    const map = new Map();
    for (const [x, y] of basePixels) map.set(`${x},${y}`, [x, y]);
    for (const [x, y] of coords) map.set(`${x},${y}`, [x, y]);
    setPixelSelection({ assetId, pixels: Array.from(map.values()) });
  }, [setSelectedIds]);

  const handleFillSelectedPixels = useCallback(async () => {
    if (!pixelSelection || pixelSelection.pixels.length === 0) return;
    const rgba = [
      parseInt(brushColor.slice(1, 3), 16),
      parseInt(brushColor.slice(3, 5), 16),
      parseInt(brushColor.slice(5, 7), 16),
      255,
    ];
    await handlePaintPixels(pixelSelection.assetId, pixelSelection.pixels, rgba, true);
    showToast(`Đã tô ${pixelSelection.pixels.length} pixel bằng ${brushColor}`);
  }, [pixelSelection, brushColor, handlePaintPixels, showToast]);

  const handleEraseSelectedPixels = useCallback(async () => {
    if (!pixelSelection || pixelSelection.pixels.length === 0) return;
    await handlePaintPixels(pixelSelection.assetId, pixelSelection.pixels, [0, 0, 0, 0], true);
    showToast(`Đã xóa ${pixelSelection.pixels.length} pixel`);
    setPixelSelection(null);
  }, [pixelSelection, handlePaintPixels, showToast]);

  const handleSaveColor = useCallback(
    (hex, silent = false) => {
      if (!hex) return;
      const norm = hex.toUpperCase();
      setSavedPalette((prev) => {
        if (prev.some((c) => c.toUpperCase() === norm)) return prev;
        return [...prev, norm];
      });
      if (!silent) showToast(`Đã lưu màu ${norm} vào bảng màu`);
    },
    [setSavedPalette, showToast]
  );

  const handleRemoveSavedColor = useCallback(
    (hex) => {
      const norm = hex.toUpperCase();
      setSavedPalette((prev) => prev.filter((c) => c.toUpperCase() !== norm));
    },
    [setSavedPalette]
  );

  const handleSaveSpritePalette = useCallback(
    (assetId) => {
      const rep = audits[assetId];
      if (!rep?.palette?.length) return;
      let addedCount = 0;
      setSavedPalette((prev) => {
        const existing = new Set(prev.map((c) => c.toUpperCase()));
        const next = [...prev];
        for (const item of rep.palette) {
          const norm = item.hex.toUpperCase();
          if (!existing.has(norm)) {
            existing.add(norm);
            next.push(norm);
            addedCount++;
          }
        }
        return next;
      });
      showToast(
        addedCount > 0
          ? `Đã thêm ${addedCount} màu từ sprite vào bảng màu`
          : 'Tất cả màu của sprite đã có sẵn trong bảng màu'
      );
    },
    [audits, setSavedPalette, showToast]
  );

  const handleClearSelection = useCallback(() => {
    setSelectedIds([]);
    setHighlightedColorHex(null);
    setPixelSelection(null);
  }, [setSelectedIds]);

  const handleClearPixelSelection = useCallback(() => {
    setPixelSelection(null);
  }, []);

  const handlePickColor = useCallback(
    (hex, silent = false) => {
      const norm = hex.toUpperCase();
      setBrushColor(norm);
      handleSaveColor(norm, true);
      if (!silent) showToast(`Đã lấy & lưu màu ${norm}`);
    },
    [setBrushColor, handleSaveColor, showToast]
  );

  const handleApplyMovedImage = useCallback(
    (assetId, nextImg, prevSnap, pushUndo) => {
      const asset = assetsRef.current.find((a) => a.id === assetId);
      if (!asset || asset.ext !== 'png') return;
      commitImageEdit(asset, nextImg, pushUndo, prevSnap);
    },
    [commitImageEdit]
  );

  const handleNudgeSelectedPixels = useCallback(
    async (dx, dy) => {
      if (!pixelSelection || pixelSelection.pixels.length === 0) return;
      const asset = assets.find((a) => a.id === pixelSelection.assetId);
      if (!asset || asset.ext !== 'png') return;
      const cur = await getBaseImageData(asset.id);
      if (!cur) return;

      const prevSnap = new ImageData(new Uint8ClampedArray(cur.data), cur.width, cur.height);
      const nextData = new Uint8ClampedArray(cur.data);
      const moving = [];
      const nextCoords = [];

      for (const [px, py] of pixelSelection.pixels) {
        if (px < 0 || px >= cur.width || py < 0 || py >= cur.height) continue;
        const idx = (py * cur.width + px) * 4;
        moving.push({
          x: px,
          y: py,
          rgba: [cur.data[idx], cur.data[idx + 1], cur.data[idx + 2], cur.data[idx + 3]],
        });
        nextData[idx] = 0;
        nextData[idx + 1] = 0;
        nextData[idx + 2] = 0;
        nextData[idx + 3] = 0;
      }

      for (const p of moving) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (nx < 0 || nx >= cur.width || ny < 0 || ny >= cur.height) continue;
        nextCoords.push([nx, ny]);
        if (p.rgba[3] > 0) {
          const nIdx = (ny * cur.width + nx) * 4;
          nextData[nIdx] = p.rgba[0];
          nextData[nIdx + 1] = p.rgba[1];
          nextData[nIdx + 2] = p.rgba[2];
          nextData[nIdx + 3] = p.rgba[3];
        }
      }

      const nextImg = new ImageData(nextData, cur.width, cur.height);
      commitImageEdit(asset, nextImg, true, prevSnap);
      setPixelSelection({ assetId: asset.id, pixels: nextCoords });
    },
    [pixelSelection, assets, getBaseImageData, commitImageEdit]
  );

  const handleUndo = useCallback(() => {
    const targetId =
      selectedIds.find((id) => (undoStack[id] || []).length > 0) ||
      Object.keys(undoStack).find((id) => (undoStack[id] || []).length > 0);
    if (!targetId) return;
    const stack = undoStack[targetId];
    const prevImg = stack[stack.length - 1];
    const asset = assets.find((a) => a.id === targetId);
    if (!prevImg || !asset) return;

    editedMapRef.current = { ...editedMapRef.current, [targetId]: prevImg };
    setUndoStack((prev) => ({ ...prev, [targetId]: stack.slice(0, -1) }));
    setEditedMap((prev) => ({ ...prev, [targetId]: prevImg }));
    setAudits((prev) => ({ ...prev, [targetId]: auditImageData(prevImg, asset) }));
    showToast(`Đã hoàn tác ${asset.name}`);
  }, [selectedIds, undoStack, assets, showToast]);

  const handleAutoFixIssue = useCallback(
    async (assetId, issueType) => {
      const asset = assets.find((a) => a.id === assetId);
      const rep = audits[assetId];
      if (!asset || !rep || asset.ext !== 'png') return;
      const cur = await getBaseImageData(assetId);
      if (!cur) return;

      const prevSnap = new ImageData(new Uint8ClampedArray(cur.data), cur.width, cur.height);
      const nextData = new Uint8ClampedArray(cur.data);
      const w = cur.width;
      const h = cur.height;

      if (issueType === 'stray') {
        for (const [x, y] of rep.overlayMap.stray || []) {
          const idx = (y * w + x) * 4;
          nextData[idx] = 0;
          nextData[idx + 1] = 0;
          nextData[idx + 2] = 0;
          nextData[idx + 3] = 0;
        }
        showToast(`Đã xóa ${rep.overlayMap.stray.length} pixel rác`);
      }

      const nextImg = new ImageData(nextData, w, h);
      commitImageEdit(asset, nextImg, true, prevSnap);
    },
    [assets, audits, getBaseImageData, commitImageEdit, showToast]
  );

  const handleSelectIssuePixels = useCallback(
    (assetId, coords) => {
      setSelectedIds([assetId]);
      setPixelSelection({ assetId, pixels: coords });
      setActiveTool('pixelSelect');
      showToast(`Đã chọn ${coords.length} pixel lỗi trên ảnh`);
    },
    [setSelectedIds, setActiveTool, showToast]
  );

  const handleSaveAll = useCallback(async () => {
    const entries = Object.entries(editedMap);
    if (entries.length === 0) return;
    setIsSaving(true);
    try {
      const updatedAssetsMap = new Map();
      const updatedAuditsMap = { ...auditsRef.current };
      let syncedCount = 0;
      for (const [assetId, imgData] of entries) {
        const asset = assets.find((a) => a.id === assetId);
        if (!asset) continue;
        const header = new ArrayBuffer(8);
        const view = new DataView(header);
        view.setUint32(0, imgData.width, true);
        view.setUint32(4, imgData.height, true);
        const payload = new Uint8Array(8 + imgData.data.byteLength);
        payload.set(new Uint8Array(header), 0);
        payload.set(imgData.data, 8);

        recentlySavedRef.current.set(asset.relPath, Date.now());
        const resp = await fetch(`/api/save-png?path=${encodeURIComponent(asset.relPath)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: payload,
        });
        if (!resp.ok) throw new Error(`Save failed for ${asset.name}`);
        const resJson = await resp.json();
        recentlySavedRef.current.set(asset.relPath, Date.now());
        invalidateAssetCache(asset.relPath);
        auditCacheRef.current.delete(`${asset.id}@${asset.mtimeMs}`);
        const updatedAsset = {
          ...asset,
          sizeBytes: resJson.sizeBytes,
          mtimeMs: resJson.mtimeMs,
          url: `/project-assets/${asset.relPath.split('/').map(encodeURIComponent).join('/')}?t=${resJson.mtimeMs}`,
        };
        updatedAssetsMap.set(assetId, updatedAsset);
        const nextReport = auditImageData(imgData, updatedAsset);
        updatedAuditsMap[assetId] = nextReport;
        auditCacheRef.current.set(`${updatedAsset.id}@${updatedAsset.mtimeMs}`, nextReport);

        // Apply auto reverse-synced full_strip & spritesheet returned by server
        if (Array.isArray(resJson.syncedFiles)) {
          for (const sf of resJson.syncedFiles) {
            recentlySavedRef.current.set(sf.relPath, Date.now());
            invalidateAssetCache(sf.relPath);
            const existing = assets.find((a) => a.relPath === sf.relPath);
            if (existing) {
              auditCacheRef.current.delete(`${existing.id}@${existing.mtimeMs}`);
              updatedAssetsMap.set(existing.id, {
                ...existing,
                sizeBytes: sf.sizeBytes,
                mtimeMs: sf.mtimeMs,
                url: `/project-assets/${sf.relPath.split('/').map(encodeURIComponent).join('/')}?t=${sf.mtimeMs}`,
              });
              delete updatedAuditsMap[existing.id];
              syncedCount++;
            }
          }
        }
      }

      const nextAssets = assets.map((a) => updatedAssetsMap.get(a.id) || a);
      setAssets(nextAssets);
      setAudits(updatedAuditsMap);
      editedMapRef.current = {};
      setEditedMap({});
      setUndoStack({});
      syncReportToDisk(nextAssets, updatedAuditsMap, notesRef.current);
      showToast(
        syncedCount > 0
          ? `Đã lưu ${entries.length} PNG & tự đồng bộ ${syncedCount} full_strip/spritesheet`
          : `Đã lưu ${entries.length} ảnh PNG & đồng bộ báo cáo QA`
      );
    } catch (err) {
      showToast(`Lỗi khi lưu ảnh: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  }, [editedMap, assets, showToast, syncReportToDisk]);

  // Keyboard shortcuts matching Figma + Pixel Editor
  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveAll();
        return;
      }
      if (workspaceMode !== 'canvas') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (pixelSelection && pixelSelection.pixels.length > 0) {
          e.preventDefault();
          handleEraseSelectedPixels();
        }
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (pixelSelection && pixelSelection.pixels.length > 0) {
          e.preventDefault();
          const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
          handleNudgeSelectedPixels(dx, dy);
          return;
        }
      }

      const k = e.key.toLowerCase();
      if (e.key === 'Escape') {
        if (pixelSelection) setPixelSelection(null);
        else handleSelectTool('select');
      } else if (k === 'v') handleSelectTool('select');
      else if (k === 'h') handleSelectTool('pan');
      else if (k === 'b') handleSelectTool('pencil');
      else if (k === 'e') handleSelectTool('eraser');
      else if (k === 'p') handleSelectTool('pixelSelect');
      else if (k === 'i') handleSelectTool('eyedropper');
      else if (k === 'm') handleSelectTool('measure');
      else if (k === 'c') handleSelectTool('pin');
      else if (k === 'g') setGrayscaleMode((v) => !v);
      else if (k === 'o') setShowOnionSkin((v) => !v);
      else if (e.key === "'") setShowPixelGrid((v) => !v);
      else if (e.key === ';') setShowCellGuides((v) => !v);
      else if (e.key === '0') handleZoomToFit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleZoomToFit,
    handleUndo,
    handleSaveAll,
    handleEraseSelectedPixels,
    handleNudgeSelectedPixels,
    handleSelectTool,
    pixelSelection,
    setGrayscaleMode,
    setShowOnionSkin,
    setShowPixelGrid,
    setShowCellGuides,
    workspaceMode,
  ]);

  const handleSelectAsset = useCallback(
    (assetId, multi = false) => {
      setHighlightedColorHex(null);
      const targetAsset = assetsById.get(assetId);
      if (targetAsset) {
        const { familyId } = parseAssetFamily(targetAsset);
        if (familyId !== activeFamilyId) {
          setActiveFamilyId(familyId);
          setActiveTierFilter('all');
          setPositions({});
        }
        setFocusedPackKey(`${targetAsset.pack} / ${targetAsset.character}`);
      }
      setSelectedIds((prev) => {
        if (!multi) {
          if (prev.length === 1 && prev[0] === assetId) return prev;
          return [assetId];
        }
        if (prev.includes(assetId)) return prev.filter((id) => id !== assetId);
        return [...prev, assetId];
      });
    },
    [assetsById, activeFamilyId, setActiveFamilyId, setActiveTierFilter, setPositions, setFocusedPackKey, setSelectedIds]
  );

  const handleSelectMany = useCallback(
    (ids, additive = false) => {
      setHighlightedColorHex(null);
      setSelectedIds((prev) => {
        if (!additive) return ids;
        const set = new Set(prev);
        for (const id of ids) set.add(id);
        return Array.from(set);
      });
    },
    [setSelectedIds]
  );

  const handleUpdatePositions = useCallback(
    (updates) => {
      setPositions((prev) => ({ ...prev, ...updates }));
    },
    [setPositions]
  );

  const handleToggleHide = useCallback(
    (assetId) => {
      setHiddenIdsArray((prev) => {
        const next = new Set(prev);
        if (next.has(assetId)) next.delete(assetId);
        else next.add(assetId);
        return Array.from(next);
      });
    },
    [setHiddenIdsArray]
  );

  const handleToggleGroupHide = useCallback(
    (ids, shouldShow) => {
      setHiddenIdsArray((prev) => {
        const next = new Set(prev);
        for (const id of ids) {
          if (shouldShow) next.delete(id);
          else next.add(id);
        }
        return Array.from(next);
      });
    },
    [setHiddenIdsArray]
  );

  const handleAddPinAtPixel = useCallback(
    (assetId, x, y) => {
      setSelectedIds([assetId]);
      setPendingPin({ assetId, x, y });
      setRightOpen(true);
      handleSelectTool('select');
    },
    [setSelectedIds, setRightOpen, handleSelectTool]
  );

  const handleAddNote = useCallback(
    ({ assetId, assetIds, kind, text, x, y }) => {
      const targets = Array.isArray(assetIds) && assetIds.length > 0 ? assetIds : [assetId];
      const now = Date.now();
      const createdAt = new Date().toISOString();
      const created = targets.map((id, idx) => ({
        id: `${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        assetId: id,
        kind,
        text,
        x: targets.length === 1 ? x : null,
        y: targets.length === 1 ? y : null,
        createdAt,
      }));
      persistNotes([...created, ...notes]);
      showToast(
        targets.length > 1 ? `Đã lưu ghi chú cho ${targets.length} ảnh` : 'Đã lưu ghi chú'
      );
    },
    [notes, persistNotes, showToast]
  );

  const handleUpdateNotes = useCallback(
    (noteIds, patch) => {
      const idSet = new Set(Array.isArray(noteIds) ? noteIds : [noteIds]);
      const next = notes.map((n) =>
        idSet.has(n.id) ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
      );
      persistNotes(next);
      showToast(idSet.size > 1 ? `Đã cập nhật ${idSet.size} ghi chú` : 'Đã cập nhật ghi chú');
    },
    [notes, persistNotes, showToast]
  );

  const handleDeleteNotes = useCallback(
    (noteIds) => {
      const idSet = new Set(Array.isArray(noteIds) ? noteIds : [noteIds]);
      persistNotes(notes.filter((n) => !idSet.has(n.id)));
      showToast(idSet.size > 1 ? `Đã xóa ${idSet.size} ghi chú` : 'Đã xóa ghi chú');
    },
    [notes, persistNotes, showToast]
  );

  const handleExportReport = useCallback(async () => {
    const md = buildReportMarkdown(assets, audits, notes);
    navigator.clipboard?.writeText(md).catch(() => {});

    try {
      const resp = await fetch('/api/export-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown: md }),
      });
      if (resp.ok) {
        // Clear old note history from UI, localStorage, and reviews.json after exporting QA report
        setNotes([]);
        try {
          localStorage.removeItem('sprite_studio_notes');
        } catch {}
        fetch('/api/reviews', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: [] }),
        }).catch(() => {});
        showToast('Đã xuất sprite-qa-report.md, copy và xóa lịch sử ghi chú cũ');
        return;
      }
    } catch {}

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sprite-qa-report.md';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã tải sprite-qa-report.md và copy nội dung');
  }, [assets, audits, notes, showToast]);

  const notesByAsset = useMemo(() => {
    const map = {};
    for (const n of notes) {
      if (!map[n.assetId]) map[n.assetId] = [];
      map[n.assetId].push(n);
    }
    return map;
  }, [notes]);

  const selectedAssets = useMemo(
    () => selectedIds.map((id) => assetsById.get(id)).filter(Boolean),
    [selectedIds, assetsById]
  );

  const issueAssetCount = useMemo(
    () => assets.filter((a) => audits[a.id]?.issues?.length > 0).length,
    [assets, audits]
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--bg-app)] text-[var(--text-main)] overflow-hidden">
      <TopToolbar
        workspaceMode={workspaceMode}
        setWorkspaceMode={setWorkspaceMode}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        activeTool={activeTool}
        setActiveTool={handleSelectTool}
        brushColor={brushColor}
        setBrushColor={setBrushColor}
        canUndo={Object.values(undoStack).some((s) => s && s.length > 0)}
        onUndo={handleUndo}
        dirtyCount={Object.keys(editedMap).length}
        isSaving={isSaving}
        onSaveAll={handleSaveAll}
        zoom={zoom}
        onSetZoom={setZoom}
        onZoomToFit={handleZoomToFit}
        onAutoArrange={handleResetPositions}
        onRefreshAssets={() => fetchAssets(includeScratch, true)}
        onAuditAll={handleAuditAllWorkspace}
        isAuditingAll={isAuditingAll}
        isRefreshing={isRefreshing}
        showPixelGrid={showPixelGrid}
        setShowPixelGrid={setShowPixelGrid}
        showCellGuides={showCellGuides}
        setShowCellGuides={setShowCellGuides}
        showOnionSkin={showOnionSkin}
        setShowOnionSkin={setShowOnionSkin}
        grayscaleMode={grayscaleMode}
        setGrayscaleMode={setGrayscaleMode}
        showAuditOverlay={showAuditOverlay}
        setShowAuditOverlay={setShowAuditOverlay}
        focusPackOnly={focusPackOnly}
        onToggleFocusPack={handleToggleFocusPack}
        hideLargePreviews={hideLargePreviews}
        onToggleHideLargePreviews={() => setHideLargePreviews((v) => !v)}
        bgMode={bgMode}
        setBgMode={setBgMode}
        selectedCount={selectedAssets.length}
        onOpenCompare={() => setCompareOpen(true)}
        onExportReport={handleExportReport}
        leftOpen={leftOpen}
        setLeftOpen={setLeftOpen}
        rightOpen={rightOpen}
        setRightOpen={setRightOpen}
        totalFamilies={families.length}
        issueAssetCount={issueAssetCount}
      />

      <div className="flex-1 flex min-h-0 relative">
        {leftOpen && (
          <LeftLayersPanel
            families={families}
            customGroups={customGroups}
            groupFilter={groupFilter}
            setGroupFilter={setGroupFilter}
            activeFamilyId={resolvedFamilyId}
            activeTierFilter={activeTierFilter}
            audits={audits}
            notesByAsset={notesByAsset}
            selectedIds={selectedIds}
            hiddenIds={hiddenIds}
            onOpenFamilyCanvas={handleOpenFamilyCanvas}
            onOpenFamilyPlayground={handleOpenFamilyPlayground}
            onSelectAsset={(id, multi) => {
              handleSelectAsset(id, multi);
              if (!multi) {
                setWorkspaceMode('canvas');
                handleFocusAsset(id);
              }
            }}
            onFocusAsset={handleFocusAsset}
            onToggleHide={handleToggleHide}
            onToggleGroupHide={handleToggleGroupHide}
            includeScratch={includeScratch}
            onToggleScratch={setIncludeScratch}
            categoryFilter={categoryFilter}
            setCategoryFilter={setCategoryFilter}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            sortMode={sortMode}
            setSortMode={setSortMode}
            onAutoArrange={handleResetPositions}
          />
        )}

        {workspaceMode === 'gallery' && (
          <FamilyGalleryView
            families={families}
            activeFamilyId={resolvedFamilyId}
            customGroups={customGroups}
            groupFilter={groupFilter}
            setGroupFilter={setGroupFilter}
            onCreateGroup={handleCreateGroup}
            onDeleteGroup={handleDeleteGroup}
            onToggleFamilyGroup={handleToggleFamilyGroup}
            onOpenCanvas={handleOpenFamilyCanvas}
            onOpenPlayground={handleOpenFamilyPlayground}
          />
        )}

        {workspaceMode === 'playtest' && (
          <Suspense fallback={<LazyPanelFallback label="Đang tải bộ giả lập Animation..." />}>
            <AnimationPlayground
              families={families}
              activeFamilyId={resolvedFamilyId}
              onSelectFamily={setActiveFamilyId}
              editedMap={editedMap}
            />
          </Suspense>
        )}

        {workspaceMode === 'canvas' && (
          <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
            {/* Active Family Focus Bar (Quick Tier Tabs + Group Tagging + Playtest) */}
            {focusPackOnly && activeFamily && (
              <div className="px-2 py-1.5 sm:px-3 bg-[var(--bg-panel)] border-b border-[var(--border-main)] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 shrink-0 z-10">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('gallery')}
                    className="px-1.5 py-0.5 rounded text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)] flex items-center gap-1"
                    title="Quay lại Thư viện Nhân vật"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Thư viện</span>
                  </button>
                  <span className="text-[var(--border-main)]">/</span>
                  <span className="text-xs font-semibold text-[var(--text-main)] truncate">
                    {activeFamily.name}
                  </span>

                  {/* Quick Tier Tabs */}
                  {activeFamily.tiers.length > 1 && (
                    <div className="flex items-center bg-[var(--bg-panel-alt)] border border-[var(--border-main)] rounded p-0.5 gap-0.5 ml-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTierFilter('all');
                          setPositions({});
                        }}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          activeTierFilter === 'all'
                            ? 'bg-[#0d99ff] text-white'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        Cả {activeFamily.tiers.length} Tier
                      </button>
                      {activeFamily.tiers.map((t) => (
                        <button
                          key={t.tier}
                          type="button"
                          onClick={() => {
                            setActiveTierFilter(t.tier);
                            setPositions({});
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            Number(activeTierFilter) === t.tier
                              ? 'bg-[#0d99ff] text-white'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                        >
                          Tier {t.tier}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-mono text-[var(--text-dim)]">
                    {canvasAssets.length} ảnh đang hiện
                  </span>

                  {/* Quick custom group tagger */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setCanvasGroupMenuOpen((v) => !v)}
                      className="px-2 py-0.5 rounded border border-[var(--border-main)] bg-[var(--bg-panel-alt)] hover:bg-[var(--bg-hover)] text-[11px] text-[var(--text-sub)] flex items-center gap-1"
                    >
                      <Tag className="w-3 h-3" />
                      <span>Nhóm</span>
                    </button>
                    {canvasGroupMenuOpen && (
                      <div className="absolute right-0 mt-1 w-44 rounded-md border border-[var(--border-main)] bg-[var(--bg-panel)] shadow-xl p-1 z-30">
                        {customGroups.length === 0 ? (
                          <div className="text-[10px] text-[var(--text-dim)] p-1.5">
                            Tạo nhóm mới trong mục Thư viện.
                          </div>
                        ) : (
                          customGroups.map((g) => {
                            const inGrp = (g.members || []).includes(activeFamily.id);
                            return (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => handleToggleFamilyGroup(g.id, activeFamily.id)}
                                className="w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded text-[11px] text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: g.color || '#0d99ff' }}
                                  />
                                  <span className="truncate">{g.name}</span>
                                </span>
                                {inGrp && <Check className="w-3 h-3 text-[#0d99ff] shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {activeFamily.playable && (
                    <button
                      type="button"
                      onClick={() => handleOpenFamilyPlayground(activeFamily.id)}
                      className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium flex items-center gap-1 transition-colors"
                    >
                      <Play className="w-3 h-3" />
                      <span>Giả lập</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <Suspense fallback={<LazyPanelFallback label="Đang tải Canvas chỉnh sửa..." />}>
              <CanvasWorkspace
                assets={canvasAssets}
                sections={canvasSections}
                positions={effectivePositions}
                scaleFactors={scaleFactors}
                audits={audits}
                notesByAsset={notesByAsset}
                selectedIds={selectedIds}
                hiddenIds={hiddenIds}
                activeTool={activeTool}
                zoom={zoom}
                setZoom={setZoom}
                pan={pan}
                setPan={setPan}
                bgMode={bgMode}
                showPixelGrid={showPixelGrid}
                showCellGuides={showCellGuides}
                showOnionSkin={showOnionSkin}
                grayscaleMode={grayscaleMode}
                showAuditOverlay={showAuditOverlay}
                highlightedColorHex={highlightedColorHex}
                editedMap={editedMap}
                pixelSelection={pixelSelection}
                brushColor={brushColor}
                savedPalette={savedPalette}
                onSelectAsset={handleSelectAsset}
                onSelectMany={handleSelectMany}
                onClearSelection={handleClearSelection}
                onUpdatePositions={handleUpdatePositions}
                onAddPinAtPixel={handleAddPinAtPixel}
                onPickColor={handlePickColor}
                onSaveColor={handleSaveColor}
                onRemoveSavedColor={handleRemoveSavedColor}
                onSaveSpritePalette={handleSaveSpritePalette}
                onPaintPixels={handlePaintPixels}
                onSelectPixels={handleSelectPixels}
                onApplyMovedImage={handleApplyMovedImage}
                onFillSelectedPixels={handleFillSelectedPixels}
                onEraseSelectedPixels={handleEraseSelectedPixels}
                onClearPixelSelection={handleClearPixelSelection}
                containerRef={canvasContainerRef}
              />
            </Suspense>
          </div>
        )}

        {workspaceMode === 'canvas' && rightOpen && (
          <Suspense fallback={null}>
            <RightInspectorPanel
              selectedAssets={selectedAssets}
              allAssets={canvasAssets}
              audits={audits}
              notes={notes}
              pendingPin={pendingPin}
              onClearPendingPin={() => setPendingPin(null)}
              onAddNote={handleAddNote}
              onUpdateNotes={handleUpdateNotes}
              onDeleteNote={handleDeleteNotes}
              onSelectAsset={(id, multi) => {
                handleSelectAsset(id, multi);
                handleFocusAsset(id);
              }}
              highlightedColorHex={highlightedColorHex}
              setHighlightedColorHex={setHighlightedColorHex}
              showAuditOverlay={showAuditOverlay}
              setShowAuditOverlay={setShowAuditOverlay}
              grayscaleMode={grayscaleMode}
              bgMode={bgMode}
              brushColor={brushColor}
              setBrushColor={setBrushColor}
              onSaveColor={handleSaveColor}
              onSaveSpritePalette={handleSaveSpritePalette}
              onAutoFixIssue={handleAutoFixIssue}
              onSelectIssuePixels={handleSelectIssuePixels}
              onOpenCompare={() => setCompareOpen(true)}
            />
          </Suspense>
        )}

        {toast && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-50 bg-[#0d99ff] text-white text-xs font-medium px-3 py-1.5 rounded shadow-lg pointer-events-none">
            {toast}
          </div>
        )}
      </div>

      {compareOpen && selectedAssets.length >= 2 && (
        <Suspense fallback={null}>
          <CompareModal
            assets={selectedAssets}
            audits={audits}
            bgMode={bgMode}
            onClose={() => setCompareOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
