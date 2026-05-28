'use client';

// ContractionsTab — mirrors iOS ContractionTrackerView.swift exactly.
// Timer / History / Statistics sub-tabs.
// Stop timer opens a DETAIL WIZARD modal (matches iOS .sheet) capturing:
//   intensity (1-10), pain_level (1-10), coping_level (string), symptoms (string[]),
//   notes, location.
// User can SAVE (full record) or SKIP (timer-only).
// Saves to `contractions` table with same column names as web schema.
import { useState, useEffect, useCallback, useRef } from 'react';
import { Timer, List, BarChart2, Play, Square, Trash2, AlertTriangle, X, Check } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

interface ContractionRecord {
  id: string;
  start_time: string;
  end_time: string;
  duration_seconds: number;
  intensity?: number;
  pain_level?: number;
  coping_level?: string;
  symptoms?: string[];
  location?: string;
  notes?: string;
}

// Pending contraction held between stop-tap and detail-wizard save/skip
interface PendingContraction {
  startTime: Date;
  endTime: Date;
  durationSeconds: number;
}

// Fixed symptom list — matches iOS symptomsList exactly (6 options)
const SYMPTOMS_LIST = [
  'Back Pain', 'Nausea', 'Pressure', 'Cramping', 'Bleeding', 'Water Broke',
] as const;

// iOS coping emojis (ContractionTrackerView.swift:412-414): 😊 / 😰 / 😢
// codes match iOS DB values exactly so cross-platform history reads cleanly.
const COPING_LEVELS = [
  { value: 'coping',      emoji: '😊', labelKey: 'contractionTracker.copingState' },
  { value: 'stressed',    emoji: '😰', labelKey: 'contractionTracker.stressedState' },
  { value: 'overwhelmed', emoji: '😢', labelKey: 'contractionTracker.overwhelmedState' },
] as const;

type InnerTab = 'timer' | 'history' | 'statistics';

// Format elapsed seconds as MM:SS
function fmtElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Format duration in seconds to human readable
function fmtDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}

// Format ISO timestamp to local time
function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Format ISO timestamp to date
function fmtDate(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function ContractionsTab() {
  const { user } = useUser();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<InnerTab>('timer');
  const [contractions, setContractions] = useState<ContractionRecord[]>([]);
  const [isTracking, setIsTracking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [intensity, setIntensity] = useState(5);
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Detail-view modal — opens when a history row is tapped (read-only)
  const [viewingDetail, setViewingDetail] = useState<ContractionRecord | null>(null);

  // Detail wizard sheet — opens after stop. Held until user saves or skips.
  const [pendingContraction, setPendingContraction] = useState<PendingContraction | null>(null);
  const [wizardIntensity, setWizardIntensity] = useState(5);
  const [wizardPain, setWizardPain] = useState(5);
  const [wizardCoping, setWizardCoping] = useState<string>('coping');
  const [wizardSymptoms, setWizardSymptoms] = useState<Set<string>>(new Set());
  const [wizardLocation, setWizardLocation] = useState<string>('');
  const [wizardNotes, setWizardNotes] = useState<string>('');

  const fetchContractions = useCallback(async () => {
    if (!user?.id || !user.isRegistered) { setLoading(false); return; }
    const { data } = await supabase.from('contractions')
      .select('id, start_time, end_time, duration_seconds, intensity, pain_level, coping_level, symptoms, location, notes')
      .eq('user_id', user.id)
      .order('start_time', { ascending: false })
      .limit(100);
    setContractions((data as ContractionRecord[]) || []);
    setLoading(false);
  }, [user?.id, user?.isRegistered]);

  useEffect(() => { fetchContractions(); }, [fetchContractions]);

  // Start timer
  const startContraction = () => {
    setStartTime(new Date());
    setElapsed(0);
    setIsTracking(true);
    timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000);
  };

  // Stop timer — opens detail wizard (matches iOS pendingContraction flow).
  // No save happens here; user must either submit the wizard or skip it.
  const stopContraction = () => {
    if (!timerRef.current) return;
    clearInterval(timerRef.current);
    timerRef.current = null;
    setIsTracking(false);
    if (!startTime) return;

    const endTime = new Date();
    setPendingContraction({
      startTime,
      endTime,
      durationSeconds: elapsed,
    });
    // Pre-fill wizard with timer intensity, reset other fields
    setWizardIntensity(intensity);
    setWizardPain(5);
    setWizardCoping('coping');
    setWizardSymptoms(new Set());
    setWizardLocation('');
    setWizardNotes('');
  };

  // Persist full contraction record (with all wizard fields) and close the sheet.
  const saveWithDetails = async () => {
    if (!pendingContraction || !user?.id || !user.isRegistered) return;
    setIsSaving(true);
    await supabase.from('contractions').insert({
      user_id: user.id,
      start_time: pendingContraction.startTime.toISOString(),
      end_time: pendingContraction.endTime.toISOString(),
      duration_seconds: pendingContraction.durationSeconds,
      intensity: wizardIntensity,
      pain_level: wizardPain,
      coping_level: wizardCoping,
      symptoms: Array.from(wizardSymptoms),
      location: wizardLocation || null,
      notes: wizardNotes || null,
      platform: 'mobile',
    });
    setPendingContraction(null);
    setElapsed(0);
    setIsSaving(false);
    fetchContractions();
  };

  // Skip the wizard — save just the timer data (no details).
  const skipWithTimerOnly = async () => {
    if (!pendingContraction || !user?.id || !user.isRegistered) return;
    setIsSaving(true);
    await supabase.from('contractions').insert({
      user_id: user.id,
      start_time: pendingContraction.startTime.toISOString(),
      end_time: pendingContraction.endTime.toISOString(),
      duration_seconds: pendingContraction.durationSeconds,
      intensity: wizardIntensity,
      platform: 'mobile',
    });
    setPendingContraction(null);
    setElapsed(0);
    setIsSaving(false);
    fetchContractions();
  };

  // Toggle a symptom checkbox inside the wizard
  const toggleSymptom = (s: string) => {
    setWizardSymptoms(prev => {
      const next = new Set(prev);
      next.has(s) ? next.delete(s) : next.add(s);
      return next;
    });
  };

  // Delete a contraction record
  const deleteContraction = async (id: string) => {
    await supabase.from('contractions').delete().eq('id', id);
    setContractions(c => c.filter(x => x.id !== id));
  };

  // Cleanup timer on unmount
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  // Lock body scroll while the post-stop detail wizard is open so iOS Safari
  // doesn't bubble swipes up to the page underneath.
  useEffect(() => {
    if (!pendingContraction) return;
    const prevOverflow   = document.body.style.overflow;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow         = 'hidden';
    document.body.style.overscrollBehavior = 'contain';
    return () => {
      document.body.style.overflow         = prevOverflow;
      document.body.style.overscrollBehavior = prevOverscroll;
    };
  }, [pendingContraction]);

  // Compute statistics
  const stats = contractions.length >= 2 ? (() => {
    const durations = contractions.map(c => c.duration_seconds);
    const avgDur = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
    const intensities = contractions.filter(c => c.intensity).map(c => c.intensity as number);
    const avgInt = intensities.length ? Math.round(intensities.reduce((a, b) => a + b, 0) / intensities.length) : 0;

    // Frequency: avg minutes between contraction starts
    const sorted = [...contractions].sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const diff = (new Date(sorted[i].start_time).getTime() - new Date(sorted[i - 1].start_time).getTime()) / 60000;
      intervals.push(diff);
    }
    const avgFreq = intervals.length ? Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length) : 0;

    return { count: contractions.length, avgDur, avgInt, avgFreq };
  })() : null;

  const innerTabs: { id: InnerTab; label: string; icon: React.ElementType }[] = [
    { id: 'timer', label: 'Timer', icon: Timer },
    { id: 'history', label: 'History', icon: List },
    { id: 'statistics', label: 'Statistics', icon: BarChart2 },
  ];

  return (
    <div className="space-y-3">
      {/* Inner tab bar */}
      <div className="bg-white rounded-2xl p-1 shadow-sm flex gap-1">
        {innerTabs.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button"
            onClick={() => setActiveTab(id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeTab === id ? 'bg-[#F28C82] text-white' : 'text-[#4A2C2A]/50'
            }`}>
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {/* Medical disclaimer */}
      {activeTab === 'timer' && (
        <div className="bg-[#F28C82]/10 border border-[#F28C82]/25 rounded-2xl p-3 flex gap-2">
          <AlertTriangle size={16} color="#F28C82" className="flex-shrink-0 mt-0.5" />
          <p className="text-xs text-[#F28C82] leading-relaxed">
            {t('contractionTracker.medicalDisclaimer')}
          </p>
        </div>
      )}

      {/* Timer tab */}
      {activeTab === 'timer' && (
        <div className="space-y-3">
          {/* Timer display */}
          <div className="bg-white rounded-3xl p-8 shadow-sm flex flex-col items-center gap-6">
            {/* Pulse ring */}
            <div className={`relative w-32 h-32 rounded-full flex items-center justify-center ${isTracking ? 'animate-pulse' : ''}`}
              style={{ backgroundColor: `rgba(167,139,250,${isTracking ? 0.15 : 0.08})` }}>
              <div className="w-24 h-24 rounded-full flex items-center justify-center"
                style={{ backgroundColor: `rgba(167,139,250,${isTracking ? 0.25 : 0.12})` }}>
                <span className="text-3xl font-mono font-bold text-[#F28C82]">{fmtElapsed(elapsed)}</span>
              </div>
            </div>

            {/* Intensity slider */}
            <div className="w-full space-y-1">
              <div className="flex justify-between text-xs text-[#4A2C2A]/50">
                <span>{t('contractionTracker.intensity')}</span>
                <span className="font-semibold text-[#F28C82]">{intensity}/10</span>
              </div>
              <input type="range" min={1} max={10} value={intensity}
                onChange={e => setIntensity(Number(e.target.value))}
                aria-label={t('contractionTracker.intensityAria')}
                className="w-full accent-[#F28C82]" />
            </div>

            {/* Start / Stop button */}
            <button type="button"
              onClick={isTracking ? stopContraction : startContraction}
              disabled={isSaving}
              className={`w-40 py-4 rounded-full font-semibold text-white text-base flex items-center justify-center gap-2 transition-all active:scale-95 ${
                isTracking ? 'bg-[#E07060]' : 'bg-[#F28C82]'
              } shadow-lg disabled:opacity-50`}>
              {isSaving ? (
                <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : isTracking ? (
                <><Square size={18} /> {t('contractionTracker.stopButton')}</>
              ) : (
                <><Play size={18} /> {t('contractionTracker.startButton')}</>
              )}
            </button>
          </div>

          {/* Last contraction quick stats */}
          {contractions.length > 0 && stats && (
            <div className="bg-white rounded-2xl p-4 shadow-sm grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="text-xs text-[#4A2C2A]/50">{t('contractionTracker.avgDuration')}</p>
                <p className="text-sm font-bold text-[#4A2C2A]">{fmtDuration(stats.avgDur)}</p>
              </div>
              <div>
                <p className="text-xs text-[#4A2C2A]/50">{t('contractionTracker.frequency')}</p>
                <p className="text-sm font-bold text-[#4A2C2A]">{stats.avgFreq}{t('contractionTracker.minutesApart')}</p>
              </div>
              <div>
                <p className="text-xs text-[#4A2C2A]/50">{t('contractionTracker.total')}</p>
                <p className="text-sm font-bold text-[#4A2C2A]">{stats.count}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* History tab — list of recorded contractions, tap to view details */}
      {activeTab === 'history' && (
        loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
          </div>
        ) : contractions.length === 0 ? (
          <div className="flex flex-col items-center py-16 gap-3">
            <Timer size={40} color="#4A2C2A" opacity={0.2} />
            <p className="text-sm text-[#4A2C2A]/40">{t('contractionStats.startTracking')}</p>
            {!user?.isRegistered && (
              <p className="text-xs text-[#4A2C2A]/35 text-center px-6">
                {t('contractionTracker.signInToTrack') || 'Sign in to save your contraction history.'}
              </p>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
            {contractions.map((c, i) => (
              <div key={c.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5E5DD]' : ''}`}>
                {/* Tap area opens detail modal */}
                <button
                  type="button"
                  onClick={() => setViewingDetail(c)}
                  className="flex-1 min-w-0 text-left active:opacity-70"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#F28C82] flex-shrink-0" />
                    <p className="text-sm font-semibold text-[#4A2C2A]">
                      {fmtTime(c.start_time)} → {c.end_time ? fmtTime(c.end_time) : '…'}
                    </p>
                    {c.intensity && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#F28C82]/15 text-[#F28C82] ml-auto">
                        {c.intensity}/10
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#4A2C2A]/55 mt-0.5">
                    {fmtDate(c.start_time)} · {fmtDuration(c.duration_seconds)}
                    {c.coping_level ? ` · ${c.coping_level}` : ''}
                  </p>
                  {c.symptoms && c.symptoms.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {c.symptoms.slice(0, 3).map(s => (
                        <span key={s} className="text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-[#F5E5DD]/60 text-[#4A2C2A]/65">
                          {s}
                        </span>
                      ))}
                      {c.symptoms.length > 3 && (
                        <span className="text-[9px] text-[#4A2C2A]/40">+{c.symptoms.length - 3}</span>
                      )}
                    </div>
                  )}
                  {c.notes && (
                    <p className="text-[10px] text-[#4A2C2A]/50 mt-0.5 line-clamp-1">📝 {c.notes}</p>
                  )}
                </button>
                <button type="button" aria-label={t('contractionTracker.deleteAria')}
                  onClick={() => deleteContraction(c.id)}
                  className="p-2 rounded-xl bg-red-50 active:scale-95 flex-shrink-0">
                  <Trash2 size={14} color="#EF4444" />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {/* Statistics tab — rebuilt to match iOS ContractionTracker Statistics ── */}
      {activeTab === 'statistics' && (
        !stats ? (
          <div className="flex flex-col items-center py-16 gap-3">
            <BarChart2 size={40} color="#4A2C2A" opacity={0.2} />
            <p className="text-sm text-[#4A2C2A]/40">{t('contractionStats.startTracking')}</p>
          </div>
        ) : (() => {
          // Window-based metrics matching iOS Statistics
          const now = Date.now();
          const inLastHour = contractions.filter(c => (now - new Date(c.start_time).getTime()) < 60 * 60_000).length;
          const inLast6h   = contractions.filter(c => (now - new Date(c.start_time).getTime()) < 6 * 60 * 60_000).length;
          const peakInt    = contractions.reduce((m, c) => Math.max(m, c.intensity || 0), 0);
          const longest    = contractions.reduce((m, c) => Math.max(m, c.duration_seconds || 0), 0);
          const symptomCounts = new Map<string, number>();
          for (const c of contractions) {
            for (const s of (c.symptoms || [])) symptomCounts.set(s, (symptomCounts.get(s) || 0) + 1);
          }
          const topSymptoms = [...symptomCounts.entries()].sort(([, a], [, b]) => b - a).slice(0, 3);
          // 5-1-1 rule check
          const meets511 = stats.avgFreq <= 5 && stats.avgDur >= 60;
          return (
          <div className="space-y-3">
            {/* Summary cells row */}
            <div className="grid grid-cols-4 gap-2">
              <StatCell icon="📊" value={String(stats.count)} title={t('contractionStats.totalContractions') || 'Total'} />
              <StatCell icon="🕒" value={String(inLastHour)} title={t('contractionStats.lastHour') || 'Last hour'} />
              <StatCell icon="📅" value={String(inLast6h)} title={t('contractionStats.last6Hours') || 'Last 6h'} />
              <StatCell icon="🔥" value={`${stats.avgInt}/10`} title={t('contractionStats.avgIntensity') || 'Avg int.'} />
            </div>

            {/* Key metrics card */}
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <p className="text-xs font-semibold text-[#4A2C2A]/50 mb-3">{t('contractionStats.keyMetrics')}</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: t('contractionStats.avgDuration'), value: fmtDuration(stats.avgDur) },
                  { label: t('contractionStats.frequency'),   value: `${stats.avgFreq}m` },
                  { label: t('contractionStats.peakIntensity') || 'Peak intensity', value: peakInt ? `${peakInt}/10` : '—' },
                  { label: t('contractionStats.longest') || 'Longest', value: fmtDuration(longest) },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-[#F5E5DD]/50 rounded-xl p-3">
                    <p className="text-xs text-[#4A2C2A]/50">{label}</p>
                    <p className="text-lg font-bold text-[#F28C82]">{value}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Top symptoms */}
            {topSymptoms.length > 0 && (
              <div className="bg-white rounded-2xl p-4 shadow-sm">
                <p className="text-xs font-semibold text-[#4A2C2A]/50 mb-2">
                  {t('contractionStats.topSymptoms') || 'Most common symptoms'}
                </p>
                <div className="space-y-2">
                  {topSymptoms.map(([name, count]) => {
                    const pct = (count / contractions.length);
                    return (
                      <div key={name} className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] text-[#4A2C2A] flex-1 truncate">{name}</span>
                          <span className="text-[12px] font-bold text-[#4A2C2A]">{count}</span>
                          <span className="text-[10px] text-[#4A2C2A]/45">({Math.round(pct * 100)}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F5E5DD]/50 overflow-hidden">
                          {/* eslint-disable-next-line react/forbid-dom-props -- dynamic bar */}
                          <div className="h-full bg-[#F28C82] rounded-full" style={{ width: `${pct * 100}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 5-1-1 alert with red banner if applicable */}
            <div className={`rounded-2xl p-4 shadow-sm ${meets511 ? 'bg-red-500/10 border border-red-500/30' : 'bg-white'}`}>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[16px]">{meets511 ? '🚨' : '💡'}</span>
                <p className="text-[13px] font-bold text-[#4A2C2A]">
                  {meets511 ? (t('contractionTracker.fiveOneOneAlertTitle') || '5-1-1 Rule Met') : (t('contractionTracker.fiveOneOne') || '5-1-1 Rule')}
                </p>
              </div>
              <p className={`text-xs ${meets511 ? 'text-red-700' : 'text-[#4A2C2A]/60'}`}>
                {meets511 ? t('contractionTracker.fiveOneOneAlert') : t('contractionTracker.fiveOneOneInfo')}
              </p>
            </div>

          </div>
          );
        })()
      )}

      {/* ── Read-only contraction detail modal — opens from History tap ── */}
      {viewingDetail && (
        <div
          className="fixed inset-0 z-[60] modal-overlay flex items-end sm:items-center justify-center"
          onClick={() => setViewingDetail(null)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-3xl flex flex-col"
            // eslint-disable-next-line react/forbid-dom-props -- viewport-driven sizing
            style={{ width: 'min(100vw, 460px)', maxHeight: '85dvh' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#F5E5DD] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#4A2C2A]">
                {t('contractionTracker.detailsTitle') || 'Contraction Details'}
              </h3>
              <button type="button" onClick={() => setViewingDetail(null)} aria-label={t('common.close')}>
                <X size={18} color="#4A2C2A" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Time + duration */}
              <div className="bg-[#F28C82]/8 rounded-2xl p-4 text-center space-y-1.5">
                <p className="text-[12px] text-[#4A2C2A]/60">{fmtDate(viewingDetail.start_time)}</p>
                <p className="text-[18px] font-bold text-[#4A2C2A] font-rounded">
                  {fmtTime(viewingDetail.start_time)} → {viewingDetail.end_time ? fmtTime(viewingDetail.end_time) : '…'}
                </p>
                <span className="inline-block px-3 py-1 rounded-full bg-[#F28C82] text-white text-[13px] font-bold">
                  {fmtDuration(viewingDetail.duration_seconds)}
                </span>
              </div>

              {/* Detail grid */}
              <div className="grid grid-cols-2 gap-2">
                <DetailCell label={t('contractionTracker.intensity')} value={viewingDetail.intensity ? `${viewingDetail.intensity}/10` : '—'} />
                <DetailCell label={t('contractionTracker.painLevel')} value={viewingDetail.pain_level ? `${viewingDetail.pain_level}/10` : '—'} />
                <DetailCell label={t('contractionTracker.howCoping')} value={viewingDetail.coping_level || '—'} />
                <DetailCell label={t('contractionTracker.location') || 'Location'} value={viewingDetail.location || '—'} />
              </div>

              {viewingDetail.symptoms && viewingDetail.symptoms.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-[#4A2C2A]/60 mb-1.5">
                    {t('contractionTracker.symptoms')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {viewingDetail.symptoms.map(s => (
                      <span key={s} className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F28C82]/12 text-[#F28C82]">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {viewingDetail.notes && (
                <div>
                  <p className="text-[11px] font-semibold text-[#4A2C2A]/60 mb-1">
                    {t('contractionTracker.notes')}
                  </p>
                  <p className="text-[13px] text-[#4A2C2A] bg-[#F5E5DD]/40 rounded-xl px-3 py-2.5 leading-relaxed">
                    {viewingDetail.notes}
                  </p>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-[#F5E5DD] bottom-action-bar">
              <button
                type="button"
                onClick={() => { deleteContraction(viewingDetail.id); setViewingDetail(null); }}
                className="w-full py-2.5 rounded-full bg-red-500/8 border border-red-500/30 text-red-500 font-semibold text-sm active:scale-95"
              >
                <Trash2 size={13} className="inline mr-1" /> {t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Detail Wizard — matches iOS ContractionDetailsWizard sheet exactly ── */}
      {pendingContraction && (
        <div
          className="fixed inset-0 z-[60] modal-overlay flex items-end sm:items-center justify-center"
          onClick={() => { /* keep modal open until user explicitly saves/skips */ }}
        >
          {/* `height` (not maxHeight) ensures the flex middle has space to claim
              so the Skip/Save footer always pins to the visible bottom. */}
          <div
            className="bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overscroll-contain"
            onClick={e => e.stopPropagation()}
            onTouchMove={e => e.stopPropagation()}
            // eslint-disable-next-line react/forbid-dom-props -- viewport-driven sizing
            style={{ width: 'min(100vw, 480px)', height: 'min(88dvh, 760px)' }}
          >
            <div className="bg-white px-5 py-4 border-b border-[#F5E5DD] flex items-center justify-between flex-shrink-0">
              <h3 className="text-base font-bold text-[#4A2C2A]">
                {t('contractions.detailsTitle')}
              </h3>
              <button
                type="button"
                onClick={() => { setPendingContraction(null); setElapsed(0); }}
                aria-label={t('common.close')}
                className="p-1 active:opacity-60"
              >
                <X size={18} color="#4A2C2A" />
              </button>
            </div>

            <div
              className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-5 py-4 space-y-5"
              // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {/* ── Recorded summary card — iOS pattern (lines 1395-1415).
                  Big bold title + coral duration capsule + helper text "Add or skip". */}
              <div className="text-center bg-white rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.06)] p-5 space-y-2 border border-[#F5E5DD]">
                <p className="text-[18px] font-bold text-[#4A2C2A] font-rounded">
                  {t('contractionTracker.recordedCheck')}
                </p>
                <span className="inline-block px-4 py-1.5 rounded-full bg-[#F28C82] text-white text-[14px] font-bold">
                  {fmtDuration(pendingContraction.durationSeconds)}
                </span>
                <p className="text-[11px] text-[#4A2C2A]/55 leading-snug">
                  {t('contractionTracker.addOrSkip')}
                </p>
              </div>

              {/* Intensity (1-10) */}
              <SliderField
                label={t('contractionTracker.intensity')}
                value={wizardIntensity}
                onChange={setWizardIntensity}
                color="#F28C82"
              />

              {/* Pain level (1-10) */}
              <SliderField
                label={t('contractionTracker.painLevel')}
                value={wizardPain}
                onChange={setWizardPain}
                color="#EF4444"
              />

              {/* Coping level — 3 emoji buttons */}
              <div>
                <p className="text-xs font-semibold text-[#4A2C2A]/60 mb-2">{t('contractionTracker.howCoping')}</p>
                <div className="grid grid-cols-3 gap-2">
                  {COPING_LEVELS.map(({ value, emoji, labelKey }) => {
                    const isActive = wizardCoping === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setWizardCoping(value)}
                        className={`flex flex-col items-center gap-1 py-3 rounded-2xl border-2 transition-all ${
                          isActive ? 'bg-[#F28C82] border-[#F28C82]' : 'bg-white border-[#F5E5DD]'
                        }`}
                      >
                        <span className="text-2xl">{emoji}</span>
                        <span className={`text-[11px] font-semibold ${isActive ? 'text-white' : 'text-[#4A2C2A]/70'}`}>
                          {t(labelKey)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Symptoms checkboxes (6 fixed iOS list) */}
              <div>
                <p className="text-xs font-semibold text-[#4A2C2A]/60 mb-2">{t('contractionTracker.symptoms')}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {SYMPTOMS_LIST.map(s => {
                    const isOn = wizardSymptoms.has(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleSymptom(s)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl transition-colors ${
                          isOn ? 'bg-[#F28C82]/10' : 'bg-[#F5E5DD]/30'
                        }`}
                      >
                        <span className={`w-4 h-4 rounded border-[1.5px] flex items-center justify-center flex-shrink-0 ${
                          isOn ? 'bg-[#F28C82] border-[#F28C82]' : 'bg-white border-[#4A2C2A]/30'
                        }`}>
                          {isOn && <Check size={10} color="white" strokeWidth={3} />}
                        </span>
                        <span className="text-xs text-[#4A2C2A]">
                          {t(`contractionTracker.symptom_${s.replace(/\s+/g, '_').toLowerCase()}`)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* iOS does not include a Location field — removed for parity. */}

              {/* Notes */}
              <div>
                <label className="text-xs font-semibold text-[#4A2C2A]/60 block mb-2">
                  {t('contractionTracker.notes')}
                </label>
                <textarea
                  value={wizardNotes}
                  onChange={e => setWizardNotes(e.target.value)}
                  placeholder={t('contractionTracker.notesPlaceholder')}
                  aria-label={t('contractionTracker.notes')}
                  rows={2}
                  className="w-full bg-[#F5E5DD]/40 rounded-xl px-3 py-3 text-sm text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/30 resize-none"
                />
              </div>
            </div>

            {/* Pinned action buttons — sibling of scroll area, NOT sticky inside it.
                Sticky inside an overflow-y:auto container failed on iOS Safari and
                pushed the buttons off-screen when the keyboard appeared. */}
            <div className="bg-white border-t border-[#F5E5DD] px-5 py-3 flex gap-2 flex-shrink-0 bottom-action-bar">
              <button
                type="button"
                onClick={skipWithTimerOnly}
                disabled={isSaving}
                className="flex-1 py-3 rounded-full border border-[#4A2C2A]/20 text-[#4A2C2A] font-semibold text-sm active:opacity-70 disabled:opacity-50"
              >
                {t('contractionTracker.skipDetails')}
              </button>
              <button
                type="button"
                onClick={saveWithDetails}
                disabled={isSaving}
                className="flex-1 py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95 disabled:opacity-50"
              >
                {isSaving ? '…' : t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Stat cell used in the Statistics tab summary row ──
function StatCell({ icon, value, title }: { icon: string; value: string; title: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_6px_rgba(0,0,0,0.06)] p-2.5 flex flex-col items-center gap-1">
      <span className="text-[20px]">{icon}</span>
      <p className="text-[16px] font-black font-rounded text-[#4A2C2A] leading-none">{value}</p>
      <p className="text-[9px] font-bold text-[#4A2C2A]/60 text-center leading-tight">{title}</p>
    </div>
  );
}

// ── Detail cell used in the read-only History detail modal ──
function DetailCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#F5E5DD]/40 rounded-xl p-2.5">
      <p className="text-[10px] font-semibold text-[#4A2C2A]/55 uppercase tracking-wider">{label}</p>
      <p className="text-[13px] font-bold text-[#4A2C2A] mt-0.5 capitalize">{value}</p>
    </div>
  );
}

// ── Slider field used in detail wizard ──
interface SliderProps { label: string; value: number; onChange: (v: number) => void; color: string }
function SliderField({ label, value, onChange, color }: SliderProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-semibold text-[#4A2C2A]/60">{label}</span>
        <span className="text-sm font-bold" style={{ color }}>{value}/10</span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        aria-label={label}
        className="w-full accent-current"
        // eslint-disable-next-line react/forbid-dom-props -- dynamic slider color from prop
        style={{ accentColor: color }}
      />
      <div className="flex justify-between text-[10px] text-[#4A2C2A]/35 mt-0.5">
        <span>1</span><span>5</span><span>10</span>
      </div>
    </div>
  );
}
