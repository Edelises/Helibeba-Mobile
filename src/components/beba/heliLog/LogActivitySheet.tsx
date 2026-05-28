'use client';

// LogActivitySheet — 3-step wizard for adding a new HeliBeba Log entry.
// Mirrors iOS LogActivitySheet exactly:
//   Step 1 — pick category GROUP (icon + name + activity count)
//   Step 2 — pick a specific ACTIVITY inside the chosen group
//   Step 3 — Time entry mode toggle (Duration | Start/End) + Date/time + duration + Growth measurements (if applicable) + Notes
//
// On save: writes a helibeba_log row with category=GROUP name, type=ACTIVITY name,
// type_original=stable id_original, and a structured "Length/Height: X cm | Weight: Y kg" notes string for growth.

import { useEffect, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { ActivityCategoryRow, GroupedActivityCategory, HeliLogNewEntry } from './types';

interface Props {
  open: boolean;
  onClose: () => void;
  categories: GroupedActivityCategory[];
  onSave: (entry: HeliLogNewEntry) => Promise<void> | void;
  userId: string;
  t: (k: string, vars?: Record<string, string>) => string;
}

type Mode = 'duration' | 'startEnd';

export default function LogActivitySheet({
  open, onClose, categories, onSave, userId, t,
}: Props) {

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedGroup, setSelectedGroup] = useState<GroupedActivityCategory | null>(null);
  const [selectedActivity, setSelectedActivity] = useState<ActivityCategoryRow | null>(null);
  const [activityDate, setActivityDate] = useState<string>(toLocalISO(new Date()));
  const [durationMinutes, setDurationMinutes] = useState<number>(0);
  const [mode, setMode] = useState<Mode>('duration');
  const [startTime, setStartTime] = useState<string>(toLocalISO(new Date()));
  const [endTime, setEndTime] = useState<string>(toLocalISO(new Date(Date.now() + 30 * 60_000)));
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Reset state when reopening
  useEffect(() => {
    if (open) {
      setStep(1); setSelectedGroup(null); setSelectedActivity(null);
      setActivityDate(toLocalISO(new Date())); setDurationMinutes(0);
      setMode('duration'); setStartTime(toLocalISO(new Date()));
      setEndTime(toLocalISO(new Date(Date.now() + 30 * 60_000)));
      setHeightCm(''); setWeightKg(''); setNotes('');
    }
  }, [open]);

  // Lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  if (!open) return null;

  const isGrowthActivity = (() => {
    const a = (selectedActivity?.activity_name || '').toLowerCase();
    const g = (selectedGroup?.name || '').toLowerCase();
    return a.includes('growth') || a.includes('weight') || a.includes('height') || g.includes('growth');
  })();

  function buildGrowthNotes(): string {
    const parts: string[] = [];
    const h = parseFloat(heightCm.trim());
    const w = parseFloat(weightKg.trim());
    if (Number.isFinite(h) && h > 0) parts.push(`Length/Height: ${h} cm`);
    if (Number.isFinite(w) && w > 0) parts.push(`Weight: ${w} kg`);
    let result = parts.join(' | ');
    const extra = notes.trim();
    if (extra) result += result ? `\n${extra}` : extra;
    return result;
  }

  async function doSave() {
    if (!selectedActivity || !selectedGroup) return;
    setSaving(true);
    const fmt = (s: string) => new Date(s).toISOString();
    const finalTimestamp = mode === 'startEnd' ? fmt(startTime) : fmt(activityDate);
    const finalDuration = mode === 'startEnd'
      ? Math.max(0, Math.round((new Date(endTime).getTime() - new Date(startTime).getTime()) / 60_000))
      : durationMinutes;
    const finalNotes = isGrowthActivity ? buildGrowthNotes() : notes;
    const actName = selectedActivity.activity_name || `Activity ${selectedActivity.id}`;
    const title = finalNotes.length === 0 ? actName : `${actName} — ${finalNotes.slice(0, 40)}`;
    const entry: HeliLogNewEntry = {
      user_id: userId,
      category: selectedGroup.name,
      type: actName,
      title,
      notes: finalNotes,
      timestamp: finalTimestamp,
      duration_minutes: finalDuration,
      type_original: selectedActivity.id_original || null,
    };
    try {
      await onSave(entry);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const stepTitle = step === 1
    ? t('heliLog.selectCategory')
    : step === 2 ? t('heliLog.selectActivity') : t('heliLog.activityDetails');

  return (
    <div
      className="fixed inset-0 z-[60] modal-overlay flex items-end sm:items-center justify-center"
      onClick={() => { if (!saving) onClose(); }}
    >
      <div
        className="bg-[#F9F5F0] rounded-t-3xl sm:rounded-3xl flex flex-col overscroll-contain"
        // eslint-disable-next-line react/forbid-dom-props -- dynamic viewport sizing
        style={{ width: 'min(100vw, 520px)', height: 'min(88dvh, 820px)' }}
        onClick={e => e.stopPropagation()}
        onTouchMove={e => e.stopPropagation()}
      >
        {/* Header — title + back/cancel + (step 3) save */}
        <div className="bg-white px-4 py-3 border-b border-[#F5E5DD] flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => { if (step === 1) onClose(); else setStep((step - 1) as 1 | 2); }}
            className="text-[13px] font-semibold text-[#F28C82] active:opacity-70"
          >
            {step === 1 ? t('common.cancel') : t('common.back')}
          </button>
          <p className="flex-1 text-center text-[14px] font-bold text-[#4A2C2A] truncate">{stepTitle}</p>
          {step === 3 ? (
            <button
              type="button"
              onClick={doSave}
              disabled={saving}
              className="text-[13px] font-bold text-[#F28C82] active:opacity-70 disabled:opacity-50"
            >
              {saving ? '…' : t('common.save')}
            </button>
          ) : (
            <button type="button" onClick={onClose} aria-label={t('common.close')} className="active:opacity-60">
              <X size={18} color="#4A2C2A" />
            </button>
          )}
        </div>

        {/* Step indicator — 3 horizontal pills */}
        <div className="flex gap-2 px-6 pt-3 flex-shrink-0">
          {[1, 2, 3].map(i => (
            <span
              key={i}
              className={`flex-1 h-1 rounded-full ${i <= step ? 'bg-[#F28C82]' : 'bg-[#F5E5DD]'}`}
            />
          ))}
        </div>

        {/* Scrollable content area */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-4 py-4 space-y-3"
          // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
          style={{ WebkitOverflowScrolling: 'touch' }}
        >

          {/* ── Step 1 — Select GROUP ───────────────────────────────────── */}
          {step === 1 && (
            <>
              {categories.length === 0 ? (
                <div className="flex flex-col items-center py-12 gap-2">
                  <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
                  <p className="text-[12px] text-[#4A2C2A]/55">{t('heliLog.loadingCategories')}</p>
                </div>
              ) : (
                <>
                  <p className="text-[13px] text-[#4A2C2A]/70 text-center pt-1">
                    {t('heliLog.whatTypeActivity')}
                  </p>
                  {categories.map(grp => (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => { setSelectedGroup(grp); setStep(2); }}
                      className="w-full bg-white rounded-3xl shadow-[0_2px_6px_rgba(0,0,0,0.06)] p-3.5 flex items-center gap-3 active:scale-[0.98] transition-transform"
                    >
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0"
                        // eslint-disable-next-line react/forbid-dom-props -- group tint
                        style={{ backgroundColor: `${grp.color}1F` }}
                      >
                        <span className="text-[24px]">{grp.icon}</span>
                      </div>
                      <div className="flex-1 min-w-0 text-left">
                        <p className="text-[14px] font-semibold text-[#4A2C2A]">{grp.name}</p>
                        <p className="text-[11px] text-[#4A2C2A]/50">
                          {grp.activities.length} {t('heliLog.activitiesWord')}
                        </p>
                      </div>
                      <ChevronRight size={14} color="rgba(74,44,42,0.3)" />
                    </button>
                  ))}
                </>
              )}
            </>
          )}

          {/* ── Step 2 — Select ACTIVITY inside group ──────────────────── */}
          {step === 2 && selectedGroup && (
            <>
              <p className="text-[12px] text-[#4A2C2A]/65 text-center pt-1">
                {t('heliLog.chooseActivityFrom', { name: selectedGroup.name })}
              </p>
              {selectedGroup.activities.map(activity => (
                <button
                  key={activity.id}
                  type="button"
                  onClick={() => { setSelectedActivity(activity); setStep(3); }}
                  className="w-full bg-white rounded-3xl shadow-[0_2px_6px_rgba(0,0,0,0.06)] p-3 flex items-center gap-3 active:scale-[0.98] transition-transform"
                >
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0"
                    // eslint-disable-next-line react/forbid-dom-props -- activity tint
                    style={{ backgroundColor: `${activity.color || '#E07A5F'}1F` }}
                  >
                    <span className="text-[20px]">{activity.icon || '📝'}</span>
                  </div>
                  <p className="flex-1 min-w-0 text-left text-[14px] font-semibold text-[#4A2C2A]">
                    {activity.activity_name || `Activity ${activity.id}`}
                  </p>
                  <ChevronRight size={14} color="rgba(74,44,42,0.3)" />
                </button>
              ))}
            </>
          )}

          {/* ── Step 3 — Time, growth measurements, notes ──────────────── */}
          {step === 3 && selectedActivity && selectedGroup && (
            <>
              {/* Activity summary pill */}
              <div className="bg-[#F5E5DD]/30 rounded-3xl p-3 flex items-center gap-2">
                <span className="text-[20px]">{selectedActivity.icon || '📝'}</span>
                <p className="flex-1 min-w-0 text-[14px] font-semibold text-[#4A2C2A] truncate">
                  {selectedActivity.activity_name}
                </p>
                <span
                  className="text-[10px] font-semibold px-2 py-1 rounded-full"
                  // eslint-disable-next-line react/forbid-dom-props -- group tint
                  style={{ backgroundColor: `${selectedGroup.color}1A`, color: selectedGroup.color }}
                >
                  {selectedGroup.name}
                </span>
              </div>

              {/* Time entry mode toggle */}
              <Card>
                <Label icon="🕒">{t('heliLog.timeEntryMode')}</Label>
                <div className="bg-[#F5E5DD]/50 rounded-2xl p-1 flex">
                  {(['duration', 'startEnd'] as Mode[]).map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`flex-1 py-2.5 rounded-xl text-[12px] font-semibold transition-all ${
                        mode === m ? 'bg-[#F28C82] text-white' : 'text-[#4A2C2A]'
                      }`}
                    >
                      {m === 'duration' ? t('heliLog.durationMode') : t('heliLog.startEndMode')}
                    </button>
                  ))}
                </div>
              </Card>

              {/* Duration mode — date+time picker + quick presets + slider */}
              {mode === 'duration' ? (
                <>
                  <Card>
                    <Label icon="📅">{t('heliLog.dateTime')}</Label>
                    <input
                      type="datetime-local"
                      value={activityDate}
                      onChange={e => setActivityDate(e.target.value)}
                      aria-label={t('heliLog.dateTime')}
                      className="w-full bg-[#F5E5DD]/40 border border-[#F28C82]/25 rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none"
                    />
                  </Card>

                  <Card>
                    <Label icon="⏱">{t('heliLog.durationMinutesLabel')}</Label>
                    <div className="flex flex-wrap gap-2">
                      {[0, 5, 10, 15, 30, 60].map(v => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setDurationMinutes(v)}
                          className={`px-3 py-1.5 rounded-full text-[12px] font-bold transition-all ${
                            durationMinutes === v
                              ? 'bg-[#F28C82] text-white'
                              : 'bg-[#F5E5DD]/50 text-[#4A2C2A]'
                          }`}
                        >
                          {v === 0 ? '—' : `${v}m`}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#4A2C2A] mt-2">
                      {t('heliLog.customMin', { n: String(durationMinutes) })}
                    </p>
                    <input
                      type="range"
                      min={0} max={480} step={5}
                      value={durationMinutes}
                      onChange={e => setDurationMinutes(Number(e.target.value))}
                      aria-label={t('heliLog.durationMinutesLabel')}
                      className="w-full accent-[#F28C82]"
                    />
                  </Card>
                </>
              ) : (
                <>
                  <Card>
                    <Label icon="▶️">{t('growthChart.startTime')}</Label>
                    <input
                      type="datetime-local"
                      value={startTime}
                      onChange={e => {
                        setStartTime(e.target.value);
                        if (new Date(endTime).getTime() <= new Date(e.target.value).getTime()) {
                          setEndTime(toLocalISO(new Date(new Date(e.target.value).getTime() + 5 * 60_000)));
                        }
                      }}
                      aria-label={t('growthChart.startTime')}
                      className="w-full bg-[#F5E5DD]/40 border border-[#F28C82]/25 rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none"
                    />
                  </Card>
                  <Card>
                    <Label icon="⏹">{t('growthChart.endTime')}</Label>
                    <input
                      type="datetime-local"
                      value={endTime}
                      min={startTime}
                      onChange={e => setEndTime(e.target.value)}
                      aria-label={t('growthChart.endTime')}
                      className="w-full bg-[#F5E5DD]/40 border border-[#F28C82]/25 rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none"
                    />
                    <p className="text-[12px] font-semibold text-[#F28C82] mt-1 flex items-center gap-1">
                      ⏱ {t('heliLog.durationMin', {
                        n: String(Math.max(0, Math.round(
                          (new Date(endTime).getTime() - new Date(startTime).getTime()) / 60_000
                        ))),
                      })}
                    </p>
                  </Card>
                </>
              )}

              {/* Growth measurements — only when activity is growth-related */}
              {isGrowthActivity && (
                <Card>
                  <Label icon="📏">{t('heliLog.measurements')}</Label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[11px] font-semibold text-[#4A2C2A]/60 mb-1">{t('heliLog.heightCmLabel')}</p>
                      <input
                        type="number" step="0.1"
                        value={heightCm} onChange={e => setHeightCm(e.target.value)}
                        placeholder={t('heliLog.heightPlaceholder')}
                        aria-label={t('heliLog.heightCmLabel')}
                        className="w-full bg-[#F5E5DD]/40 border border-[#F28C82]/25 rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none"
                      />
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-[#4A2C2A]/60 mb-1">{t('heliLog.weightKgLabel')}</p>
                      <input
                        type="number" step="0.01"
                        value={weightKg} onChange={e => setWeightKg(e.target.value)}
                        placeholder={t('heliLog.weightPlaceholder')}
                        aria-label={t('heliLog.weightKgLabel')}
                        className="w-full bg-[#F5E5DD]/40 border border-[#F28C82]/25 rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none"
                      />
                    </div>
                  </div>
                  {(heightCm || weightKg) && (
                    <p className="text-[10px] text-[#F28C82]/70 mt-1">
                      {t('heliLog.willStore', { preview: buildGrowthNotes() })}
                    </p>
                  )}
                </Card>
              )}

              {/* Notes */}
              <Card>
                <Label icon="📝">{isGrowthActivity ? t('heliLog.additionalNotesOptional') : t('heliLog.notesOptional')}</Label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={4}
                  placeholder={t('heliLog.notesPlaceholder')}
                  aria-label={t('heliLog.notes')}
                  className="w-full bg-[#F5E5DD]/40 border border-[#F28C82]/25 rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none resize-none"
                />
              </Card>

              {/* Save action */}
              <button
                type="button"
                onClick={doSave}
                disabled={saving}
                className="w-full py-3.5 rounded-full text-white text-[14px] font-bold active:scale-95 disabled:opacity-60 shadow-[0_3px_8px_rgba(242,140,130,0.35)]"
                style={{ background: 'linear-gradient(90deg, #F28C82, rgba(242,140,130,0.85))' }}
              >
                {saving ? t('heliLog.saving') : t('heliLog.saveActivity')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Small layout helpers ──────────────────────────────────────────────────
function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-3xl shadow-[0_2px_6px_rgba(0,0,0,0.06)] p-3 space-y-2">
      {children}
    </div>
  );
}
function Label({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <p className="text-[12px] font-semibold text-[#4A2C2A] flex items-center gap-1.5">
      <span>{icon}</span>
      <span>{children}</span>
    </p>
  );
}

// Format Date → "yyyy-MM-ddTHH:mm" (local time) for <input type="datetime-local">
function toLocalISO(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const mn = pad(d.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${mn}`;
}
