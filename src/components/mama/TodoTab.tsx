'use client';

// TodoTab — mirrors iOS TodoTabView in MamaListView.swift exactly.
// • Table: daily_task_templates
// • Columns: id, id_original, pregnancy_stages, week, task, trimester (lowercase, no quotes)
// • Filter: eq("week", week) + eq("language", "English"/"Spanish"/…) — FULL language name
// • Fallback: if user-language returns 0 rows, retry with eq("language", "English")
// • Order: .order("id")
// • Progress: user_daily_task_progress upsert with conflict "user_id,task_id" (NOT task_id_original)
// • Layout: week chip navigator (prev / "Week N" / next + calendar toggle), summary card with ring,
//   round coral checkmark on LEFT of each task row
import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Calendar, Check, Grid3x3 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

// Map language code → FULL English name used in daily_task_templates.language
const LANG_FULL_NAME: Record<string, string> = {
  en: 'English',  es: 'Spanish',  fr: 'French',  pt: 'Portuguese', de: 'German',
  ro: 'Romanian', zh: 'Chinese',  ja: 'Japanese', ko: 'Korean',   hi: 'Hindi',
  ar: 'Arabic',   ru: 'Russian',  ur: 'Urdu',    sw: 'Swahili',
};

interface TaskTemplate {
  id: number;
  id_original: number;
  pregnancy_stages: string | null;
  week: number;
  task: string;
  trimester: string | null;
}

// Calculate current pregnancy week from due date
function calcWeek(dueDate?: string): number {
  if (!dueDate) return 1;
  const due = new Date(dueDate);
  const today = new Date();
  const daysLeft = Math.round((due.getTime() - today.getTime()) / 86400000);
  return Math.max(1, Math.min(40, 40 - Math.round(daysLeft / 7)));
}

export default function TodoTab() {
  const { user, guest } = useUser();
  const { t, language } = useLanguage();
  const currentWeek = calcWeek(user?.dueDate);

  const [displayWeek, setDisplayWeek] = useState(currentWeek);
  const [tasks, setTasks] = useState<TaskTemplate[]>([]);
  // Set of completed task IDs (matching iOS doneSet keyed off idOriginal)
  const [done, setDone] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarStats, setCalendarStats] = useState<Record<number, { total: number; done: number }>>({});

  const effectiveUserId = guest?.ownerId || user?.id;

  const load = useCallback(async (week: number) => {
    setLoading(true);
    try {
      const langName = LANG_FULL_NAME[language] || 'English';

      // Step 1: templates in user's language
      let { data: tplData } = await supabase
        .from('daily_task_templates')
        .select('id, id_original, pregnancy_stages, week, task, trimester')
        .eq('week', week)
        .eq('language', langName)
        .order('id', { ascending: true });

      // Step 2: fallback to English if empty
      if (!tplData || tplData.length === 0) {
        const fb = await supabase
          .from('daily_task_templates')
          .select('id, id_original, pregnancy_stages, week, task, trimester')
          .eq('week', week)
          .eq('language', 'English')
          .order('id', { ascending: true });
        tplData = fb.data;
      }
      setTasks((tplData || []) as TaskTemplate[]);

      // Step 3: progress for the effective user (covers guest mode)
      if (effectiveUserId) {
        const { data: progData } = await supabase
          .from('user_daily_task_progress')
          .select('task_id_original, is_completed')
          .eq('user_id', effectiveUserId)
          .eq('is_completed', true);
        setDone(new Set((progData || []).map(p => p.task_id_original as number)));
      } else {
        setDone(new Set());
      }
    } finally {
      setLoading(false);
    }
  }, [language, effectiveUserId]);

  useEffect(() => { load(displayWeek); }, [load, displayWeek]);

  // Load 40-week stats when opening the calendar view
  const loadCalendarStats = useCallback(async () => {
    const langName = LANG_FULL_NAME[language] || 'English';
    const [tplRes, progRes] = await Promise.all([
      supabase.from('daily_task_templates')
        .select('id_original, week')
        .eq('language', langName),
      effectiveUserId
        ? supabase.from('user_daily_task_progress')
            .select('task_id_original')
            .eq('user_id', effectiveUserId)
            .eq('is_completed', true)
        : Promise.resolve({ data: [] }),
    ]);
    const stats: Record<number, { total: number; done: number }> = {};
    const completedSet = new Set((progRes.data || []).map((p: any) => p.task_id_original));
    for (const row of (tplRes.data || []) as { id_original: number; week: number }[]) {
      if (!stats[row.week]) stats[row.week] = { total: 0, done: 0 };
      stats[row.week].total += 1;
      if (completedSet.has(row.id_original)) stats[row.week].done += 1;
    }
    setCalendarStats(stats);
  }, [language, effectiveUserId]);

  useEffect(() => {
    if (showCalendar) loadCalendarStats();
  }, [showCalendar, loadCalendarStats]);

  // Toggle a task — optimistic UI + upsert/delete in user_daily_task_progress.
  // Upsert payload mirrors iOS UserTaskProgressUpsert (task_id, task_id_original, name_key).
  // Conflict key matches iOS: "user_id,task_id".
  const toggleTask = async (task: TaskTemplate) => {
    if (!effectiveUserId || !user?.isRegistered) return;
    if (guest && !guest.canWrite) return;

    const wasOn = done.has(task.id_original);
    const newOn = !wasOn;
    setDone(prev => {
      const next = new Set(prev);
      newOn ? next.add(task.id_original) : next.delete(task.id_original);
      return next;
    });

    try {
      await supabase.from('user_daily_task_progress').upsert({
        user_id: effectiveUserId,
        task_id: task.id,
        task_id_original: task.id_original,
        is_completed: newOn,
        notes: '',
        name_key: task.task,
      }, { onConflict: 'user_id,task_id' });
    } catch (err) {
      // Revert on failure
      setDone(prev => {
        const next = new Set(prev);
        newOn ? next.delete(task.id_original) : next.add(task.id_original);
        return next;
      });
      console.warn('TodoTab toggle:', err);
    }
  };

  const doneCount = tasks.filter(tk => done.has(tk.id_original)).length;
  const progressPct = tasks.length > 0 ? doneCount / tasks.length : 0;

  // ── Calendar view (40-week grid) ─────────────────────────────────────────
  if (showCalendar) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <button
            type="button"
            onClick={() => setShowCalendar(false)}
            className="flex items-center gap-1 text-sm font-semibold text-[#F28C82] active:opacity-60"
            aria-label={t('todo.backToTasks')}
          >
            <ChevronLeft size={16} strokeWidth={2.5} />
            {t('common.back')}
          </button>
          <h2 className="flex-1 text-center text-sm font-bold text-[#4A2C2A]">
            {t('todo.calendarView')}
          </h2>
          <div className="w-12" />
        </div>

        {/* 8 columns × 5 rows = 40 weeks */}
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 40 }, (_, i) => i + 1).map(week => {
            const s = calendarStats[week] || { total: 0, done: 0 };
            const pct = s.total > 0 ? s.done / s.total : 0;
            const isCurrent = week === currentWeek;
            const isComplete = s.total > 0 && s.done === s.total;
            return (
              <button
                key={week}
                type="button"
                onClick={() => { setDisplayWeek(week); setShowCalendar(false); }}
                className={`relative aspect-square rounded-xl flex flex-col items-center justify-center text-xs font-bold active:scale-95 transition-transform ${
                  isComplete
                    ? 'bg-[#F28C82] text-white'
                    : isCurrent
                      ? 'bg-[#F28C82]/10 text-[#F28C82] border-2 border-[#F28C82]'
                      : 'bg-white text-[#4A2C2A] shadow-sm'
                }`}
              >
                <span className="text-base">{week}</span>
                {s.total > 0 && (
                  <span className={`text-[9px] ${isComplete ? 'text-white/80' : 'text-[#4A2C2A]/50'}`}>
                    {s.done}/{s.total}
                  </span>
                )}
                {/* tiny progress dot ring */}
                {s.total > 0 && !isComplete && (
                  <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-6 h-0.5 bg-[#F5E5DD] rounded-full overflow-hidden">
                    {/* eslint-disable-next-line react/forbid-dom-props -- dynamic percentage cannot be a static class */}
                    <span
                      className="block h-full bg-[#F28C82]"
                      style={{ width: `${pct * 100}%` }}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ── Loading state ────────────────────────────────────────────────────────
  if (loading && tasks.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    );
  }

  // ── Main todo view ───────────────────────────────────────────────────────
  return (
    <div className="space-y-3">
      {/* Week navigation chips + calendar toggle */}
      <div className="flex items-center gap-2">
        {displayWeek > 1 ? (
          <button
            type="button"
            onClick={() => setDisplayWeek(w => Math.max(1, w - 1))}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F5E5DD]/70 text-[11px] font-semibold text-[#4A2C2A]/55 active:opacity-70"
            aria-label={t('common.previousWeek')}
          >
            <ChevronLeft size={11} strokeWidth={2.5} />
            {t('todo.wkShort').replace('{{n}}', String(displayWeek - 1)).replace('{n}', String(displayWeek - 1))}
          </button>
        ) : <div className="w-16" />}

        <span className="flex-1 text-center px-3.5 py-1.5 rounded-full bg-[#F28C82]/10 text-[13px] font-bold text-[#F28C82]">
          {t('todo.weekN').replace('{{n}}', String(displayWeek)).replace('{n}', String(displayWeek))}
        </span>

        {displayWeek < 40 ? (
          <button
            type="button"
            onClick={() => setDisplayWeek(w => Math.min(40, w + 1))}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F5E5DD]/70 text-[11px] font-semibold text-[#4A2C2A]/55 active:opacity-70"
            aria-label={t('common.nextWeek')}
          >
            {t('todo.wkShort').replace('{{n}}', String(displayWeek + 1)).replace('{n}', String(displayWeek + 1))}
            <ChevronRight size={11} strokeWidth={2.5} />
          </button>
        ) : <div className="w-16" />}

        {/* Calendar grid toggle */}
        <button
          type="button"
          onClick={() => setShowCalendar(true)}
          className="w-8 h-8 rounded-full bg-[#F28C82]/10 flex items-center justify-center active:opacity-70"
          aria-label={t('todo.calendarView')}
        >
          <Grid3x3 size={15} color="#F28C82" strokeWidth={2.2} />
        </button>
      </div>

      {/* Summary card with circular ring */}
      <div className="bg-white rounded-2xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] p-4 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-[#4A2C2A]">
            {t('todo.weekNTasks').replace('{{n}}', String(displayWeek)).replace('{n}', String(displayWeek))}
          </p>
          <p className="text-xs text-[#4A2C2A]/60 mt-0.5">
            {doneCount} {t('todo.of')} {tasks.length}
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

      {/* Task list */}
      {tasks.length === 0 ? (
        <div className="flex flex-col items-center py-12 gap-3">
          <Calendar size={36} color="#F28C82" opacity={0.4} />
          <p className="text-sm text-[#4A2C2A]/50 text-center">{t('todo.noTasks')}</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] overflow-hidden">
          {tasks.map((task, i) => {
            const isDone = done.has(task.id_original);
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => toggleTask(task)}
                className={`w-full flex items-start gap-3 px-4 py-3 text-left active:bg-[#F5E5DD]/30 ${i > 0 ? 'border-t border-[#F5E5DD]' : ''}`}
              >
                {/* Round coral checkmark — matches iOS todoRow */}
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                    isDone ? 'bg-[#F28C82]' : 'bg-[#F5E5DD]'
                  }`}
                >
                  {isDone && <Check size={14} color="white" strokeWidth={3} />}
                </span>
                <span
                  className={`flex-1 text-sm leading-relaxed ${
                    isDone ? 'line-through text-[#4A2C2A]/50' : 'text-[#4A2C2A]'
                  }`}
                >
                  {task.task}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="h-2" />
    </div>
  );
}
