'use client';

// EditLogSheet — simple edit sheet for an existing helibeba_log entry.
// Mirrors iOS EditLogSheet: read-only activity header + editable duration + editable notes.

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { FullHeliBebaLogEntry, GroupedActivityCategory } from './types';

interface Props {
  entry: FullHeliBebaLogEntry | null;
  categories: GroupedActivityCategory[];
  onClose: () => void;
  onSave: (updated: FullHeliBebaLogEntry) => Promise<void> | void;
  t: (k: string, vars?: Record<string, string>) => string;
}

export default function EditLogSheet({ entry, categories, onClose, onSave, t }: Props) {
  const [notes, setNotes] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (entry) {
      setNotes(entry.notes || '');
      setDurationMinutes(entry.duration_minutes || 0);
    }
  }, [entry]);

  useEffect(() => {
    if (!entry) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [entry]);

  if (!entry) return null;

  // Resolve activity icon by typeOriginal or activity name (matches iOS resolveIcon)
  const icon = (() => {
    for (const grp of categories) {
      const match = grp.activities.find(a =>
        a.id_original === entry.type_original
        || (a.activity_name || '').toLowerCase() === entry.category.toLowerCase()
      );
      if (match) return match.icon || '📝';
    }
    return '📝';
  })();

  async function doSave() {
    if (!entry) return;
    setSaving(true);
    const current: FullHeliBebaLogEntry = entry;
    const newTitle = notes.length === 0 ? current.category : `${current.category} — ${notes.slice(0, 40)}`;
    const updated: FullHeliBebaLogEntry = {
      ...current,
      title: newTitle,
      notes,
      duration_minutes: durationMinutes,
    };
    try {
      await onSave(updated);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] modal-overlay flex items-end sm:items-center justify-center"
      onClick={() => { if (!saving) onClose(); }}
    >
      <div
        className="bg-[#F9F5F0] rounded-t-3xl sm:rounded-3xl flex flex-col overscroll-contain"
        // eslint-disable-next-line react/forbid-dom-props -- viewport sizing
        style={{ width: 'min(100vw, 480px)', height: 'min(85dvh, 720px)' }}
        onClick={e => e.stopPropagation()}
        onTouchMove={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-white px-4 py-3 border-b border-[#F5E5DD] flex items-center gap-2 flex-shrink-0">
          <button
            type="button" onClick={onClose}
            className="text-[13px] font-semibold text-[#F28C82] active:opacity-70"
          >
            {t('common.cancel')}
          </button>
          <p className="flex-1 text-center text-[14px] font-bold text-[#4A2C2A]">{t('heliLog.editActivity')}</p>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="active:opacity-60">
            <X size={18} color="#4A2C2A" />
          </button>
        </div>

        {/* Body */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-4 py-4 space-y-3"
          // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* Activity header (read-only) */}
          <div className="bg-[#F5E5DD]/30 rounded-3xl p-3 flex items-center gap-3">
            <span className="text-[28px]">{icon}</span>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-semibold text-[#4A2C2A] truncate">
                {entry.title || entry.category}
              </p>
              <p className="text-[11px] text-[#4A2C2A]/50">{entry.category}</p>
            </div>
          </div>

          {/* Duration slider */}
          <div className="bg-white rounded-3xl shadow-[0_2px_6px_rgba(0,0,0,0.06)] p-3 space-y-2">
            <p className="text-[12px] font-semibold text-[#4A2C2A] flex items-center gap-1.5">
              ⏱ <span>{t('heliLog.durationMinutesLabel')}</span>
            </p>
            <p className="text-[12px] text-[#4A2C2A]">
              {t('heliLog.nMinutes', { n: String(durationMinutes) })}
            </p>
            <input
              type="range" min={0} max={480} step={5}
              value={durationMinutes}
              onChange={e => setDurationMinutes(Number(e.target.value))}
              aria-label={t('heliLog.durationMinutesLabel')}
              className="w-full accent-[#F28C82]"
            />
          </div>

          {/* Notes */}
          <div className="bg-white rounded-3xl shadow-[0_2px_6px_rgba(0,0,0,0.06)] p-3 space-y-2">
            <p className="text-[12px] font-semibold text-[#4A2C2A] flex items-center gap-1.5">
              📝 <span>{t('heliLog.notes')}</span>
            </p>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={5}
              aria-label={t('heliLog.notes')}
              className="w-full bg-[#F5E5DD]/40 border border-[#F28C82]/25 rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none resize-none"
            />
          </div>

          {/* Save */}
          <button
            type="button"
            onClick={doSave}
            disabled={saving}
            className="w-full py-3.5 rounded-full bg-[#F28C82] text-white text-[14px] font-bold active:scale-95 disabled:opacity-60 shadow-[0_3px_8px_rgba(242,140,130,0.35)]"
          >
            {saving ? t('heliLog.saving') : t('profile.saveChanges')}
          </button>
        </div>
      </div>
    </div>
  );
}
