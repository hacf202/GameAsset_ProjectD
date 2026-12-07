export const SORT_MODES = [
  { id: 'smart', label: 'Tự động (Pipeline)' },
  { id: 'recent', label: 'Mới chỉnh sửa' },
  { id: 'issues', label: 'Ưu tiên lỗi QA' },
  { id: 'alpha', label: 'Tên A-Z' },
];

export const CATEGORY_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'spritesheet', label: 'Sheet' },
  { id: 'strip', label: 'Strip' },
  { id: 'part', label: 'Vũ khí / Đạn' },
  { id: 'master', label: 'Master' },
  { id: 'concept', label: 'Concept' },
  { id: 'sequence', label: 'Anim' },
];

export const PACK_TYPE_LABELS = {
  animated: 'Bộ Animation',
  roster: 'Concept Roster',
  reference: 'Tham chiếu / Khác',
};

const PACK_TIER_RANK = {
  animated: 0,
  roster: 1,
  reference: 2,
};

const ROLE_ORDER = {
  reference: 0,
  options: 0,
  grayscale: 0,
  concept: 1,
  master: 2,
  spritesheet: 3,
  weapon: 4,
  projectile: 5,
  strip: 6,
  sequence: 7,
  frame: 8,
  preview: 9,
};

const ANIM_ORDER = {
  idle: 0,
  walk: 1,
  attack: 2,
  die: 3,
  full: 4,
};

export function matchesCategoryFilter(asset, categoryFilter) {
  if (categoryFilter === 'all') return true;
  if (categoryFilter === 'part') {
    return asset.category === 'weapon' || asset.category === 'projectile';
  }
  if (categoryFilter === 'concept') {
    return ['concept', 'options', 'grayscale', 'reference', 'preview'].includes(asset.category);
  }
  if (categoryFilter === 'sequence') {
    return asset.category === 'sequence' || asset.category === 'frame';
  }
  return asset.category === categoryFilter;
}

export function computeScaleFactor(asset, audit) {
  const w = audit?.width || asset?.width || 32;
  const h = audit?.height || asset?.height || 32;
  if (['preview', 'options', 'grayscale', 'reference'].includes(asset?.category)) return 1;
  if (w > 500 && h > 100) return 1;
  if (w <= 20 && h <= 20) return 5;
  if (w <= 48 && h <= 48) return 4;
  if (h <= 48) return 3;
  if (w <= 360 && h <= 240) return 2;
  return 1;
}

function getAuditSeverityRank(audit) {
  if (!audit) return 3;
  if (audit.status === 'error') return 0;
  if (audit.status === 'warn') return 1;
  return 2;
}

function getAssetActionRank(asset) {
  if (asset.animAction && asset.animAction in ANIM_ORDER) {
    return ANIM_ORDER[asset.animAction];
  }
  const lower = (asset.name || '').toLowerCase();
  if (lower.includes('idle')) return 0;
  if (lower.includes('walk') || lower.includes('run')) return 1;
  if (lower.includes('attack') || lower.includes('cast')) return 2;
  if (lower.includes('die') || lower.includes('death')) return 3;
  if (lower.includes('full') || lower.includes('all')) return 4;
  return 5;
}

export function getAssetRoleRank(asset) {
  return ROLE_ORDER[asset?.category] ?? 8;
}

export function compareAssetsSmart(a, b, audits = {}, sortMode = 'smart') {
  if (sortMode === 'alpha') {
    return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
  }

  if (sortMode === 'recent') {
    const dt = (b.mtimeMs || 0) - (a.mtimeMs || 0);
    if (dt !== 0) return dt;
  } else if (sortMode === 'issues') {
    const sa = getAuditSeverityRank(audits[a.id]);
    const sb = getAuditSeverityRank(audits[b.id]);
    if (sa !== sb) return sa - sb;
  }

  const ra = getAssetRoleRank(a);
  const rb = getAssetRoleRank(b);
  if (ra !== rb) return ra - rb;

  if (a.category === 'concept' && b.category === 'concept') {
    const ia = a.conceptMeta?.index ?? 999;
    const ib = b.conceptMeta?.index ?? 999;
    if (ia !== ib) return ia - ib;
  }

  if (a.category === 'strip' || b.category === 'strip' || a.category === 'sequence' || b.category === 'sequence') {
    const aa = getAssetActionRank(a);
    const ab = getAssetActionRank(b);
    if (aa !== ab) return aa - ab;
  }

  return (a.relPath || '').localeCompare(b.relPath || '', undefined, { numeric: true });
}

export function inferGroupPackType(groupPath, items) {
  const explicit = items.find((i) => i.packType)?.packType;
  if (explicit) return explicit;
  const hasAnim = items.some((i) => ['spritesheet', 'strip', 'sequence'].includes(i.category));
  const conceptCount = items.filter((i) => i.category === 'concept').length;
  if (items.some((i) => i.isRosterPack) || (!hasAnim && conceptCount >= 3)) return 'roster';
  if (hasAnim && !String(groupPath).startsWith('scratch')) return 'animated';
  return 'reference';
}

export function groupAndSortFolders(assets, audits = {}, sortMode = 'smart', keySelector = (a) => a.group) {
  const getKey =
    typeof keySelector === 'function' ? keySelector : (a) => a?.[keySelector || 'group'];
  const map = new Map();
  for (const asset of assets) {
    const key = getKey(asset);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(asset);
  }

  const folders = [];
  for (const [group, rawItems] of map.entries()) {
    const packType = inferGroupPackType(group, rawItems);
    const items = [...rawItems].sort((a, b) => compareAssetsSmart(a, b, audits, sortMode));
    let maxMtimeMs = 0;
    let errorCount = 0;
    let warnCount = 0;
    let packLabel = null;

    for (const item of items) {
      if ((item.mtimeMs || 0) > maxMtimeMs) maxMtimeMs = item.mtimeMs || 0;
      if (!packLabel && (item.packLabel || item.packName)) {
        packLabel = item.packLabel || item.packName;
      }
      const st = audits[item.id]?.status;
      if (st === 'error') errorCount += 1;
      else if (st === 'warn') warnCount += 1;
    }

    const issueCount = errorCount + warnCount;
    const shortName = group.split('/').pop() || group;
    const title = packLabel && packLabel !== shortName ? `${group} (${packLabel})` : group;

    folders.push({
      group,
      title,
      packLabel: packLabel || shortName,
      packType,
      tierLabel: PACK_TYPE_LABELS[packType] || PACK_TYPE_LABELS.reference,
      tierRank: PACK_TIER_RANK[packType] ?? 2,
      maxMtimeMs,
      errorCount,
      warnCount,
      issueCount,
      items,
    });
  }

  folders.sort((a, b) => {
    if (sortMode === 'recent') {
      const dt = b.maxMtimeMs - a.maxMtimeMs;
      if (dt !== 0) return dt;
      if (a.tierRank !== b.tierRank) return a.tierRank - b.tierRank;
    } else if (sortMode === 'issues') {
      if (b.errorCount !== a.errorCount) return b.errorCount - a.errorCount;
      if (b.issueCount !== a.issueCount) return b.issueCount - a.issueCount;
      if (a.tierRank !== b.tierRank) return a.tierRank - b.tierRank;
    } else if (sortMode === 'smart') {
      if (a.tierRank !== b.tierRank) return a.tierRank - b.tierRank;
    }
    return a.group.localeCompare(b.group, undefined, { numeric: true });
  });

  return folders;
}

function layoutPackCardContents(folder, audits) {
  const { items, packType } = folder;
  const SECTION_PAD_X = 28;
  const SECTION_TOP_PAD = 48;
  const ITEM_GAP_X = 24;
  const ITEM_GAP_Y = 34;
  const TIER_GAP_Y = 42;
  const DEFAULT_MAX_W = packType === 'roster' ? 920 : 1760;

  let localY = SECTION_TOP_PAD;
  let maxRight = 460;
  const placements = [];
  const localScales = {};

  const placeRows = (groupItems, wrapWidth = DEFAULT_MAX_W, fixedCols = 0) => {
    if (groupItems.length === 0) return;
    const rows = [];
    let curRow = [];
    let rowW = SECTION_PAD_X;

    for (const item of groupItems) {
      const audit = audits[item.id];
      const sf = computeScaleFactor(item, audit);
      localScales[item.id] = sf;
      const dispW = (audit?.width || item.width || 32) * sf;
      const dispH = (audit?.height || item.height || 32) * sf;

      const hitColLimit = fixedCols > 0 && curRow.length >= fixedCols;
      const hitWidthLimit = fixedCols === 0 && curRow.length > 0 && (rowW + dispW > wrapWidth || dispW > 900);
      if (hitColLimit || hitWidthLimit) {
        rows.push(curRow);
        curRow = [];
        rowW = SECTION_PAD_X;
      }
      curRow.push({ item, dispW, dispH });
      rowW += dispW + ITEM_GAP_X;
    }
    if (curRow.length > 0) rows.push(curRow);

    for (const row of rows) {
      const rowMaxH = Math.max(...row.map((r) => r.dispH + 20));
      let curX = SECTION_PAD_X;
      for (const entry of row) {
        const vOffset = Math.max(0, Math.round((rowMaxH - 20 - entry.dispH) / 2));
        placements.push({
          id: entry.item.id,
          relX: curX,
          relY: localY + vOffset,
        });
        maxRight = Math.max(maxRight, curX + entry.dispW);
        curX += entry.dispW + ITEM_GAP_X;
      }
      localY += rowMaxH + ITEM_GAP_Y;
    }
  };

  const placeTier = (groupItems, wrapWidth = DEFAULT_MAX_W, fixedCols = 0) => {
    if (groupItems.length === 0) return;
    placeRows(groupItems, wrapWidth, fixedCols);
    localY += TIER_GAP_Y - ITEM_GAP_Y;
  };

  if (packType === 'roster') {
    const concepts = items
      .filter((i) => ['concept', 'master', 'reference', 'options', 'grayscale'].includes(i.category))
      .sort((a, b) => compareAssetsSmart(a, b, audits, 'smart'));
    const rest = items
      .filter((i) => !concepts.includes(i))
      .sort((a, b) => compareAssetsSmart(a, b, audits, 'smart'));

    placeTier(concepts, 960, concepts.length >= 10 ? 5 : 0);
    placeTier(rest, 1600);
  } else {
    const refItems = items.filter((i) =>
      ['reference', 'options', 'grayscale', 'concept'].includes(i.category)
    );
    const coreAndParts = items.filter((i) =>
      ['spritesheet', 'master', 'weapon', 'projectile'].includes(i.category)
    );
    const stripItems = items.filter((i) => i.category === 'strip');
    const sequenceItems = items.filter((i) => i.category === 'sequence');
    const frameItems = items.filter((i) => i.category === 'frame');
    const previewItems = items.filter((i) => i.category === 'preview');

    placeTier(refItems);
    placeTier(coreAndParts);
    placeTier(stripItems);
    placeTier(sequenceItems);

    if (frameItems.length > 0) {
      const framesByFolder = new Map();
      for (const f of frameItems) {
        if (!framesByFolder.has(f.group)) framesByFolder.set(f.group, []);
        framesByFolder.get(f.group).push(f);
      }
      for (const folderFrames of framesByFolder.values()) {
        placeRows(folderFrames);
      }
      localY += TIER_GAP_Y - ITEM_GAP_Y;
    }

    placeTier(previewItems, 1800);
  }

  const secW = Math.max(460, maxRight + SECTION_PAD_X);
  const secH = Math.max(180, localY + 14);
  return { secW, secH, placements, localScales };
}

/**
 * Automatically arrange visible workspace assets into a smart 2D Swimlane Grid:
 * - Animated hero packs wrap cleanly into a balanced multi-row 2D board (~3 packs per row).
 * - Concept roster galleries align in dedicated 5-column grids on their own tier.
 * - Assets inside each pack follow production hierarchy: Ref/Sheet/Parts -> Strips -> Preview.
 */
export function buildSmartWorkspaceLayout(
  assets,
  audits = {},
  hiddenIds = new Set(),
  options = {}
) {
  const { sortMode = 'smart' } = options;
  const visible = assets.filter((a) => !hiddenIds.has(a.id));
  const sortedPacks = groupAndSortFolders(
    visible,
    audits,
    sortMode,
    (asset) => `${asset.pack} / ${asset.character}`
  );

  const START_X = 40;
  const START_Y = 40;
  const SECTION_GAP_X = 64;
  const SECTION_GAP_Y = 76;
  const SWIMLANE_GAP_Y = 128;
  const MAX_LANE_WIDTH = 5600;

  const positions = {};
  const scaleFactors = {};
  const sections = [];

  let cursorX = START_X;
  let cursorY = START_Y;
  let rowMaxH = 0;
  let prevTier = null;

  for (const folder of sortedPacks) {
    const card = layoutPackCardContents(folder, audits);
    Object.assign(scaleFactors, card.localScales);

    const tierChanged = sortMode === 'smart' && prevTier !== null && prevTier !== folder.packType;
    const rowFull = cursorX > START_X && cursorX + card.secW > MAX_LANE_WIDTH;

    if (tierChanged) {
      cursorX = START_X;
      cursorY += rowMaxH + SWIMLANE_GAP_Y;
      rowMaxH = 0;
    } else if (rowFull) {
      cursorX = START_X;
      cursorY += rowMaxH + SECTION_GAP_Y;
      rowMaxH = 0;
    }

    const secX = cursorX;
    const secY = cursorY;

    for (const p of card.placements) {
      positions[p.id] = {
        x: secX + p.relX,
        y: secY + p.relY,
      };
    }

    sections.push({
      id: folder.group,
      label: folder.packLabel && folder.packLabel !== folder.group ? `${folder.group} (${folder.packLabel})` : folder.group,
      tierLabel: folder.tierLabel,
      packType: folder.packType,
      issueCount: folder.issueCount,
      x: secX,
      y: secY,
      w: card.secW,
      h: card.secH,
      count: folder.items.length,
    });

    cursorX += card.secW + SECTION_GAP_X;
    rowMaxH = Math.max(rowMaxH, card.secH);
    prevTier = folder.packType;
  }

  return { positions, scaleFactors, sections };
}

export function parseAssetFamily(asset) {
  if (asset?.familyId && typeof asset?.tier === 'number') {
    return { familyId: asset.familyId, tier: asset.tier };
  }
  const raw = String(asset?.pack || asset?.group || 'Root');
  const m = raw.match(/^(.*)_t([23])$/i);
  if (m) return { familyId: m[1], tier: Number(m[2]) };
  return { familyId: raw, tier: 1 };
}

export function formatFamilyDisplayName(familyId) {
  if (!familyId) return 'Unknown';
  return String(familyId)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function pickStripByAction(items, action) {
  return (
    items.find((i) => i.category === 'strip' && i.animAction === action) ||
    items.find((i) => i.category === 'strip' && (i.name || '').toLowerCase().includes(action)) ||
    null
  );
}

/**
 * Group workspace assets into unified Hero Families (combining <base>, <base>_t2, <base>_t3).
 */
export function buildHeroFamilies(assets, audits = {}, sortMode = 'smart') {
  const familyMap = new Map();

  for (const asset of assets) {
    const { familyId, tier } = parseAssetFamily(asset);
    if (!familyMap.has(familyId)) {
      familyMap.set(familyId, {
        id: familyId,
        rawItems: [],
        tierMap: new Map(),
      });
    }
    const fam = familyMap.get(familyId);
    fam.rawItems.push(asset);
    if (!fam.tierMap.has(tier)) {
      fam.tierMap.set(tier, {
        tier,
        pack: asset.pack,
        items: [],
      });
    }
    fam.tierMap.get(tier).items.push(asset);
  }

  const families = [];
  for (const fam of familyMap.values()) {
    const tiers = Array.from(fam.tierMap.values())
      .sort((a, b) => a.tier - b.tier)
      .map((t) => {
        const sortedItems = [...t.items].sort((a, b) => compareAssetsSmart(a, b, audits, 'smart'));
        const idle = pickStripByAction(sortedItems, 'idle');
        const walk = pickStripByAction(sortedItems, 'walk');
        const attack = pickStripByAction(sortedItems, 'attack');
        const die = pickStripByAction(sortedItems, 'die');
        const full = pickStripByAction(sortedItems, 'full');
        const previewAsset = sortedItems.find((i) => i.category === 'preview') || null;
        const spritesheet = sortedItems.find((i) => i.category === 'spritesheet') || null;
        const thumbnailAsset =
          idle || spritesheet || sortedItems.find((i) => i.category === 'concept' || i.category === 'master') || sortedItems[0] || null;
        const packLabel =
          sortedItems.find((i) => i.packName)?.packName ||
          formatFamilyDisplayName(t.pack);

        return {
          tier: t.tier,
          pack: t.pack,
          label: `Tier ${t.tier}`,
          packLabel,
          items: sortedItems,
          strips: { idle, walk, attack, die, full },
          spritesheet,
          previewAsset,
          thumbnailAsset,
          playable: Boolean(idle || walk || attack || die),
        };
      });

    const allItems = fam.rawItems;
    const packType = inferGroupPackType(fam.id, allItems);
    let maxMtimeMs = 0;
    let errorCount = 0;
    let warnCount = 0;
    let auditedCount = 0;

    for (const item of allItems) {
      if ((item.mtimeMs || 0) > maxMtimeMs) maxMtimeMs = item.mtimeMs || 0;
      const rep = audits[item.id];
      if (rep) {
        auditedCount += 1;
        if (rep.status === 'error') errorCount += 1;
        else if (rep.status === 'warn') warnCount += 1;
      }
    }

    const t1 = tiers.find((t) => t.tier === 1) || tiers[0];
    const highestTier = tiers[tiers.length - 1];
    const thumbnailAsset = t1?.thumbnailAsset || highestTier?.thumbnailAsset || allItems[0] || null;

    families.push({
      id: fam.id,
      name: formatFamilyDisplayName(fam.id),
      packType,
      tierLabel: PACK_TYPE_LABELS[packType] || PACK_TYPE_LABELS.reference,
      tierRank: PACK_TIER_RANK[packType] ?? 2,
      tiers,
      tierCount: tiers.length,
      hasMultiTier: tiers.length > 1,
      hasFull3Tiers: tiers.some((t) => t.tier === 1) && tiers.some((t) => t.tier === 2) && tiers.some((t) => t.tier === 3),
      playable: tiers.some((t) => t.playable),
      thumbnailAsset,
      items: allItems,
      totalAssets: allItems.length,
      auditedCount,
      errorCount,
      warnCount,
      issueCount: errorCount + warnCount,
      maxMtimeMs,
    });
  }

  families.sort((a, b) => {
    if (sortMode === 'recent') {
      const dt = b.maxMtimeMs - a.maxMtimeMs;
      if (dt !== 0) return dt;
    } else if (sortMode === 'issues') {
      if (b.errorCount !== a.errorCount) return b.errorCount - a.errorCount;
      if (b.issueCount !== a.issueCount) return b.issueCount - a.issueCount;
    } else if (sortMode === 'smart') {
      if (a.tierRank !== b.tierRank) return a.tierRank - b.tierRank;
      if (b.hasMultiTier !== a.hasMultiTier) return Number(b.hasMultiTier) - Number(a.hasMultiTier);
    }
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });

  return families;
}

/**
 * Compact layout for a single focused Hero Family (showing all tiers side-by-side/stacked or a single selected tier).
 */
export function buildFamilyWorkspaceLayout(
  familyAssets,
  audits = {},
  hiddenIds = new Set(),
  options = {}
) {
  const { sortMode = 'smart' } = options;
  const visible = familyAssets.filter((a) => !hiddenIds.has(a.id));

  // Group strictly by pack (each tier gets its own crisp labeled artboard card in T1 -> T2 -> T3 order)
  const tierGroups = new Map();
  for (const a of visible) {
    const key = a.pack || a.group || 'Root';
    if (!tierGroups.has(key)) {
      const { tier } = parseAssetFamily(a);
      tierGroups.set(key, { key, tier, items: [] });
    }
    tierGroups.get(key).items.push(a);
  }

  const ordered = Array.from(tierGroups.values()).sort((a, b) => a.tier - b.tier || a.key.localeCompare(b.key));

  const START_X = 40;
  const START_Y = 40;
  const GAP_Y = 56;

  const positions = {};
  const scaleFactors = {};
  const sections = [];

  let cursorY = START_Y;

  for (const entry of ordered) {
    const sortedItems = [...entry.items].sort((a, b) => compareAssetsSmart(a, b, audits, sortMode));
    const packType = inferGroupPackType(entry.key, sortedItems);
    let issueCount = 0;
    for (const item of sortedItems) {
      const st = audits[item.id]?.status;
      if (st === 'error' || st === 'warn') issueCount += 1;
    }
    const card = layoutPackCardContents({ items: sortedItems, packType }, audits);
    Object.assign(scaleFactors, card.localScales);

    for (const p of card.placements) {
      positions[p.id] = {
        x: START_X + p.relX,
        y: cursorY + p.relY,
      };
    }

    sections.push({
      id: entry.key,
      label: `Tier ${entry.tier} — ${formatFamilyDisplayName(entry.key)}`,
      tierLabel: PACK_TYPE_LABELS[packType] || PACK_TYPE_LABELS.reference,
      packType,
      issueCount,
      x: START_X,
      y: cursorY,
      w: card.secW,
      h: card.secH,
      count: sortedItems.length,
    });

    cursorY += card.secH + GAP_Y;
  }

  return { positions, scaleFactors, sections };
}
