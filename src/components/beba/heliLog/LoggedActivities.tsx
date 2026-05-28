'use client';

// LoggedActivities — Sub-tab 1 of HeliBeba Log.
// Mirrors iOS LoggedActivitiesView in HeliBebaLogView.swift exactly:
//   • Contributor filter pills (only shown when >1 contributor) — cross-filtered counts
//   • Category stats strip (per-group + Total) — cross-filtered counts
//   • Activity Log card with one row per log entry — coloured left accent bar + icon + title + meta

import { Pencil, Trash2 } from 'lucide-react';
import {
  ActivityCategoryRow, ContributorStat, FullHeliBebaLogEntry, GroupedActivityCategory,
} from './types';
import { resolveActivity, resolveGroup, categoryFallbackIcon } from './resolvers';

interface Props {
  logs: FullHeliBebaLogEntry[];         // filtered list (already passes contributor + category filters)
  allLogs: FullHeliBebaLogEntry[];      // unfiltered (used to compute stat counts)
  groupedCategories: GroupedActivityCategory[];
  categoryRows: ActivityCategoryRow[];
  contributors: ContributorStat[];
  selectedContributor: string;          // 'all' or contributor name
  setSelectedContributor: (s: string) => void;
  selectedCategory: string;             // 'all' or category group name
  setSelectedCategory: (s: string) => void;
  isLoading: boolean;
  ownerName: string;
  onEdit: (log: FullHeliBebaLogEntry) => void;
  onDelete: (log: FullHeliBebaLogEntry) => void;
  t: (key: string, vars?: Record<string, string>) => string;
}

export default function LoggedActivities({
  logs, allLogs, groupedCategories, categoryRows, contributors,
  selectedContributor, setSelectedContributor,
  selectedCategory, setSelectedCategory,
  isLoading, ownerName, onEdit, onDelete, t,
}: Props) {

  // ── Contributor pills — cross-filtered counts (respects current category filter) ──
  const categoryFilteredLogs = (() => {
    if (selectedCategory === 'all') return allLogs;
    const grp = groupedCategories.find(g => g.name === selectedCategory);
    if (!grp) return [];
    return allLogs.filter(log => {
      if (log.category.toLowerCase() === grp.name.toLowerCase()) return true;
      return grp.activities.some(a =>
        a.id_original === log.type_original
        || (a.activity_name || '').toLowerCase() === log.type.toLowerCase()
      );
    });
  })();

  // ── Category stats strip — cross-filtered counts (respects current contributor filter) ──
  const contributorFilteredLogs = (() => {
    if (selectedContributor === 'all') return allLogs;
    return allLogs.filter(log => {
      if (log.is_guest_activity) return log.guest_name === selectedContributor;
      const owner = contributors.find(c => c.id === 'owner');
      return owner ? selectedContributor === owner.name : false;
    });
  })();

  const groupCountMap = new Map<string, number>();
  for (const log of contributorFilteredLogs) {
    const grp = resolveGroup(log, groupedCategories, categoryRows);
    if (grp) groupCountMap.set(grp.name, (groupCountMap.get(grp.name) || 0) + 1);
  }

  return (
    <div className="space-y-3">

      {/* ── Contributor filter pills ──────────────────────────────────────── */}
      {contributors.length > 1 && (
        <div className="bg-white rounded-3xl shadow-[0_2px_8px_rgba(0,0,0,0.06)] p-3">
          <p className="text-[10px] font-bold text-[#4A2C2A]/50 tracking-[1.2px] mb-2">
            {t('heliLog.filterByContributor')}
          </p>
          <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-1 px-1">
            <FilterPill
              label={`📋 ${t('bebaList.all')} (${categoryFilteredLogs.length})`}
              active={selectedContributor === 'all'}
              onClick={() => setSelectedContributor('all')}
            />
            {contributors.map(stat => {
              const emoji = stat.relationship === 'partner' ? '💑' : !stat.relationship ? '👩' : '👤';
              const crossCount = categoryFilteredLogs.filter(log => {
                if (log.is_guest_activity) return log.guest_name === stat.name;
                return stat.id === 'owner';
              }).length;
              return (
                <FilterPill
                  key={stat.id}
                  label={`${emoji} ${stat.name} (${crossCount})`}
                  active={selectedContributor === stat.name}
                  onClick={() => setSelectedContributor(stat.name)}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* ── Category stats strip — horizontal scroll of cells with colored accent bar ── */}
      {allLogs.length > 0 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto scrollbar-none px-1 py-1">
          {groupedCategories.map(grp => (
            <StatCell
              key={grp.id}
              icon={grp.icon}
              label={grp.name}
              count={groupCountMap.get(grp.name) || 0}
              color={grp.color}
              selected={selectedCategory === grp.name}
              onClick={() => setSelectedCategory(selectedCategory === grp.name ? 'all' : grp.name)}
            />
          ))}
          <StatCell
            icon="📊"
            label={t('bebaListStats.total')}
            count={contributorFilteredLogs.length}
            color="#4A2C2A"
            selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
          />
        </div>
      )}

      {/* ── Activity Log card ────────────────────────────────────────────── */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[14px] font-bold text-[#4A2C2A]">{t('heliLog.activityLog')}</p>
          <span className="text-[11px] text-[#4A2C2A]/45">{t('heliLog.nEntries', { n: String(logs.length) })}</span>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <EmptyState t={t} />
        ) : (
          <div className="space-y-2">
            {logs.map(log => (
              <LogRow
                key={log.id}
                log={log}
                groupedCategories={groupedCategories}
                categoryRows={categoryRows}
                ownerName={ownerName}
                onEdit={() => onEdit(log)}
                onDelete={() => onDelete(log)}
                t={t}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Filter pill (used in contributor row) ────────────────────────────────
function FilterPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-shrink-0 px-4 py-2 rounded-full text-[12px] font-bold whitespace-nowrap transition-all active:scale-95 ${
        active
          ? 'bg-[#F28C82] text-white shadow-[0_2px_5px_rgba(242,140,130,0.35)]'
          : 'bg-[#F5E5DD]/35 text-[#4A2C2A] border border-[#F5E5DD]'
      }`}
    >
      {label}
    </button>
  );
}

// ── Stat cell (colored accent bar + count + label) — matches iOS statCell ──
interface StatCellProps {
  icon: string; label: string; count: number; color: string;
  selected: boolean; onClick: () => void;
}
function StatCell({ icon, label, count, color, selected, onClick }: StatCellProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-shrink-0 w-[110px] rounded-2xl overflow-hidden text-left transition-all active:scale-95 ${
        selected
          ? 'shadow-[0_3px_10px_rgba(0,0,0,0.1)]'
          : 'shadow-[0_2px_5px_rgba(0,0,0,0.05)]'
      }`}
      // eslint-disable-next-line react/forbid-dom-props -- dynamic category color
      style={{
        backgroundColor: selected ? `${color}1F` : '#ffffff',
        border: `2px solid ${selected ? `${color}99` : 'transparent'}`,
      }}
    >
      <div className="flex">
        {/* eslint-disable-next-line react/forbid-dom-props -- dynamic accent color */}
        <div className="w-1 self-stretch" style={{ backgroundColor: color }} />
        <div className="flex-1 p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[22px] leading-none">{icon}</span>
            <span className="text-[20px] font-black font-rounded text-[#4A2C2A]">{count}</span>
          </div>
          <p className="text-[9px] font-bold text-[#4A2C2A]/50 tracking-[0.5px] uppercase mt-1 leading-tight line-clamp-2">
            {label}
          </p>
        </div>
      </div>
    </button>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────
function EmptyState({ t }: { t: (k: string) => string }) {
  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.06)] p-8 flex flex-col items-center gap-2">
      <span className="text-[48px]">📋</span>
      <p className="text-[14px] font-bold text-[#4A2C2A]">{t('heliLog.noActivitiesLogged')}</p>
      <p className="text-[12px] text-[#4A2C2A]/55 text-center">{t('heliLog.tapToRecord')}</p>
    </div>
  );
}

// ── Log row — colored left accent bar + icon circle + meta + right column ──
interface LogRowProps {
  log: FullHeliBebaLogEntry;
  groupedCategories: GroupedActivityCategory[];
  categoryRows: ActivityCategoryRow[];
  ownerName: string;
  onEdit: () => void;
  onDelete: () => void;
  t: (k: string, vars?: Record<string, string>) => string;
}
function LogRow({ log, groupedCategories, categoryRows, ownerName, onEdit, onDelete, t }: LogRowProps) {
  const activity = resolveActivity(log, groupedCategories, categoryRows);
  const group = resolveGroup(log, groupedCategories, categoryRows);

  const icon = activity?.icon || group?.icon || categoryFallbackIcon(log.category);
  const color = activity?.color || group?.color || '#E07A5F';

  const activityName = activity?.activity_name || (log.title || log.type);
  const categoryName = group?.name || log.category;

  const contributorName = log.is_guest_activity ? (log.guest_name || t('signIn.guest')) : ownerName;
  const showUpdated = !!log.updated_at && log.updated_at !== log.created_at;

  return (
    <div
      className="bg-white rounded-2xl overflow-hidden shadow-[0_2px_5px_rgba(0,0,0,0.05)] active:scale-[0.99] transition-transform"
      // eslint-disable-next-line react/forbid-dom-props -- dynamic category accent
      style={{ border: `1.5px solid ${color}59` }}
    >
      <div className="flex">
        {/* Left accent bar — 4px solid category color */}
        {/* eslint-disable-next-line react/forbid-dom-props -- dynamic accent color */}
        <div className="w-1 self-stretch" style={{ backgroundColor: color }} />

        {/* Main tappable area — opens edit sheet */}
        <button type="button" onClick={onEdit} className="flex-1 min-w-0 px-3 py-3 text-left flex items-start gap-3">

          {/* Icon circle — white bg + tinted overlay for contrast */}
          <div className="relative flex-shrink-0">
            <div
              className="w-11 h-11 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.08)] flex items-center justify-center"
              // eslint-disable-next-line react/forbid-dom-props -- tinted ring
              style={{ boxShadow: `0 2px 4px ${color}33` }}
            >
              <span
                className="absolute inset-0 rounded-full"
                // eslint-disable-next-line react/forbid-dom-props -- dynamic ring color
                style={{ backgroundColor: `${color}22` }}
              />
              <span className="relative text-[20px] leading-none">{icon}</span>
            </div>
          </div>

          {/* Title + meta */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-[14px] font-semibold text-[#4A2C2A] truncate">{activityName}</p>
              {log.is_guest_activity && log.guest_name && (
                <span className="text-[9px] font-bold text-white px-1.5 py-0.5 rounded-full bg-[#A5C9A4]">
                  {log.guest_name}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className="text-[9px] font-bold text-[#4A2C2A] px-1.5 py-0.5 rounded-full"
                // eslint-disable-next-line react/forbid-dom-props -- tinted badge
                style={{ backgroundColor: `${color}26`, border: `0.5px solid ${color}4D` }}
              >
                {categoryName}
              </span>
              {log.duration_minutes ? (
                <span className="text-[9px] font-medium text-[#4A2C2A]/65">
                  ⏱ {log.duration_minutes}m
                </span>
              ) : null}
            </div>
            {log.notes && (
              <p className="text-[12px] text-[#4A2C2A]/70 mt-0.5 line-clamp-1">{log.notes}</p>
            )}
          </div>
        </button>

        {/* Right column: timestamp + contributor + updated + delete */}
        <div className="flex flex-col items-end justify-between gap-1 px-2 py-3 flex-shrink-0">
          <span className="text-[10px] text-[#4A2C2A]/65 whitespace-nowrap">{fmtTimestamp(log.timestamp)}</span>
          <span className="text-[9px] font-medium text-[#4A2C2A]/60 flex items-center gap-1">
            <span>👤</span>
            <span>{contributorName}</span>
          </span>
          {showUpdated && (
            <span className="text-[9px] italic font-medium text-[#F28C82] flex items-center gap-0.5">
              <Pencil size={8} />
              {fmtTimestamp(log.updated_at!)}
            </span>
          )}
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onDelete(); }}
            aria-label={t('common.delete')}
            className="p-1 active:scale-90"
          >
            <Trash2 size={14} color="rgba(239,68,68,0.65)" />
          </button>
        </div>
      </div>
    </div>
  );
}

// Format ISO timestamp → "DD/MM/YYYY HH:mm" — matches iOS AppDate.format(iso, withTime: true)
function fmtTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mn = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${mn}`;
}
