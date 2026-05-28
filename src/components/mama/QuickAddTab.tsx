'use client';

// QuickAddTab — mirrors iOS QuickAddTabView in MamaListView.swift exactly.
// • Replaces the inline input with a proper wizard sheet (title + category chips + notes).
// • Categories loaded from `quick_add_categories` (language-localised) with iOS-matching
//   palette colour cycle so each chip is visually distinct.
// • Tap an existing item → opens the wizard in EDIT mode (pre-filled, rename via update).
// • Trash icon → delete with confirmation tap (no destructive without prompt).
// • Falls back to localStorage for non-registered users so they don't lose data.

import { useState, useEffect, useCallback } from 'react';
import {
  Plus, CheckSquare, Square, Trash2, ClipboardList, X, FileText,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

interface QuickItem {
  id: string;
  title: string;
  is_completed: boolean;
  category?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

// iOS-matching wizard chip palette (cycles by index for visual variety)
const WIZARD_PALETTE = [
  '#5B8DEF', '#7B35C9', '#26C6DA', '#43A047', '#F5A623', '#EC407A',
  '#E53935', '#00796B', '#AB47BC', '#8D6E63', '#4CAF7D', '#E07B9A',
];

// Fallback category list — used when DB returns empty (offline / non-reg users)
const FALLBACK_CATEGORIES = [
  { name: 'Shopping',     icon: '🛒' },
  { name: 'Appointments', icon: '📅' },
  { name: 'Reminders',    icon: '⏰' },
  { name: 'Tasks',        icon: '✅' },
  { name: 'Ideas',        icon: '💡' },
  { name: 'Questions',    icon: '❓' },
];

// Language code → DB language column used by quick_add_categories
const QA_LANG_MAP: Record<string, string> = {
  en: 'en', es: 'es', fr: 'fr', de: 'de', pt: 'pt', zh: 'zh', ja: 'ja',
  ko: 'ko', ar: 'ar', hi: 'hi', ur: 'ur', ru: 'ru', ro: 'ro', sw: 'sw',
};

const LOCAL_KEY = 'helibeba_quick_add_items_local';

export default function QuickAddTab() {
  const { user } = useUser();
  const { t, language } = useLanguage();

  const [items, setItems] = useState<QuickItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Categories fetched from `quick_add_categories` (localised) with palette colours assigned
  const [categories, setCategories] = useState<{ name: string; icon: string }[]>(FALLBACK_CATEGORIES);

  // Wizard sheet state — used for both ADD and EDIT
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<QuickItem | null>(null);
  const [wizardTitle, setWizardTitle] = useState('');
  const [wizardCategory, setWizardCategory] = useState('');
  const [wizardNotes, setWizardNotes] = useState('');
  const [wizardSaving, setWizardSaving] = useState(false);
  const [wizardError, setWizardError] = useState('');

  // Delete confirmation — second tap on trash icon required
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // ── Load items from Supabase (or localStorage for non-registered) ──
  const load = useCallback(async () => {
    if (user?.isRegistered && user.id) {
      const { data } = await supabase.from('quick_add_items')
        .select('id, title, is_completed, category, notes, created_at, updated_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      setItems((data as QuickItem[]) || []);
    } else {
      try {
        const raw = localStorage.getItem(LOCAL_KEY);
        setItems(raw ? JSON.parse(raw) : []);
      } catch {
        setItems([]);
      }
    }
    setLoading(false);
  }, [user?.id, user?.isRegistered]);

  useEffect(() => { load(); }, [load]);

  // ── Load localised categories from quick_add_categories with English fallback ──
  const loadCategories = useCallback(async () => {
    const langCode = QA_LANG_MAP[language] || 'en';
    let { data } = await supabase.from('quick_add_categories')
      .select('name, icon')
      .eq('language', langCode)
      .neq('display_order', 99)
      .order('display_order');
    if (!data || data.length === 0) {
      const fb = await supabase.from('quick_add_categories')
        .select('name, icon')
        .eq('language', 'en')
        .neq('display_order', 99)
        .order('display_order');
      data = fb.data;
    }
    if (data && data.length > 0) {
      setCategories(data as { name: string; icon: string }[]);
    }
  }, [language]);

  useEffect(() => { loadCategories(); }, [loadCategories]);

  // Lock background page scroll while the wizard modal is open.
  // iOS Safari ignores `overflow: hidden` on body and still scrolls; the only
  // reliable lock is `position: fixed` + restoring the previous scrollY on close.
  // See: https://benfrain.com/preventing-body-scroll-for-modals-in-ios/
  useEffect(() => {
    if (!wizardOpen) return;
    const scrollY = window.scrollY;
    const prev = {
      position:           document.body.style.position,
      top:                document.body.style.top,
      width:              document.body.style.width,
      overflow:           document.body.style.overflow,
      overscrollBehavior: document.body.style.overscrollBehavior,
    };
    document.body.style.position           = 'fixed';
    document.body.style.top                = `-${scrollY}px`;
    document.body.style.width              = '100%';
    document.body.style.overflow           = 'hidden';
    document.body.style.overscrollBehavior = 'contain';
    return () => {
      document.body.style.position           = prev.position;
      document.body.style.top                = prev.top;
      document.body.style.width              = prev.width;
      document.body.style.overflow           = prev.overflow;
      document.body.style.overscrollBehavior = prev.overscrollBehavior;
      window.scrollTo(0, scrollY);
    };
  }, [wizardOpen]);

  // localStorage helper
  const saveLocal = (updated: QuickItem[]) => {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(updated));
    setItems(updated);
  };

  // ── Wizard open helpers ──
  const openAddWizard = () => {
    setEditingItem(null);
    setWizardTitle('');
    setWizardCategory('');
    setWizardNotes('');
    setWizardError('');
    setWizardOpen(true);
  };

  const openEditWizard = (item: QuickItem) => {
    setEditingItem(item);
    setWizardTitle(item.title);
    setWizardCategory(item.category || '');
    setWizardNotes(item.notes || '');
    setWizardError('');
    setWizardOpen(true);
  };

  // ── Save (create or update) from wizard ──
  const saveWizard = async () => {
    const title = wizardTitle.trim();
    if (!title) {
      setWizardError(t('quickAdd.titleRequired'));
      return;
    }
    setWizardSaving(true);
    setWizardError('');

    try {
      if (editingItem) {
        // UPDATE existing item
        const nowISO = new Date().toISOString();
        if (user?.isRegistered && user.id) {
          await supabase.from('quick_add_items').update({
            title,
            category: wizardCategory || null,
            notes: wizardNotes || null,
            updated_at: nowISO,
          }).eq('id', editingItem.id).eq('user_id', user.id);
        }
        setItems(prev => prev.map(i => i.id === editingItem.id
          ? { ...i, title, category: wizardCategory || null, notes: wizardNotes || null, updated_at: nowISO }
          : i
        ));
        if (!user?.isRegistered) {
          saveLocal(items.map(i => i.id === editingItem.id
            ? { ...i, title, category: wizardCategory || null, notes: wizardNotes || null, updated_at: nowISO }
            : i
          ));
        }
      } else {
        // CREATE new item
        if (user?.isRegistered && user.id) {
          const { data } = await supabase.from('quick_add_items').insert({
            user_id: user.id,
            title,
            category: wizardCategory || null,
            notes: wizardNotes || null,
            is_completed: false,
            platform: 'mobile',
          }).select('*').single();
          if (data) setItems(prev => [data as QuickItem, ...prev]);
        } else {
          const newItem: QuickItem = {
            id: `local-${Date.now()}`,
            title,
            category: wizardCategory || null,
            notes: wizardNotes || null,
            is_completed: false,
            created_at: new Date().toISOString(),
          };
          saveLocal([newItem, ...items]);
        }
      }
      setWizardOpen(false);
    } catch (err) {
      setWizardError(err instanceof Error ? err.message : t('quickAdd.saveFailed'));
    } finally {
      setWizardSaving(false);
    }
  };

  // ── Toggle completion ──
  const toggleItem = async (item: QuickItem) => {
    const newVal = !item.is_completed;
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, is_completed: newVal } : i));
    if (user?.isRegistered && user.id) {
      await supabase.from('quick_add_items')
        .update({ is_completed: newVal })
        .eq('id', item.id).eq('user_id', user.id);
    } else {
      saveLocal(items.map(i => i.id === item.id ? { ...i, is_completed: newVal } : i));
    }
  };

  // ── Delete (confirm-on-second-tap pattern) ──
  const deleteItem = async (item: QuickItem) => {
    setConfirmDeleteId(null);
    setItems(prev => prev.filter(i => i.id !== item.id));
    if (user?.isRegistered && user.id) {
      await supabase.from('quick_add_items').delete().eq('id', item.id).eq('user_id', user.id);
    } else {
      saveLocal(items.filter(i => i.id !== item.id));
    }
  };

  // ── Resolve a category icon + colour from the loaded categories list ──
  const categoryInfo = (name?: string | null): { icon: string; color: string } | null => {
    if (!name) return null;
    const idx = categories.findIndex(c => c.name === name);
    if (idx === -1) return { icon: '📝', color: WIZARD_PALETTE[0] };
    return {
      icon: categories[idx].icon || '📝',
      color: WIZARD_PALETTE[idx % WIZARD_PALETTE.length],
    };
  };

  const pending = items.filter(i => !i.is_completed);
  const completed = items.filter(i => i.is_completed);

  return (
    <div className="space-y-3">
      {/* + Add button (replaces inline input) */}
      <button
        type="button"
        onClick={openAddWizard}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-full bg-[#A5C9A4] text-white font-semibold text-sm shadow-md active:scale-95"
      >
        <Plus size={18} />
        {t('quickAdd.addTask')}
      </button>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-[#A5C9A4]/30 border-t-[#A5C9A4] rounded-full animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center py-16 gap-3">
          <ClipboardList size={40} color="#4A2C2A" opacity={0.2} />
          <p className="text-sm text-[#4A2C2A]/40">{t('quickAdd.noTasks')}</p>
          <p className="text-xs text-[#4A2C2A]/30">{t('quickAdd.addFirstTask')}</p>
        </div>
      ) : (
        <>
          {/* ── Progress header: percentage + circular gauge ring (iOS lines 3511-3527) ── */}
          <ProgressHeader done={items.filter(i => i.is_completed).length} total={items.length} t={t} />

          {pending.length > 0 && (
            <Section title={t('quickAdd.pending')}>
              {pending.map((item, i) => (
                <Row
                  key={item.id}
                  item={item}
                  isLast={i === pending.length - 1}
                  catInfo={categoryInfo(item.category)}
                  confirmDeleteId={confirmDeleteId}
                  onToggle={() => toggleItem(item)}
                  onTap={() => openEditWizard(item)}
                  onRequestDelete={() => setConfirmDeleteId(item.id)}
                  onConfirmDelete={() => deleteItem(item)}
                  onCancelDelete={() => setConfirmDeleteId(null)}
                  t={t}
                />
              ))}
            </Section>
          )}

          {completed.length > 0 && (
            <Section title={t('quickAdd.completed')}>
              {completed.map((item, i) => (
                <Row
                  key={item.id}
                  item={item}
                  isLast={i === completed.length - 1}
                  catInfo={categoryInfo(item.category)}
                  confirmDeleteId={confirmDeleteId}
                  onToggle={() => toggleItem(item)}
                  onTap={() => openEditWizard(item)}
                  onRequestDelete={() => setConfirmDeleteId(item.id)}
                  onConfirmDelete={() => deleteItem(item)}
                  onCancelDelete={() => setConfirmDeleteId(null)}
                  t={t}
                />
              ))}
            </Section>
          )}
        </>
      )}

      {/* ── Wizard sheet (Add / Edit) ─────────────────────────────────────── */}
      {/* z-[60] so we sit ABOVE the fixed bottom tab bar (z-50). Without this,
          the footer with Save/Cancel was hidden behind the tab bar on mobile. */}
      {wizardOpen && (
        <div
          className="fixed inset-0 z-[60] modal-overlay flex items-end sm:items-center justify-center"
          onClick={() => !wizardSaving && setWizardOpen(false)}
        >
          {/* 3-row flex column: header + scrollable middle + pinned footer.
              `100dvh` instead of `100vh` — dynamic viewport height matches what
              the user actually sees (iOS Safari `vh` includes the collapsing
              URL bar, which pushed our footer off-screen). */}
          <div
            className="bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overscroll-contain"
            // eslint-disable-next-line react/forbid-dom-props -- viewport-driven sizing
            // `height` (not maxHeight) ensures the flex middle has space to claim
            // so the footer Save/Cancel always pins to the visible bottom. With
            // only maxHeight, the modal sized to content and the footer drifted
            // off-screen on iOS Safari with the URL bar visible.
            style={{ width: 'min(100vw, 480px)', height: 'min(85dvh, 760px)' }}
            onClick={e => e.stopPropagation()}
            onTouchMove={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-white px-5 py-4 border-b border-[#F5E5DD] flex items-center justify-between flex-shrink-0">
              <h3 className="text-base font-bold text-[#4A2C2A]">
                {editingItem ? t('quickAdd.editItem') : t('quickAdd.addNewItem')}
              </h3>
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                aria-label={t('common.close')}
                className="p-1 active:opacity-60"
              >
                <X size={18} color="#4A2C2A" />
              </button>
            </div>

            {/* Scrollable middle — content lives here; footer stays pinned below.
                `touch-pan-y` + `overscroll-contain` ensure iOS Safari treats this
                as the touch-scroll target instead of bubbling to the page. */}
            <div
              className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-5 py-5 space-y-4"
              // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {wizardError && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-600">
                  {wizardError}
                </div>
              )}

              {/* Title field (required) */}
              <div>
                <label className="text-xs font-semibold text-[#4A2C2A]/60 block mb-1.5">
                  {t('quickAdd.itemName')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={wizardTitle}
                  onChange={e => setWizardTitle(e.target.value)}
                  placeholder={t('quickAdd.itemNamePlaceholder')}
                  aria-label={t('quickAdd.itemName')}
                  className="w-full bg-[#F5E5DD]/40 rounded-xl px-3 py-3 text-sm text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/30"
                  autoFocus
                />
              </div>

              {/* Category chips */}
              <div>
                <label className="text-xs font-semibold text-[#4A2C2A]/60 block mb-1.5">
                  {t('quickAdd.category')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {/* "None" option */}
                  <button
                    type="button"
                    onClick={() => setWizardCategory('')}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      !wizardCategory ? 'bg-[#4A2C2A] text-white' : 'bg-[#F5E5DD] text-[#4A2C2A]/60'
                    }`}
                  >
                    {t('quickAdd.noCategory')}
                  </button>
                  {categories.map((cat, idx) => {
                    const isActive = wizardCategory === cat.name;
                    const color = WIZARD_PALETTE[idx % WIZARD_PALETTE.length];
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => setWizardCategory(isActive ? '' : cat.name)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all`}
                        // eslint-disable-next-line react/forbid-dom-props -- dynamic colour from palette
                        style={{
                          backgroundColor: isActive ? color : `${color}1F`,
                          color: isActive ? 'white' : color,
                        }}
                      >
                        <span className="text-sm">{cat.icon || '📝'}</span>
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="text-xs font-semibold text-[#4A2C2A]/60 block mb-1.5">
                  {t('quickAdd.notes')}
                </label>
                <textarea
                  value={wizardNotes}
                  onChange={e => setWizardNotes(e.target.value)}
                  placeholder={t('quickAdd.notesPlaceholder')}
                  aria-label={t('quickAdd.notes')}
                  rows={3}
                  className="w-full bg-[#F5E5DD]/40 rounded-xl px-3 py-3 text-sm text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/30 resize-none"
                />
              </div>
            </div>

            {/* Footer action buttons — pinned (sibling of scroll area, not inside it). */}
            <div className="bg-white border-t border-[#F5E5DD] px-5 py-3 flex gap-2 flex-shrink-0 bottom-action-bar">
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                disabled={wizardSaving}
                className="flex-1 py-3 rounded-full border border-[#4A2C2A]/20 text-[#4A2C2A] font-semibold text-sm active:opacity-70 disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={saveWizard}
                disabled={!wizardTitle.trim() || wizardSaving}
                className="flex-1 py-3 rounded-full bg-[#A5C9A4] text-white font-semibold text-sm active:scale-95 disabled:opacity-50"
              >
                {wizardSaving ? '…' : (editingItem ? t('common.save') : t('quickAdd.addItem'))}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Section wrapper for pending/completed lists ──
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <p className="px-4 pt-3 pb-1 text-xs font-semibold text-[#4A2C2A]/40 uppercase tracking-wider">
        {title}
      </p>
      <div>{children}</div>
    </div>
  );
}

// ── Single QuickAdd row — tap to edit, checkbox to toggle, trash to delete (2-tap) ──
interface RowProps {
  item: QuickItem;
  isLast: boolean;
  catInfo: { icon: string; color: string } | null;
  confirmDeleteId: string | null;
  onToggle: () => void;
  onTap: () => void;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  t: (key: string) => string;
}
function Row({
  item, isLast, catInfo, confirmDeleteId, onToggle, onTap,
  onRequestDelete, onConfirmDelete, onCancelDelete, t,
}: RowProps) {
  const isCompleted = item.is_completed;
  const isConfirmingDelete = confirmDeleteId === item.id;

  return (
    <div className={`flex items-center gap-2 px-4 py-3 ${!isLast ? 'border-t border-[#F5E5DD]' : ''}`}>
      {/* Toggle checkbox */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={isCompleted ? t('quickAdd.markPending') : t('quickAdd.markComplete')}
        className="flex-shrink-0"
      >
        {isCompleted
          ? <CheckSquare size={20} color="#A5C9A4" />
          : <Square size={20} color="#A5C9A4" />}
      </button>

      {/* Tappable middle — opens edit wizard */}
      <button
        type="button"
        onClick={onTap}
        className="flex-1 min-w-0 text-left active:opacity-70"
        aria-label={t('quickAdd.editItem')}
      >
        <div className="flex items-center gap-1.5">
          {catInfo && (
            // eslint-disable-next-line react/forbid-dom-props -- dynamic palette colour
            <span
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
              style={{ backgroundColor: `${catInfo.color}1F`, color: catInfo.color }}
            >
              {catInfo.icon}
            </span>
          )}
          <span className={`text-sm flex-1 truncate ${isCompleted ? 'line-through text-[#4A2C2A]/40' : 'text-[#4A2C2A]'}`}>
            {item.title}
          </span>
        </div>
        {item.notes && (
          <p className="text-[11px] text-[#4A2C2A]/50 mt-0.5 line-clamp-1 flex items-center gap-1">
            <FileText size={9} />
            {item.notes}
          </p>
        )}
      </button>

      {/* Delete (2-tap confirm) */}
      {isConfirmingDelete ? (
        <div className="flex gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={onConfirmDelete}
            aria-label={t('common.delete')}
            className="px-2 py-1 rounded-md bg-red-500 text-white text-[10px] font-bold active:scale-95"
          >
            {t('common.delete').toUpperCase()}
          </button>
          <button
            type="button"
            onClick={onCancelDelete}
            aria-label={t('common.cancel')}
            className="px-2 py-1 rounded-md bg-[#F5E5DD] text-[#4A2C2A] text-[10px] font-bold active:scale-95"
          >
            {t('common.cancel').toUpperCase()}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onRequestDelete}
          aria-label={t('common.delete')}
          className="p-1 active:scale-95 flex-shrink-0"
        >
          <Trash2 size={14} color="#4A2C2A" opacity={0.3} />
        </button>
      )}
    </div>
  );
}

// ── Progress header — percentage label + circular gauge ring ──────────────────
// Matches iOS itemList(lines 3511-3527): "{pct}% · {done} of {total} completed" on the LEFT,
// 30pt SVG ring on the RIGHT with coral arc representing completion ratio.
function ProgressHeader({ done, total, t }: { done: number; total: number; t: (k: string) => string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  const radius = 12;            // svg radius
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - (total === 0 ? 0 : done / total));

  return (
    <div className="flex items-center justify-between px-3 py-2">
      <span className="text-[12px] text-[#4A2C2A]/55">
        {t('quickAdd.progressPctDoneOf')
          .replace('{{pct}}',  String(pct))
          .replace('{{done}}', String(done))
          .replace('{{total}}',String(total))}
      </span>
      {/* SVG gauge ring — beige track + coral arc, rotated -90° to start at top */}
      <svg width="30" height="30" viewBox="0 0 30 30" className="-rotate-90">
        <circle cx="15" cy="15" r={radius} fill="none" stroke="#F5E5DD" strokeWidth="3" />
        <circle
          cx="15" cy="15" r={radius} fill="none"
          stroke="#F28C82" strokeWidth="3" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
    </div>
  );
}
