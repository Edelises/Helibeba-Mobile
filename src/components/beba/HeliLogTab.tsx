'use client';

// HeliLogTab — full mobile rebuild matching iOS HeliLogTabView (BebaList/HeliBebaLogView.swift)
// step-by-step.
//
// Premium-gated. Three sub-tabs:
//   📋 Logged Activities — contributor + category filters, full log feed
//   📈 Growth Chart      — WHO percentile curves (boy/girl) + measurement table
//   🧠 Baby Insights     — summary stats, distributions, contributors, competitive race
//
// Activity categories come from the `activity_categories` Supabase table (NOT hardcoded).
// New entries go through the 3-step LogActivitySheet wizard. Existing entries open EditLogSheet.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, BookOpen } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRouter } from 'next/navigation';

import LoggedActivities from './heliLog/LoggedActivities';
import GrowthChartTab from './heliLog/GrowthChartTab';
import BabyInsights from './heliLog/BabyInsights';
import LogActivitySheet from './heliLog/LogActivitySheet';
import EditLogSheet from './heliLog/EditLogSheet';
import {
  ActivityCategoryRow, ContributorStat, FullHeliBebaLogEntry,
  GroupedActivityCategory, HeliLogNewEntry,
} from './heliLog/types';
import { groupCategoryRows, resolveGroup } from './heliLog/resolvers';

type SubTab = 'activities' | 'growth' | 'insights';

// Non-activity entry types that incorrectly land in helibeba_log (favorites, toggles).
// Filtered client-side — matches iOS fetchLogs() exactly.
const NON_ACTIVITY_TYPES = new Set([
  'baby_name_favorite', 'baby_name_favourite',
  'me_time_favorite', 'me_time_favourite',
  'sweet_dreams_favorite', 'sweet_dreams_favourite',
  'checklist_toggle', 'daily_task_toggle',
]);

export default function HeliLogTab() {
  const { user } = useUser();
  const { t, language } = useLanguage();
  const router = useRouter();

  const isAdmin = user?.role === 'admin' || user?.role === 'master_admin';
  const isPremium = user?.isPremium || isAdmin;

  const [subTab, setSubTab] = useState<SubTab>('activities');

  const [logs, setLogs] = useState<FullHeliBebaLogEntry[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(true);

  const [categoryRows, setCategoryRows] = useState<ActivityCategoryRow[]>([]);
  const [groupedCategories, setGroupedCategories] = useState<GroupedActivityCategory[]>([]);

  const [selectedContributor, setSelectedContributor] = useState('all');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('all');

  const [showLogActivity, setShowLogActivity] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FullHeliBebaLogEntry | null>(null);
  const [pendingDelete, setPendingDelete] = useState<FullHeliBebaLogEntry | null>(null);

  // Owner display name — for log row attribution
  const ownerName = (() => {
    const parts = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    return parts.length > 0 ? parts : 'Me';
  })();

  // ── Load activity_categories from DB (with EN fallback, then all-languages fallback) ──
  const loadCategories = useCallback(async () => {
    const fetchByLang = (lang?: string) => {
      let q = supabase.from('activity_categories').select('*').order('id');
      if (lang) q = q.eq('language', lang);
      return q;
    };
    let { data } = await fetchByLang(language);
    if (!data || data.length === 0) ({ data } = await fetchByLang('en'));
    if (!data || data.length === 0) ({ data } = await fetchByLang());
    const rows = (data || []) as ActivityCategoryRow[];
    setCategoryRows(rows);
    setGroupedCategories(groupCategoryRows(rows));
  }, [language]);

  // ── Load helibeba_log entries (filtered to true activities) ──
  const loadLogs = useCallback(async () => {
    if (!user?.id || !user.isRegistered) { setIsLoadingLogs(false); return; }
    setIsLoadingLogs(true);
    const { data } = await supabase.from('helibeba_log')
      .select('*')
      .eq('user_id', user.id)
      .order('timestamp', { ascending: false });
    const all = (data || []) as FullHeliBebaLogEntry[];
    setLogs(all.filter(l => !NON_ACTIVITY_TYPES.has((l.type || '').toLowerCase())));
    setIsLoadingLogs(false);
  }, [user?.id, user?.isRegistered]);

  useEffect(() => { loadCategories(); }, [loadCategories]);
  useEffect(() => { loadLogs(); }, [loadLogs]);

  // ── Build contributor stats ──
  const contributors = useMemo<ContributorStat[]>(() => {
    const map = new Map<string, ContributorStat>();
    for (const log of logs) {
      if (log.is_guest_activity && log.guest_name) {
        const key = `guest_${log.guest_name}`;
        if (!map.has(key)) {
          map.set(key, { id: key, name: log.guest_name, relationship: log.guest_relationship || null, count: 0 });
        }
        map.get(key)!.count += 1;
      } else {
        if (!map.has('owner')) {
          map.set('owner', { id: 'owner', name: ownerName, relationship: null, count: 0 });
        }
        map.get('owner')!.count += 1;
      }
    }
    return [...map.values()].sort((a, b) => {
      if (a.id === 'owner') return -1;
      if (b.id === 'owner') return 1;
      return b.count - a.count;
    });
  }, [logs, ownerName]);

  // ── Apply contributor + category filters to the displayed log list ──
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const contribMatch = selectedContributor === 'all'
        || (log.is_guest_activity ? log.guest_name === selectedContributor : ownerName === selectedContributor);
      const catMatch = selectedCategoryFilter === 'all' || (() => {
        const grp = resolveGroup(log, groupedCategories, categoryRows);
        return grp?.name === selectedCategoryFilter;
      })();
      return contribMatch && catMatch;
    });
  }, [logs, selectedContributor, selectedCategoryFilter, groupedCategories, categoryRows, ownerName]);

  // ── Save handlers ──
  async function saveNewEntry(entry: HeliLogNewEntry) {
    const { data } = await supabase.from('helibeba_log').insert({
      ...entry,
      platform: 'mobile',
    }).select('*').single();
    if (data) setLogs(prev => [data as FullHeliBebaLogEntry, ...prev]);
  }

  async function saveEdit(updated: FullHeliBebaLogEntry) {
    await supabase.from('helibeba_log').update({
      category: updated.category,
      type: updated.type,
      title: updated.title,
      notes: updated.notes || '',
      duration_minutes: updated.duration_minutes || 0,
    }).eq('id', updated.id).eq('user_id', user!.id);
    setLogs(prev => prev.map(l => (l.id === updated.id ? updated : l)));
  }

  async function confirmDelete() {
    if (!pendingDelete || !user?.id) return;
    await supabase.from('helibeba_log').delete().eq('id', pendingDelete.id).eq('user_id', user.id);
    setLogs(prev => prev.filter(l => l.id !== pendingDelete.id));
    setPendingDelete(null);
  }

  // ── Premium gate ──
  if (!isPremium) {
    return (
      <div className="flex flex-col items-center py-16 gap-4 px-4">
        <div className="w-16 h-16 rounded-2xl bg-[#FB923C]/10 flex items-center justify-center">
          <BookOpen size={32} color="#FB923C" />
        </div>
        <h3 className="text-base font-bold text-[#4A2C2A]">{t('dashboard.heliBebaLog')}</h3>
        <p className="text-sm text-[#4A2C2A]/60 text-center">{t('heliLog.description')}</p>
        <button
          type="button"
          onClick={() => router.push('/premium')}
          className="px-6 py-3 rounded-full bg-[#FB923C] text-white font-semibold text-sm active:scale-95"
        >
          {t('common.upgradeToPremium')}
        </button>
      </div>
    );
  }

  // ── Render ──
  const subTabs: { id: SubTab; emoji: string; key: string }[] = [
    { id: 'activities', emoji: '📋', key: 'bebaList.loggedActivities' },
    { id: 'growth',     emoji: '📈', key: 'bebaList.growthChart' },
    { id: 'insights',   emoji: '🧠', key: 'bebaList.babyInsights' },
  ];

  return (
    <div className="space-y-3">

      {/* ── Header card — title + subtitle + Log Activity coral pill ──── */}
      <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[20px] font-bold text-[#4A2C2A] leading-tight">{t('bebaList.helibebaLog')}</p>
          <p className="text-[13px] text-[#4A2C2A]/55 mt-0.5">{t('heliLog.trackBabyActivities')}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowLogActivity(true)}
          aria-label={t('heliLog.logActivity')}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-full text-white text-[13px] font-bold active:scale-95 shadow-[0_3px_6px_rgba(242,140,130,0.35)]"
          style={{ background: 'linear-gradient(90deg, #F28C82, rgba(242,140,130,0.8))' }}
        >
          <Plus size={14} strokeWidth={3} />
          <span>{t('heliLog.logActivity')}</span>
        </button>
      </div>

      {/* ── Sub-tab pills row ─────────────────────────────────────────── */}
      <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-1 px-1">
        {subTabs.map(({ id, emoji, key }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`flex-shrink-0 flex items-center gap-1.5 px-4 py-2.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-all active:scale-95 ${
                active
                  ? 'bg-[#F28C82] text-white scale-[1.04] shadow-[0_3px_8px_rgba(242,140,130,0.35)]'
                  : 'bg-white text-[#4A2C2A] shadow-[0_2px_4px_rgba(0,0,0,0.05)]'
              }`}
            >
              <span className="text-[13px] leading-none">{emoji}</span>
              <span>{t(key)}</span>
            </button>
          );
        })}
      </div>

      {/* ── Sub-tab content ────────────────────────────────────────────── */}
      {subTab === 'activities' && (
        <LoggedActivities
          logs={filteredLogs}
          allLogs={logs}
          groupedCategories={groupedCategories}
          categoryRows={categoryRows}
          contributors={contributors}
          selectedContributor={selectedContributor}
          setSelectedContributor={setSelectedContributor}
          selectedCategory={selectedCategoryFilter}
          setSelectedCategory={setSelectedCategoryFilter}
          isLoading={isLoadingLogs}
          ownerName={ownerName}
          onEdit={setEditingEntry}
          onDelete={setPendingDelete}
          t={t}
        />
      )}
      {subTab === 'growth' && (
        <GrowthChartTab
          logs={logs}
          isLoading={isLoadingLogs}
          babyGender={user?.babyGender || 'surprise'}
          dueDate={user?.dueDate}
          t={t}
        />
      )}
      {subTab === 'insights' && (
        <BabyInsights
          logs={logs}
          groupedCategories={groupedCategories}
          categoryRows={categoryRows}
          contributors={contributors}
          ownerName={ownerName}
          isLoading={isLoadingLogs}
          t={t}
        />
      )}

      {/* ── Sheets ─────────────────────────────────────────────────────── */}
      <LogActivitySheet
        open={showLogActivity}
        onClose={() => setShowLogActivity(false)}
        categories={groupedCategories}
        onSave={saveNewEntry}
        userId={user?.id || ''}
        t={t}
      />
      <EditLogSheet
        entry={editingEntry}
        categories={groupedCategories}
        onClose={() => setEditingEntry(null)}
        onSave={saveEdit}
        t={t}
      />

      {/* ── Delete confirmation ────────────────────────────────────────── */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[70] modal-overlay flex items-center justify-center px-6"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="bg-white rounded-3xl p-5 w-full max-w-xs space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <p className="text-[14px] font-bold text-[#4A2C2A]">
              {t('bebaList.deleteActivity')}?
            </p>
            <p className="text-[12px] text-[#4A2C2A]/65">
              {t('heliLog.confirmDeleteBody', { title: pendingDelete.title || pendingDelete.category })}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="flex-1 py-2.5 rounded-full border border-[#4A2C2A]/20 text-[#4A2C2A] text-[13px] font-semibold active:opacity-70"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="flex-1 py-2.5 rounded-full bg-red-500 text-white text-[13px] font-bold active:scale-95"
              >
                {t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
