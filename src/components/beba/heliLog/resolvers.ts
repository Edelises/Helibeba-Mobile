// Group / activity / category resolvers for HeliBeba Log entries.
// Mirrors iOS HeliBebaLogView.swift resolveGroup / resolveActivity / resolveActivityName / fallbackCategoryName
// step-by-step so iOS and mobile show the same category badges and icons for every log row.
//
// IMPORTANT: helibeba_log stores entries in 3 historical formats which all need to resolve:
//   • Web (current):  category = stable group id ("14"),       type = db row id, type_original = activity id_original
//   • iOS (current):  category = group_name,                   type = activity_name,    type_original = id_original
//   • iOS (old bug):  category = activity_name (wrong column), type = activity_name,    type_original = id_original

import { ActivityCategoryRow, FullHeliBebaLogEntry, GroupedActivityCategory } from './types';

// Find a category row by id, id_original, or numeric form thereof
function findCategoryRowById(rows: ActivityCategoryRow[], idStr: string): ActivityCategoryRow | undefined {
  const trimmed = idStr.trim();
  let hit = rows.find(r => r.id_original === trimmed);
  if (hit) return hit;
  hit = rows.find(r => String(r.id) === trimmed);
  if (hit) return hit;
  const n = Number(trimmed);
  if (Number.isFinite(n)) {
    hit = rows.find(r => Number(r.id_original ?? NaN) === n);
    if (hit) return hit;
    hit = rows.find(r => r.id === n);
    if (hit) return hit;
  }
  return undefined;
}

function groupContaining(row: ActivityCategoryRow, groups: GroupedActivityCategory[]): GroupedActivityCategory | undefined {
  const name = row.category_name || 'Other';
  return groups.find(g => g.name === name);
}

// Full 4-step resolve chain — returns the GROUP a log entry belongs to (or undefined).
export function resolveGroup(
  log: FullHeliBebaLogEntry,
  groups: GroupedActivityCategory[],
  rows: ActivityCategoryRow[],
): GroupedActivityCategory | undefined {
  // 1. typeOriginal — stable activity id (most reliable)
  if (log.type_original) {
    const act = findCategoryRowById(rows, log.type_original);
    if (act) {
      const grp = groupContaining(act, groups);
      if (grp) return grp;
    }
  }
  // 2. log.type — try as id, then as activity name
  if (log.type) {
    const act = findCategoryRowById(rows, log.type);
    if (act) {
      const grp = groupContaining(act, groups);
      if (grp) return grp;
    }
    const byName = rows.find(r => (r.activity_name || '').toLowerCase() === log.type.toLowerCase());
    if (byName) {
      const grp = groupContaining(byName, groups);
      if (grp) return grp;
    }
  }
  // 3. log.category — try as id, group id, group name, then activity name
  if (log.category) {
    const act = findCategoryRowById(rows, log.category);
    if (act) {
      const grp = groupContaining(act, groups);
      if (grp) return grp;
    }
    const byId = groups.find(g => g.id === log.category);
    if (byId) return byId;
    const byName = groups.find(g => g.name.toLowerCase() === log.category.toLowerCase());
    if (byName) return byName;
    const actByName = rows.find(r => (r.activity_name || '').toLowerCase() === log.category.toLowerCase());
    if (actByName) {
      const grp = groupContaining(actByName, groups);
      if (grp) return grp;
    }
  }
  // 4. log.title — last resort
  if (log.title) {
    const actByName = rows.find(r => (r.activity_name || '').toLowerCase() === log.title.toLowerCase());
    if (actByName) {
      const grp = groupContaining(actByName, groups);
      if (grp) return grp;
    }
  }
  return undefined;
}

// 6-step chain that returns the specific ACTIVITY row a log entry maps to.
export function resolveActivity(
  log: FullHeliBebaLogEntry,
  groups: GroupedActivityCategory[],
  rows: ActivityCategoryRow[],
): ActivityCategoryRow | undefined {
  const grp = resolveGroup(log, groups, rows);
  if (!grp) return undefined;

  // 1. typeOriginal
  if (log.type_original) {
    const m = grp.activities.find(a => a.id_original === log.type_original);
    if (m) return m;
  }
  // 2. log.type == activity name
  if (log.type) {
    const m = grp.activities.find(a => (a.activity_name || '').toLowerCase() === log.type.toLowerCase());
    if (m) return m;
  }
  // 3. log.title == activity name
  if (log.title) {
    const m = grp.activities.find(a => (a.activity_name || '').toLowerCase() === log.title.toLowerCase());
    if (m) return m;
  }
  // 4. log.category == activity name (legacy iOS bug)
  if (log.category) {
    const m = grp.activities.find(a => (a.activity_name || '').toLowerCase() === log.category.toLowerCase());
    if (m) return m;
  }
  // 5. Search all groups by typeOriginal in case resolveGroup picked wrong group
  if (log.type_original) {
    for (const g of groups) {
      const m = g.activities.find(a => a.id_original === log.type_original);
      if (m) return m;
    }
  }
  // 6. Search all groups by activity name (any of type/title/category)
  for (const term of [log.type, log.title, log.category].filter(Boolean) as string[]) {
    for (const g of groups) {
      const m = g.activities.find(a => (a.activity_name || '').toLowerCase() === term.toLowerCase());
      if (m) return m;
    }
  }
  return grp.activities[0];
}

// Last-resort English fallback for raw numeric group IDs 1–14, mirrors iOS fallback map.
const GROUP_FALLBACK: Record<string, string> = {
  '1':  'Essential Care & Routine Log',  '2':  'Essential Care & Routine Log',
  '3':  'Essential Care & Routine Log',  '4':  'Essential Care & Routine Log',
  '5':  'Health & Wellness Tracker',     '6':  'Health & Wellness Tracker',
  '7':  'Health & Wellness Tracker',     '8':  'Health & Wellness Tracker',
  '9':  'Growth & Milestone Journal',    '10': 'Growth & Milestone Journal',
  '11': 'Bonding & Development Log',     '12': 'Bonding & Development Log',
  '13': 'Bonding & Development Log',     '14': 'Bonding & Development Log',
};

// Resolve a raw category string (id OR name) to a readable group name.
// Falls back through categoryRows then the hardcoded GROUP_FALLBACK map.
export function fallbackCategoryName(raw: string, rows: ActivityCategoryRow[]): string {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return raw;   // already a readable name
  const byOrig = rows.find(r => r.id_original === trimmed);
  if (byOrig?.category_name) return byOrig.category_name;
  const byId = rows.find(r => String(r.id) === trimmed);
  if (byId?.category_name) return byId.category_name;
  const n = Number(trimmed);
  if (Number.isFinite(n)) {
    const m = rows.find(r => Number(r.id_original ?? NaN) === n || r.id === n);
    if (m?.category_name) return m.category_name;
  }
  return GROUP_FALLBACK[trimmed] || raw;
}

// Hardcoded English activity fallback for IDs 1-14 — used when typeDistribution
// needs a label and the categories haven't loaded yet.
const ACTIVITY_FALLBACK: Record<string, string> = {
  '1':  'Feedings', '2':  'Diaper Changes', '3':  'Bath Time', '4':  'Playtime',
  '5':  'Growth',   '6':  'Visits & Outings', '7':  'Other Key Event', '8':  'Contact Info',
  '9':  'Sleep',    '10': 'Health',         '11': 'Milestones', '12': 'Mood',
  '13': 'Temperature', '14': 'Vaccination',
};

// Resolve the human-readable ACTIVITY name (not group) for a log entry.
// Mirrors iOS resolveActivityName 6-step chain.
export function resolveActivityName(
  log: FullHeliBebaLogEntry,
  groups: GroupedActivityCategory[],
  rows: ActivityCategoryRow[],
): string {
  const byId = (idStr: string): ActivityCategoryRow | undefined => findCategoryRowById(rows, idStr);
  const byName = (s: string): ActivityCategoryRow | undefined =>
    rows.find(r => (r.activity_name || '').toLowerCase() === s.toLowerCase());

  if (log.type_original) {
    const m = byId(log.type_original) || byName(log.type_original);
    if (m?.activity_name) return m.activity_name;
  }
  if (log.type) {
    const m = byName(log.type) || byId(log.type);
    if (m?.activity_name) return m.activity_name;
  }
  if (log.category) {
    const m = byName(log.category) || byId(log.category);
    if (m?.activity_name) return m.activity_name;
  }
  if (log.title) {
    const m = byName(log.title);
    if (m?.activity_name) return m.activity_name;
  }
  // Group fallback
  const grp = resolveGroup(log, groups, rows);
  if (grp) return grp.name;
  // Hardcoded English fallback for raw IDs
  const id = log.type_original || log.type;
  if (id && ACTIVITY_FALLBACK[id]) return ACTIVITY_FALLBACK[id];
  return log.type || log.category;
}

// Quick lookup icon by category name (used when categories aren't loaded yet).
export function categoryFallbackIcon(category: string): string {
  switch (category.toLowerCase()) {
    case 'feeding': case 'breast': case 'bottle': return '🍼';
    case 'diaper': case 'nappy':                  return '💩';
    case 'sleep':  case 'nap':                    return '😴';
    case 'medicine': case 'medication':           return '💊';
    case 'play':                                  return '🎮';
    case 'milestone':                             return '🎯';
    case 'bath':                                  return '🛁';
    case 'reading': case 'read':                  return '📚';
    case 'growth':                                return '📏';
    case 'health':                                return '🩺';
    case 'hospital':                              return '🏥';
    case 'mood':                                  return '😊';
    case 'phone':                                 return '📞';
    default:                                      return '📝';
  }
}

// Build GroupedActivityCategory[] from the flat activity_categories rows.
// Order is preserved by first-seen so the UI lists groups in the same order as iOS.
export function groupCategoryRows(rows: ActivityCategoryRow[]): GroupedActivityCategory[] {
  const bucket = new Map<string, ActivityCategoryRow[]>();
  for (const r of rows) {
    const key = r.category_name || 'Other';
    if (!bucket.has(key)) bucket.set(key, []);
    bucket.get(key)!.push(r);
  }
  const seen = new Set<string>();
  const result: GroupedActivityCategory[] = [];
  for (const r of rows) {
    const key = r.category_name || 'Other';
    if (seen.has(key)) continue;
    seen.add(key);
    const activities = bucket.get(key) || [];
    const first = activities[0];
    result.push({
      id: first?.id_original || String(first?.id ?? 0),
      name: key,
      icon: first?.icon || '📝',
      color: first?.color || '#E07A5F',
      activities,
    });
  }
  return result;
}

// Parse height / weight from a notes string.
// Accepts the web canonical "Length/Height: 52 cm | Weight: 3.5 kg" and common legacy variants.
export function parseHeightCm(text: string): number | null {
  if (!text) return null;
  const patterns = [
    /Length\/Height:\s*(\d+(?:\.\d+)?)\s*cm/i,
    /(?:height|length)[:\s]+(\d+(?:\.\d+)?)\s*cm/i,
    /(\d+(?:\.\d+)?)\s*cm/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m && m[1]) return parseFloat(m[1]);
  }
  return null;
}

export function parseWeightKg(text: string): number | null {
  if (!text) return null;
  const patterns = [
    /Weight:\s*(\d+(?:\.\d+)?)\s*kg/i,
    /weight[:\s]+(\d+(?:\.\d+)?)\s*kg/i,
    /(\d+(?:\.\d+)?)\s*kg/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m && m[1]) return parseFloat(m[1]);
  }
  // grams fallback
  const g = text.match(/(\d+)\s*g\b/i);
  if (g && g[1]) {
    const grams = parseFloat(g[1]);
    if (Number.isFinite(grams)) return grams / 1000;
  }
  return null;
}
