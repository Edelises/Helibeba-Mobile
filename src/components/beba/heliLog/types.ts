// Shared types for the HeliBeba Log feature.
// Mirrors iOS HeliBebaLogView.swift structs byte-for-byte so payloads match across platforms.

// activity_categories row — id_original is the stable ID across all 14 languages
export interface ActivityCategoryRow {
  id: number;
  id_original?: string | null;
  activity_name?: string | null;
  icon?: string | null;
  color?: string | null;
  category_name?: string | null;   // GROUP name e.g. "Essential Care & Routine Log"
  language?: string | null;
}

// Convenience accessor — guarantees a non-empty display string
export function activityDisplayName(a: ActivityCategoryRow): string {
  return a.activity_name || a.icon || `Activity ${a.id}`;
}

// Grouped category — UI surface (category_name groups N activity rows)
export interface GroupedActivityCategory {
  id: string;          // first id_original in group (stable)
  name: string;        // localised category_name
  icon: string;        // first activity's icon
  color: string;       // first activity's color hex
  activities: ActivityCategoryRow[];
}

// Full log entry — matches helibeba_log row + guest fields
export interface FullHeliBebaLogEntry {
  id: string;
  user_id: string;
  category: string;            // GROUP name (iOS) OR group_id (web)
  type: string;                // ACTIVITY name (iOS) OR activity row_id (web)
  title: string;
  notes?: string | null;
  timestamp: string;
  duration_minutes?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  is_guest_activity?: boolean | null;
  guest_name?: string | null;
  guest_relationship?: string | null;
  type_original?: string | null;  // stable activity id_original for cross-language sync
}

// Contributor stats — used in filter pills + Baby Insights race card
export interface ContributorStat {
  id: string;            // "owner" or `guest_${name}`
  name: string;
  relationship?: string | null;
  count: number;
}

// Growth data point — parsed from log notes
export interface GrowthDataPoint {
  date: Date;
  heightCm: number | null;
  weightKg: number | null;
  rawNote: string;
  id: string;            // log entry id, used as React key
}

// Insert payload for a new log entry
export interface HeliLogNewEntry {
  user_id: string;
  category: string;            // GROUP name
  type: string;                // ACTIVITY name
  title: string;
  notes: string;
  timestamp: string;
  duration_minutes: number;
  type_original?: string | null;
}
