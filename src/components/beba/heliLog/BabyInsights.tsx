'use client';

// BabyInsights — Sub-tab 3 of HeliBeba Log.
// Mirrors iOS BabyInsightsView in HeliBebaLogView.swift exactly:
//   • 4 summary cells: Today, This Week, Total, Avg Duration
//   • Peak Time + Best Day row
//   • Total Time Tracked card
//   • Competitive Race card (owner vs top guest)
//   • Category distribution (groups) bar chart
//   • Activity Type Distribution bar chart
//   • Top Contributors card
//   • Most Logged Activity card

import { useMemo } from 'react';
import {
  ActivityCategoryRow, ContributorStat, FullHeliBebaLogEntry, GroupedActivityCategory,
} from './types';
import { resolveGroup, resolveActivityName, fallbackCategoryName } from './resolvers';

interface Props {
  logs: FullHeliBebaLogEntry[];
  groupedCategories: GroupedActivityCategory[];
  categoryRows: ActivityCategoryRow[];
  contributors: ContributorStat[];
  ownerName: string;
  isLoading: boolean;
  t: (k: string, vars?: Record<string, string>) => string;
}

// Color palette matching iOS BabyInsightsView typeDistribution colours
const TYPE_COLORS = [
  '#FF6B6B', '#4ECDC4', '#FFE66D', '#95E1D3',
  '#F38181', '#AA96DA', '#FCBAD3', '#A8D8EA',
];

export default function BabyInsights({
  logs, groupedCategories, categoryRows, contributors, ownerName, isLoading, t,
}: Props) {

  // ── Derived stats ─────────────────────────────────────────────────────
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayLogs = logs.filter(l => sameDay(parseDate(l.timestamp), today));
  const weekAgo = new Date(today); weekAgo.setDate(today.getDate() - 7);
  const weekLogs = logs.filter(l => {
    const d = parseDate(l.timestamp);
    return d ? d >= weekAgo : false;
  });

  const timedLogs = logs.filter(l => (l.duration_minutes || 0) > 0);
  const avgDuration = timedLogs.length
    ? Math.round(timedLogs.reduce((s, l) => s + (l.duration_minutes || 0), 0) / timedLogs.length)
    : null;
  const totalMinutes = logs.reduce((s, l) => s + (l.duration_minutes || 0), 0);

  // Peak hour
  const hourBuckets: Record<number, number> = {};
  for (const l of logs) {
    const d = parseDate(l.timestamp);
    if (d) hourBuckets[d.getHours()] = (hourBuckets[d.getHours()] || 0) + 1;
  }
  const peakHour = Object.entries(hourBuckets).sort(([, a], [, b]) => b - a)[0]?.[0];
  const peakHourLabel = peakHour !== undefined ? hourToLabel(Number(peakHour)) : null;

  // Best day of week (1=Sun)
  const dayBuckets: Record<number, number> = {};
  for (const l of logs) {
    const d = parseDate(l.timestamp);
    if (d) dayBuckets[d.getDay() + 1] = (dayBuckets[d.getDay() + 1] || 0) + 1;
  }
  const bestDayIdx = Object.entries(dayBuckets).sort(([, a], [, b]) => b - a)[0]?.[0];
  const bestDayKey = bestDayIdx
    ? ['dateTime.weekdays.sun', 'dateTime.weekdays.mon', 'dateTime.weekdays.tue',
       'dateTime.weekdays.wed', 'dateTime.weekdays.thu', 'dateTime.weekdays.fri',
       'dateTime.weekdays.sat'][Number(bestDayIdx) - 1]
    : null;

  // Category distribution (groups)
  const categoryDistribution = useMemo(() => {
    const map = new Map<string, { count: number; color: string; icon: string }>();
    for (const log of logs) {
      const grp = resolveGroup(log, groupedCategories, categoryRows);
      const name = grp ? grp.name : fallbackCategoryName(log.category, categoryRows);
      const color = grp ? grp.color : '#F28C82';
      const icon = grp ? grp.icon : '📝';
      const existing = map.get(name);
      map.set(name, { count: (existing?.count || 0) + 1, color, icon });
    }
    return [...map.entries()]
      .map(([name, v]) => ({ name, count: v.count, color: v.color, icon: v.icon }))
      .sort((a, b) => b.count - a.count);
  }, [logs, groupedCategories, categoryRows]);

  // Activity Type Distribution (individual activities)
  const typeDistribution = useMemo(() => {
    const map = new Map<string, number>();
    for (const log of logs) {
      const name = resolveActivityName(log, groupedCategories, categoryRows);
      map.set(name, (map.get(name) || 0) + 1);
    }
    return [...map.entries()]
      .map(([name, count]) => ({
        name, count,
        color: TYPE_COLORS[Math.abs(hashCode(name)) % TYPE_COLORS.length],
      }))
      .sort((a, b) => b.count - a.count);
  }, [logs, groupedCategories, categoryRows]);

  // Most logged activity (by group)
  const mostLogged = categoryDistribution[0] || null;

  // Competitive race
  const race = (() => {
    if (contributors.length <= 1) return null;
    const owner = contributors.find(c => !c.relationship);
    const guests = contributors.filter(c => c.relationship);
    if (!owner || guests.length === 0) return null;
    const top = guests.reduce((a, b) => (b.count > a.count ? b : a));
    const winner = owner.count > top.count
      ? owner.name
      : top.count > owner.count ? top.name : t('heliLog.tie');
    return {
      ownerCount: owner.count, ownerName: owner.name,
      topGuestCount: top.count, topGuestName: top.name,
      winner,
    };
  })();

  // ── Render ────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="bg-white rounded-3xl shadow-[0_2px_8px_rgba(0,0,0,0.06)] p-8 flex flex-col items-center gap-2">
        <span className="text-[48px]">🧠</span>
        <p className="text-[14px] font-bold text-[#4A2C2A]">{t('heliLog.noInsightsYet')}</p>
        <p className="text-[12px] text-[#4A2C2A]/55 text-center">{t('heliLog.startLoggingHint')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">

      {/* ── Summary cells row ──────────────────────────────────────────── */}
      <div className="grid grid-cols-4 gap-2">
        <SummaryCell icon="☀️" value={String(todayLogs.length)} title={t('common.today')} subtitle={t('heliLog.activitiesWord')} />
        <SummaryCell icon="📅" value={String(weekLogs.length)} title={t('bebaList.thisWeek')} subtitle={t('heliLog.activitiesWord')} />
        <SummaryCell icon="📊" value={String(logs.length)} title={t('bebaListStats.total')} subtitle={t('bebaListStats.logged')} />
        {avgDuration !== null && (
          <SummaryCell icon="⏱" value={`${avgDuration}m`} title={t('babyInsights.avgDuration')} subtitle={t('heliLog.perActivity')} />
        )}
      </div>

      {/* ── Peak time + best day ───────────────────────────────────────── */}
      {(peakHourLabel || bestDayKey) && (
        <div className="grid grid-cols-2 gap-2">
          {peakHourLabel && (
            <SummaryCell icon="🌅" value={peakHourLabel} title={t('bebaListStats.peakTime')} subtitle={t('heliLog.mostActive')} />
          )}
          {bestDayKey && (
            <SummaryCell icon="📆" value={t(bestDayKey)} title={t('bebaListStats.bestDay')} subtitle={t('heliLog.highestActivity')} />
          )}
        </div>
      )}

      {/* ── Total Time Tracked ─────────────────────────────────────────── */}
      {totalMinutes > 0 && (
        <div
          className="rounded-3xl shadow-[0_2px_8px_rgba(0,0,0,0.07)] p-4 flex items-center gap-3"
          style={{ background: 'linear-gradient(90deg, rgba(165,201,164,0.08), #ffffff)' }}
        >
          <span className="text-[32px]">⏱</span>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] text-[#4A2C2A]/50">{t('heliLog.totalTimeTracked')}</p>
            <p className="text-[18px] font-black font-rounded text-[#4A2C2A]">
              {totalMinutes >= 60
                ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
                : `${totalMinutes}m`}
            </p>
            <p className="text-[11px] text-[#4A2C2A]/55">
              {t('heliLog.acrossTimed', { n: String(timedLogs.length) })}
            </p>
          </div>
        </div>
      )}

      {/* ── Competitive Race ───────────────────────────────────────────── */}
      {race && (
        <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[14px] font-bold text-[#4A2C2A]">🏁 {t('bebaListStats.activityRace')}</p>
            <span className="text-[11px] font-bold text-white px-2.5 py-1 rounded-full bg-[#F28C82]">
              🏆 {race.winner}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1 rounded-xl bg-[#F28C82]/8 p-3 text-center">
              <p className="text-[24px]">👩</p>
              <p className="text-[11px] font-semibold text-[#4A2C2A] truncate">{race.ownerName}</p>
              <p className="text-[22px] font-black font-rounded text-[#F28C82]">{race.ownerCount}</p>
              <p className="text-[9px] text-[#4A2C2A]/40">{t('heliLog.activitiesWord')}</p>
            </div>
            <span className="text-[14px] font-black text-[#4A2C2A]/30">{t('heliLog.vs')}</span>
            <div className="flex-1 rounded-xl bg-[#A5C9A4]/8 p-3 text-center">
              <p className="text-[24px]">👤</p>
              <p className="text-[11px] font-semibold text-[#4A2C2A] truncate">{race.topGuestName}</p>
              <p className="text-[22px] font-black font-rounded text-[#A5C9A4]">{race.topGuestCount}</p>
              <p className="text-[9px] text-[#4A2C2A]/40">{t('heliLog.activitiesWord')}</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Category distribution ──────────────────────────────────────── */}
      {categoryDistribution.length > 0 && (
        <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4 space-y-3">
          <p className="text-[14px] font-bold text-[#4A2C2A]">
            🧩 {t('bebaListStats.categoryDistribution')}
          </p>
          {categoryDistribution.map(item => {
            const pct = logs.length === 0 ? 0 : item.count / logs.length;
            return (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[14px]">{item.icon}</span>
                  <span className="text-[12px] text-[#4A2C2A] truncate flex-1">{item.name}</span>
                  <span className="text-[12px] font-bold text-[#4A2C2A]">{item.count}</span>
                  <span className="text-[11px] text-[#4A2C2A]/45">({Math.round(pct * 100)}%)</span>
                </div>
                <div className="h-2 rounded-full bg-[#F5E5DD]/50 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    // eslint-disable-next-line react/forbid-dom-props -- dynamic bar width + color
                    style={{ width: `${pct * 100}%`, backgroundColor: item.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Activity Type Distribution ─────────────────────────────────── */}
      {typeDistribution.length > 0 && (
        <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4 space-y-3">
          <p className="text-[14px] font-bold text-[#4A2C2A]">
            🎯 {t('bebaListStats.activityTypeDistribution')}
          </p>
          {typeDistribution.map(item => {
            const pct = logs.length === 0 ? 0 : item.count / logs.length;
            return (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line react/forbid-dom-props -- dynamic dot color */}
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-[12px] text-[#4A2C2A] truncate flex-1">{item.name}</span>
                  <span className="text-[12px] font-bold text-[#4A2C2A]">{item.count}</span>
                  <span className="text-[11px] text-[#4A2C2A]/45">({Math.round(pct * 100)}%)</span>
                </div>
                <div className="h-2 rounded-full bg-[#F5E5DD]/50 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    // eslint-disable-next-line react/forbid-dom-props -- dynamic bar width + color
                    style={{ width: `${pct * 100}%`, backgroundColor: item.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Top Contributors ───────────────────────────────────────────── */}
      {contributors.length > 1 && (
        <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4 space-y-3">
          <p className="text-[14px] font-bold text-[#4A2C2A]">👥 {t('heliLog.topContributors')}</p>
          {contributors.map(stat => {
            const pct = logs.length === 0 ? 0 : stat.count / logs.length;
            const emoji = stat.relationship === 'partner' ? '💑' : !stat.relationship ? '👩' : '👤';
            return (
              <div key={stat.id} className="flex items-center gap-3">
                <span className="text-[24px]">{emoji}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-[#4A2C2A] truncate">{stat.name}</p>
                    <p className="text-[13px] font-bold text-[#4A2C2A]">{stat.count}</p>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#F5E5DD]/50 overflow-hidden mt-1">
                    <div
                      className="h-full rounded-full bg-[#F28C82] transition-all duration-500"
                      // eslint-disable-next-line react/forbid-dom-props -- dynamic bar
                      style={{ width: `${pct * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Most Logged Activity ───────────────────────────────────────── */}
      {mostLogged && (
        <div
          className="rounded-3xl shadow-[0_2px_8px_rgba(0,0,0,0.07)] p-4 flex items-center gap-3"
          style={{ background: 'linear-gradient(90deg, rgba(242,140,130,0.08), #ffffff)' }}
        >
          <span className="text-[36px]">🏆</span>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] text-[#4A2C2A]/50">{t('heliLog.mostLoggedActivity')}</p>
            <p className="text-[14px] font-bold text-[#4A2C2A]">{mostLogged.name}</p>
            <p className="text-[12px] text-[#4A2C2A]/55">
              {t('heliLog.loggedNTimes', { n: String(mostLogged.count) })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────

function parseDate(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function sameDay(a: Date | null, b: Date): boolean {
  if (!a) return false;
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function hourToLabel(h: number): string {
  if (h === 0)  return '12 AM';
  if (h < 12)   return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h;
}

function SummaryCell({ icon, value, title, subtitle }: { icon: string; value: string; title: string; subtitle: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_6px_rgba(0,0,0,0.06)] p-2.5 flex flex-col items-center gap-1">
      <span className="text-[22px]">{icon}</span>
      <p className="text-[18px] font-black font-rounded text-[#4A2C2A] leading-none">{value}</p>
      <p className="text-[9px] font-bold text-[#4A2C2A]/60 text-center leading-tight">{title}</p>
      <p className="text-[9px] text-[#4A2C2A]/40 text-center leading-tight">{subtitle}</p>
    </div>
  );
}
