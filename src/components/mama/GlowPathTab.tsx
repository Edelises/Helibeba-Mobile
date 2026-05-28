'use client';

// GlowPathTab — mirrors iOS GlowPathTabView in MamaListView.swift exactly.
// • Table: glowpath_milestones
// • Columns: id, id_original, "Week", "Trimester", "Milestone", "Milestones Description"  (capitals + spaces, quoted)
// • Filter: eq("language", langCode) — language CODE ("en", "es", …), NOT full name
// • Fallback: if user-language returns 0 rows, retry with eq("language", "en")
// • Order: .order("Week", ascending: true) — fetches ALL milestones (no week filter), grouped client-side
// • Progress table: glowpath_user_progress (NOT user_milestone_progress)
// • Progress upsert: payload includes user_id, milestone_id, milestone_id_original, is_completed,
//   week, updated_at — conflict key "user_id,milestone_id_original"
// • Toggle off → DELETE (not upsert false), matching iOS
import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, CheckCircle, Circle, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRouter } from 'next/navigation';

// Mirrors iOS GlowPathMilestone struct — column names match DB exactly
interface GlowMilestoneRow {
  id: number;
  id_original: number;
  Week: number;
  Trimester: string | null;
  Milestone: string;
  'Milestones Description': string | null;
}

// Display item — values copied from DB row into camelCase for cleaner JSX
interface GlowDisplayItem {
  id: number;
  idOriginal: number;
  week: number;
  trimester: string;
  milestone: string;
  description: string;
}

function calcWeek(dueDate?: string): number {
  if (!dueDate) return 1;
  const due = new Date(dueDate);
  const today = new Date();
  const daysLeft = Math.round((due.getTime() - today.getTime()) / 86400000);
  return Math.max(1, Math.min(40, 40 - Math.round(daysLeft / 7)));
}

export default function GlowPathTab() {
  const { user, guest } = useUser();
  const { t, language } = useLanguage();
  const router = useRouter();
  const currentWeek = calcWeek(user?.dueDate);

  const [displayWeek, setDisplayWeek] = useState(currentWeek);
  const [allMilestones, setAllMilestones] = useState<GlowDisplayItem[]>([]);
  // Set of completed milestone_id_original
  const [done, setDone] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [toggleError, setToggleError] = useState('');

  const isPremium = user?.isPremium || user?.role === 'admin' || user?.role === 'master_admin';
  const effectiveUserId = guest?.ownerId || user?.id;

  // Load ALL milestones once per language change (iOS fetches all + filters by week client-side)
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const SELECT = 'id, id_original, "Week", "Trimester", "Milestone", "Milestones Description"';

      // Step 1: user's language
      let { data: rows } = await supabase
        .from('glowpath_milestones')
        .select(SELECT)
        .eq('language', language)
        .order('Week', { ascending: true });

      // Step 2: fallback to English if empty
      if (!rows || rows.length === 0) {
        const fb = await supabase
          .from('glowpath_milestones')
          .select(SELECT)
          .eq('language', 'en')
          .order('Week', { ascending: true });
        rows = fb.data;
      }

      // Cast through unknown — Supabase typegen doesn't know about quoted/PascalCase columns
      const typedRows = (rows as unknown as GlowMilestoneRow[] | null) || [];
      setAllMilestones(typedRows.map(r => ({
        id: r.id,
        idOriginal: r.id_original,
        week: r.Week,
        trimester: r.Trimester || '',
        milestone: r.Milestone,
        description: r['Milestones Description'] || '',
      })));

      // Step 3: progress from glowpath_user_progress (NOT user_milestone_progress)
      if (effectiveUserId) {
        const { data: progRows } = await supabase
          .from('glowpath_user_progress')
          .select('milestone_id_original, is_completed')
          .eq('user_id', effectiveUserId);
        const doneSet = new Set<number>();
        for (const r of (progRows || []) as { milestone_id_original: number; is_completed: boolean }[]) {
          if (r.is_completed) doneSet.add(r.milestone_id_original);
        }
        setDone(doneSet);
      } else {
        setDone(new Set());
      }
    } catch (err) {
      console.warn('GlowPath load:', err);
    } finally {
      setLoading(false);
    }
  }, [language, effectiveUserId]);

  useEffect(() => { load(); }, [load]);

  // Toggle milestone — upsert on check, DELETE on uncheck (matches iOS)
  const toggleMilestone = async (m: GlowDisplayItem) => {
    if (!effectiveUserId || !user?.isRegistered) return;
    if (guest && !guest.canWrite) {
      setToggleError(t('guest.readOnlyNotification'));
      return;
    }
    const wasOn = done.has(m.idOriginal);
    const newOn = !wasOn;

    // Optimistic UI
    setDone(prev => {
      const next = new Set(prev);
      newOn ? next.add(m.idOriginal) : next.delete(m.idOriginal);
      return next;
    });

    try {
      if (newOn) {
        // Upsert payload mirrors iOS MilestoneUpsert exactly
        await supabase.from('glowpath_user_progress').upsert({
          user_id: effectiveUserId,
          milestone_id: m.id,
          milestone_id_original: m.idOriginal,
          is_completed: true,
          week: m.week,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,milestone_id_original' });
      } else {
        // Delete on toggle off — matches iOS
        await supabase.from('glowpath_user_progress').delete()
          .eq('user_id', effectiveUserId)
          .eq('milestone_id_original', m.idOriginal);
      }
    } catch (err) {
      // Revert
      setDone(prev => {
        const next = new Set(prev);
        newOn ? next.delete(m.idOriginal) : next.add(m.idOriginal);
        return next;
      });
      setToggleError(t('errors.couldNotSave'));
      console.warn('GlowPath toggle:', err);
    }
  };

  // ── Premium gate — coral palette matching iOS GlowPathTabView ──────────
  if (!isPremium) {
    return (
      <div className="flex flex-col items-center py-16 gap-4 px-4">
        <div className="w-16 h-16 rounded-2xl bg-[#F28C82]/10 flex items-center justify-center">
          <Sparkles size={32} color="#F28C82" />
        </div>
        <h3 className="text-base font-bold text-[#4A2C2A]">{t('glowPath.title')}</h3>
        <p className="text-sm text-[#4A2C2A]/60 text-center">{t('glowPath.subtitle')}</p>
        <button
          type="button"
          onClick={() => router.push('/premium')}
          className="px-6 py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95 transition-transform"
        >
          {t('common.upgradeToPremium')}
        </button>
      </div>
    );
  }

  // Filter to milestones for the displayed week
  const weekMilestones = allMilestones.filter(m => m.week === displayWeek);
  const weekDone = weekMilestones.filter(m => done.has(m.idOriginal)).length;
  const progressPct = weekMilestones.length > 0 ? weekDone / weekMilestones.length : 0;

  // ── Loading state ────────────────────────────────────────────────────────
  if (loading && allMilestones.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    );
  }

  // Trimester label for the displayed week (matches iOS trimesterLabel)
  const trimesterLabel = (() => {
    if (displayWeek <= 13) return '1st Trimester';
    if (displayWeek <= 26) return '2nd Trimester';
    return '3rd Trimester';
  })();

  // Pick a week-specific emoji for the milestone card (matches iOS weekEmoji feel)
  function weekEmoji(week: number): string {
    if (week <= 4)  return '🌱';
    if (week <= 8)  return '🌸';
    if (week <= 12) return '🍒';
    if (week <= 16) return '🍑';
    if (week <= 20) return '🥑';
    if (week <= 24) return '🌽';
    if (week <= 28) return '🍆';
    if (week <= 32) return '🥥';
    if (week <= 36) return '🍍';
    return '🎀';
  }

  return (
    <div className="space-y-3">
      {/* Toggle error banner */}
      {toggleError && (
        <div className="flex items-center gap-2 bg-orange-50 border border-orange-200 rounded-xl px-3 py-2">
          <AlertCircle size={14} color="#F59E0B" />
          <p className="flex-1 text-xs text-[#4A2C2A]">{toggleError}</p>
          <button type="button" onClick={() => setToggleError('')}>×</button>
        </div>
      )}

      {/* ── Week navigation chips — coral active pill with trimester label inside (matches iOS) ── */}
      <div className="flex items-center gap-2">
        {displayWeek > 1 ? (
          <button
            type="button"
            onClick={() => setDisplayWeek(w => Math.max(1, w - 1))}
            aria-label={t('common.previousWeek')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F5E5DD]/70 text-[11px] font-semibold text-[#4A2C2A]/55 active:opacity-70"
          >
            <ChevronLeft size={11} strokeWidth={2.5} />
            {t('todo.wkShort').replace('{{n}}', String(displayWeek - 1)).replace('{n}', String(displayWeek - 1))}
          </button>
        ) : <div className="w-16" />}

        {/* Center pill — week + trimester stacked (matches iOS lines 3004-3012) */}
        <div className="flex-1 flex flex-col items-center gap-0.5 px-3.5 py-2 rounded-full bg-[#F28C82]/10">
          <span className="text-[14px] font-bold text-[#F28C82]">
            {t('todo.weekN').replace('{{n}}', String(displayWeek)).replace('{n}', String(displayWeek))}
          </span>
          <span className="text-[10px] font-semibold text-[#F28C82]/75">
            {trimesterLabel}
          </span>
        </div>

        {displayWeek < 40 ? (
          <button
            type="button"
            onClick={() => setDisplayWeek(w => Math.min(40, w + 1))}
            aria-label={t('common.nextWeek')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F5E5DD]/70 text-[11px] font-semibold text-[#4A2C2A]/55 active:opacity-70"
          >
            {t('todo.wkShort').replace('{{n}}', String(displayWeek + 1)).replace('{n}', String(displayWeek + 1))}
            <ChevronRight size={11} strokeWidth={2.5} />
          </button>
        ) : <div className="w-16" />}
      </div>

      {/* Progress summary card — coral palette */}
      {weekMilestones.length > 0 && (
        <div className="bg-white rounded-2xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] p-4 flex items-center gap-3">
          <div className="flex-1">
            <p className="text-sm font-semibold text-[#4A2C2A]">
              {t('glowPath.yourProgress')}
            </p>
            <p className="text-xs text-[#4A2C2A]/60 mt-0.5">
              {weekDone}/{weekMilestones.length} {t('glowPath.complete')}
            </p>
          </div>
          <div className="relative w-12 h-12 flex-shrink-0">
            <svg width={50} height={50} className="rotate-[-90deg]">
              <circle cx={25} cy={25} r={21} stroke="#F5E5DD" strokeWidth={4} fill="none" />
              <circle
                cx={25} cy={25} r={21}
                stroke="#F28C82" strokeWidth={4} fill="none" strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 21}`}
                strokeDashoffset={`${2 * Math.PI * 21 * (1 - progressPct)}`}
                className="transition-[stroke-dashoffset] duration-500"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-[#F28C82]">
              {Math.round(progressPct * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* ── Milestone cards — individual white cards with big emoji + title + description (iOS glowMilestoneCard) ── */}
      {weekMilestones.length === 0 ? (
        <div className="flex flex-col items-center py-16 gap-3 bg-white rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.05)] px-6">
          <span className="text-[44px]">✨</span>
          <p className="text-sm font-bold text-[#4A2C2A]/65 text-center">
            {t('glowPath.noMilestones')}
          </p>
          <p className="text-xs text-[#4A2C2A]/40 text-center">
            {t('milestones.swipeExplore') || 'Use the chevrons to explore other weeks.'}
          </p>
        </div>
      ) : (
        weekMilestones.map(m => {
          const completed = done.has(m.idOriginal);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => toggleMilestone(m)}
              className={`w-full bg-white rounded-2xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4 flex items-start gap-3 text-left active:scale-[0.99] transition-transform ${
                completed ? 'border-2 border-[#F28C82]/40 bg-[#F28C82]/5' : ''
              }`}
            >
              {/* Big emoji — matches iOS weekEmoji */}
              <span className="text-[32px] leading-none flex-shrink-0 mt-0.5">
                {weekEmoji(m.week)}
              </span>
              <div className="flex-1 min-w-0">
                <p className={`text-[15px] font-bold leading-snug ${completed ? 'line-through text-[#4A2C2A]/45' : 'text-[#4A2C2A]'}`}>
                  {m.milestone}
                </p>
                {m.description && (
                  <p className={`text-[12px] mt-1 leading-relaxed ${completed ? 'text-[#4A2C2A]/30' : 'text-[#4A2C2A]/65'}`}>
                    {m.description}
                  </p>
                )}
              </div>
              {/* Completion check — small coral check on the right (replaces the iOS-less checkbox row) */}
              {completed ? (
                <CheckCircle size={20} color="#F28C82" className="flex-shrink-0 mt-0.5" />
              ) : (
                <Circle size={20} color="#4A2C2A" className="flex-shrink-0 mt-0.5 opacity-25" />
              )}
            </button>
          );
        })
      )}

      <div className="h-2" />
    </div>
  );
}
