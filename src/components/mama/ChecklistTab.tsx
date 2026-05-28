'use client';

// ChecklistTab — mirrors iOS ChecklistTabView in MamaListView.swift exactly.
// • DB columns are PascalCase quoted ("ID_Original", "Category", "Item / Product", "Quantity", "Language")
// • language column uses FULL English name ("English", "Spanish", "French", …) — NOT code
// • Two-step fetch: items in user's language + English source for language-independent emojis
// • Collapsible categories + subcategories — all CLOSED by default (matches iOS .insert behavior)
// • Square checkbox on the RIGHT, emoji on the LEFT, item name in middle
// • Overall progress card with circular ring + linear gradient bar
// • Quantity expansion: an item with Quantity=6 (e.g. "Onesies ×6") = 6 logical checkboxes
import { useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import { Search, ChevronDown, ChevronRight, X, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

// ── Maps language code → FULL English name used in mama_list_essentials.Language ──
// Same mapping iOS uses (langFullName).
const LANG_FULL_NAME: Record<string, string> = {
  en: 'English',  es: 'Spanish',  fr: 'French',  pt: 'Portuguese', de: 'German',
  ro: 'Romanian', zh: 'Chinese',  ja: 'Japanese', ko: 'Korean',   hi: 'Hindi',
  ar: 'Arabic',   ru: 'Russian',  ur: 'Urdu',    sw: 'Swahili',
};

// ── Category emoji + tint colour (English-keyed, language-independent) ──
// Subset of iOS categoryInfo dictionary. Covers all current mama_list_essentials.Category values.
const CATEGORY_INFO: Record<string, { emoji: string; color: string }> = {
  'Hospital Bag':                      { emoji: '🏥', color: '#E07B9A' },
  'Bath and Changing':                 { emoji: '🛁', color: '#5B8DEF' },
  'Clothing':                          { emoji: '👗', color: '#00796B' },
  'Comfort':                           { emoji: '🤱', color: '#E07B9A' },
  'Docs':                              { emoji: '📄', color: '#5B8DEF' },
  'Feeding':                           { emoji: '🍼', color: '#43A047' },
  'Health':                            { emoji: '🩺', color: '#E53935' },
  'Nursery furniture and accessories': { emoji: '🏡', color: '#8D6E63' },
  'Playtime':                          { emoji: '🧸', color: '#FFB300' },
  'Postpartum':                        { emoji: '🌸', color: '#D81B60' },
  'Pregnancy Essentials':              { emoji: '🤰', color: '#EC407A' },
  'Sleeping Accessories':              { emoji: '😴', color: '#7B35C9' },
  'Travel & Safety':                   { emoji: '🚗', color: '#42A5F5' },
};

// Subcategory fuzzy keyword → emoji + tint. Subset of iOS subcategoryEmojiMap.
// First match wins (specific entries must come before generic ones).
const SUBCAT_KEYWORDS: { keywords: string[]; emoji: string; color: string }[] = [
  // Hospital Bag roles
  { keywords: ['baby essentials', 'baby gear'],         emoji: '🍭', color: '#F28C82' },
  { keywords: ['baby'],                                 emoji: '👶', color: '#F28C82' },
  { keywords: ['mum essentials'],                       emoji: '💄', color: '#E07B9A' },
  { keywords: ['mum', 'mom', 'mother'],                 emoji: '👩', color: '#E07B9A' },
  { keywords: ['dad', 'partner', 'father'],             emoji: '👨', color: '#5B8DEF' },
  // Bath / changing
  { keywords: ['nappy', 'nappies', 'diaper'],           emoji: '🧷', color: '#795548' },
  { keywords: ['bath & skin', 'skin care'],             emoji: '🧖', color: '#00BCD4' },
  { keywords: ['bathing', 'bath tub'],                  emoji: '🚿', color: '#5B8DEF' },
  { keywords: ['wipe'],                                 emoji: '✨', color: '#26C6DA' },
  // Feeding
  { keywords: ['breastfeed', 'nursing', 'lactation'],   emoji: '🤱', color: '#E07B9A' },
  { keywords: ['bottle feed', 'bottle feeding'],        emoji: '🍼', color: '#90CAF9' },
  { keywords: ['formula'],                              emoji: '⚗️', color: '#26C6DA' },
  { keywords: ['solids', 'weaning'],                    emoji: '🥣', color: '#43A047' },
  // Clothing
  { keywords: ['outerwear'],                            emoji: '🧥', color: '#455A64' },
  { keywords: ['knitwear'],                             emoji: '🧶', color: '#8D6E63' },
  { keywords: ['footwear'],                             emoji: '👟', color: '#00796B' },
  { keywords: ['bottoms'],                              emoji: '🩳', color: '#1E88E5' },
  { keywords: ['sleepwear'],                            emoji: '😴', color: '#7B35C9' },
  { keywords: ['dresses', 'dress'],                     emoji: '👗', color: '#EC407A' },
  { keywords: ['bodysuits', 'bodysuit', 'top'],         emoji: '🎽', color: '#43A047' },
  { keywords: ['newborn'],                              emoji: '👼', color: '#F48FB1' },
  { keywords: ['0-3', '0–3'],                           emoji: '🌱', color: '#66BB6A' },
  { keywords: ['3-6', '3–6'],                           emoji: '🌿', color: '#43A047' },
  { keywords: ['6-12', '6–12'],                         emoji: '🌳', color: '#2E7D32' },
  { keywords: ['maternity clothing'],                   emoji: '🎀', color: '#EC407A' },
  // Postpartum
  { keywords: ['hygiene essentials'],                   emoji: '🩺', color: '#E53935' },
  { keywords: ['clothing & comfort'],                   emoji: '🌸', color: '#EC407A' },
  { keywords: ['bedside essential'],                    emoji: '🌙', color: '#7B35C9' },
  { keywords: ['pain & recovery', 'recovery'],          emoji: '🌺', color: '#D81B60' },
  // Pregnancy Essentials
  { keywords: ['comfort & support'],                    emoji: '🛌', color: '#9C27B0' },
  { keywords: ['nutrition & health'],                   emoji: '🥗', color: '#43A047' },
  { keywords: ['education & planning'],                 emoji: '📓', color: '#1565C0' },
  { keywords: ['self-care', 'body care'],               emoji: '💆', color: '#E07B9A' },
  { keywords: ['exercise & labor', 'exercise & labour'],emoji: '🏋️', color: '#FF7043' },
  // Nursery
  { keywords: ['sleep furniture'],                      emoji: '🛏️', color: '#7B35C9' },
  { keywords: ['storage'],                              emoji: '📦', color: '#F5A623' },
  { keywords: ['comfort & seat'],                       emoji: '🛋️', color: '#8D6E63' },
  { keywords: ['play & development'],                   emoji: '🎮', color: '#FF8F00' },
  { keywords: ['electronics & light'],                  emoji: '💡', color: '#FFB300' },
  { keywords: ['furniture', 'wardrobe'],                emoji: '🪑', color: '#8D6E63' },
  { keywords: ['decor', 'paint'],                       emoji: '🎨', color: '#AB47BC' },
  // Sleep
  { keywords: ['sleep surfaces', 'sleep surface'],      emoji: '🛏️', color: '#7986CB' },
  { keywords: ['monitoring & safety'],                  emoji: '📷', color: '#42A5F5' },
  { keywords: ['swaddle', 'muslin'],                    emoji: '⭐', color: '#9575CD' },
  { keywords: ['bedding', 'sheet', 'blanket'],          emoji: '🌙', color: '#7986CB' },
  // Health
  { keywords: ['first aid', 'baby medicine'],           emoji: '🩹', color: '#EF5350' },
  { keywords: ['supplement'],                           emoji: '🫙', color: '#E53935' },
  { keywords: ['antenatal'],                            emoji: '📚', color: '#388E3C' },
  { keywords: ['postnatal'],                            emoji: '🎓', color: '#1565C0' },
  { keywords: ['medical'],                              emoji: '🏥', color: '#E53935' },
  // Docs
  { keywords: ['birth plan', 'labour plan'],            emoji: '📋', color: '#5B8DEF' },
  { keywords: ['hr', 'work & legal'],                   emoji: '💼', color: '#455A64' },
  { keywords: ['contacts'],                             emoji: '📞', color: '#42A5F5' },
  { keywords: ['government benefit', 'financial'],      emoji: '🏦', color: '#43A047' },
  { keywords: ['identity', 'legal doc'],                emoji: '🪪', color: '#7B35C9' },
  { keywords: ['document', 'passport'],                 emoji: '📄', color: '#5B8DEF' },
  // Travel
  { keywords: ['transport'],                            emoji: '🚂', color: '#1E88E5' },
  { keywords: ['safety & babyproof', 'babyproof'],      emoji: '🔒', color: '#E53935' },
  { keywords: ['on-the-go'],                            emoji: '👜', color: '#F5A623' },
  { keywords: ['car seat', 'car'],                      emoji: '🏎️', color: '#1E88E5' },
  // Playtime
  { keywords: ['sensory'],                              emoji: '🔮', color: '#FF8F00' },
  { keywords: ['fine motor'],                           emoji: '🧩', color: '#AB47BC' },
  { keywords: ['floor play'],                           emoji: '🧸', color: '#FFB300' },
  { keywords: ['gross motor'],                          emoji: '🏃', color: '#FF7043' },
  { keywords: ['books', 'book'],                        emoji: '📖', color: '#388E3C' },
  { keywords: ['toy', 'play'],                          emoji: '🪀', color: '#FFB300' },
  // Comfort fallback
  { keywords: ['soothing'],                             emoji: '😴', color: '#5E35B1' },
  { keywords: ['comfort'],                              emoji: '💝', color: '#E07B9A' },
  { keywords: ['maternity', 'pregnan'],                 emoji: '🫄', color: '#EC407A' },
];

function resolveSubcatInfo(englishSubcat: string | null | undefined): { emoji: string; color: string } {
  if (!englishSubcat) return { emoji: '🏷️', color: '#F28C82' };
  const s = englishSubcat.toLowerCase();
  for (const entry of SUBCAT_KEYWORDS) {
    if (entry.keywords.some(k => s.includes(k))) return { emoji: entry.emoji, color: entry.color };
  }
  return { emoji: '🏷️', color: '#F28C82' };
}

// ── DB row shapes (PascalCase columns, two queries) ──
interface EssentialRow {
  id: number;
  ID_Original: number;
  Category: string;
  Subcategory: string | null;
  'Item / Product': string;
  Quantity: number | null;
  Trimester: string | null;
}
interface EnglishRow {
  ID_Original: number;
  Category: string;
  Subcategory: string | null;
  'Item / Product': string;
}
interface DisplayItem {
  id: number;
  idOriginal: number;
  category: string;        // Localised
  subcategory: string;     // Localised
  itemProduct: string;     // Localised
  englishCategory: string; // For emoji resolution
  englishSubcategory: string;
  quantity: number;
  catEmoji: string;
  catColor: string;
  subcatEmoji: string;
  subcatColor: string;
}

export default function ChecklistTab() {
  const { user, guest } = useUser();
  const { t, language } = useLanguage();

  const [items, setItems] = useState<DisplayItem[]>([]);
  // progress: Set of `${item_id_original}-${checkbox_index}` keys that are completed
  const [progress, setProgress] = useState<Set<string>>(new Set());
  const [searchText, setSearchText] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [expandedSubcategories, setExpandedSubcategories] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [toggleError, setToggleError] = useState('');
  const [loadError, setLoadError] = useState('');

  // Effective owner id — guests see owner's checklist data (mirrors iOS effectiveUserId)
  const effectiveUserId = guest?.ownerId || user?.id;

  // Fetch checklist items + progress
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const langName = LANG_FULL_NAME[language] || 'English';

      // Step 1: items in user's language
      // Step 2: English source for language-independent emoji resolution
      const [localRes, englishRes] = await Promise.all([
        supabase
          .from('mama_list_essentials')
          .select('id, "ID_Original", "Category", "Subcategory", "Item / Product", "Quantity", "Trimester"')
          .eq('Language', langName)
          .order('id', { ascending: true }),
        supabase
          .from('mama_list_essentials')
          .select('"ID_Original", "Category", "Subcategory", "Item / Product"')
          .eq('Language', 'English'),
      ]);

      const localRows = (localRes.data || []) as EssentialRow[];
      const englishRows = (englishRes.data || []) as EnglishRow[];

      // Build English info lookup by ID_Original
      const englishByIdOrig: Record<number, EnglishRow> = {};
      for (const r of englishRows) englishByIdOrig[r.ID_Original] = r;

      // Step 3: progress for the effective user
      let doneKeys = new Set<string>();
      if (effectiveUserId) {
        const { data } = await supabase
          .from('mama_list_progress')
          .select('item_id_original, checkbox_index')
          .eq('user_id', effectiveUserId)
          .eq('is_completed', true);
        for (const p of (data || [])) {
          doneKeys.add(`${p.item_id_original}-${p.checkbox_index}`);
        }
      }
      setProgress(doneKeys);

      // Merge into display items — emoji resolution always keyed off English data
      const merged: DisplayItem[] = localRows.map(r => {
        const eng = englishByIdOrig[r.ID_Original];
        const englishCat = eng?.Category || r.Category;
        const englishSub = eng?.Subcategory || r.Subcategory || '';
        const catInfo = CATEGORY_INFO[englishCat] || { emoji: '📋', color: '#F28C82' };
        const subcatInfo = resolveSubcatInfo(englishSub);
        return {
          id: r.id,
          idOriginal: r.ID_Original,
          category: r.Category,
          subcategory: r.Subcategory || '',
          itemProduct: r['Item / Product'],
          englishCategory: englishCat,
          englishSubcategory: englishSub,
          quantity: Math.max(r.Quantity || 1, 1),
          catEmoji: catInfo.emoji,
          catColor: catInfo.color,
          subcatEmoji: subcatInfo.emoji,
          subcatColor: subcatInfo.color,
        };
      });
      setItems(merged);

      // All categories collapsed by default — matches iOS .insert behavior
      setExpandedCategories(new Set());
      setExpandedSubcategories(new Set());
    } catch (err) {
      console.warn('Checklist load:', err);
      setLoadError(t('errors.couldNotLoad') || 'Unable to load checklist. Check your connection.');
    } finally {
      setLoading(false);
    }
  }, [language, effectiveUserId, t]);

  useEffect(() => { load(); }, [load]);

  // Toggle a single checkbox (idOriginal + checkboxIndex). Optimistic UI + DB save.
  const toggleCheckbox = async (idOriginal: number, checkboxIndex: number) => {
    if (!effectiveUserId || !user?.isRegistered) return;
    // Guest friends are read-only
    if (guest && !guest.canWrite) {
      setToggleError(t('guest.readOnlyNotification') || 'Read-only mode');
      return;
    }
    const key = `${idOriginal}-${checkboxIndex}`;
    const wasOn = progress.has(key);
    const newOn = !wasOn;

    // Optimistic
    setProgress(prev => {
      const next = new Set(prev);
      newOn ? next.add(key) : next.delete(key);
      return next;
    });
    setToggleError('');

    try {
      if (newOn) {
        await supabase.from('mama_list_progress').upsert({
          user_id: effectiveUserId,
          item_id_original: idOriginal,
          checkbox_index: checkboxIndex,
          is_completed: true,
        }, { onConflict: 'user_id,item_id_original,checkbox_index' });
      } else {
        await supabase.from('mama_list_progress').delete()
          .eq('user_id', effectiveUserId)
          .eq('item_id_original', idOriginal)
          .eq('checkbox_index', checkboxIndex);
      }
    } catch (err) {
      // Revert on failure
      setProgress(prev => {
        const next = new Set(prev);
        newOn ? next.delete(key) : next.add(key);
        return next;
      });
      setToggleError(t('errors.couldNotSave') || 'Could not save — check your connection.');
      console.warn('Checklist toggle:', err);
    }
  };

  // Derived data — filtered, grouped, total checkbox counts
  const filtered = useMemo(() => {
    if (!searchText.trim()) return items;
    const q = searchText.toLowerCase();
    return items.filter(i =>
      i.itemProduct.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q) ||
      i.subcategory.toLowerCase().includes(q)
    );
  }, [items, searchText]);

  // Order categories by their first ID_Original (matches iOS .order(id))
  const orderedCategories = useMemo(() => {
    const firstId: Record<string, number> = {};
    for (const it of filtered) {
      if (firstId[it.category] === undefined) firstId[it.category] = it.id;
    }
    return Object.keys(firstId).sort((a, b) => firstId[a] - firstId[b]);
  }, [filtered]);

  // Totals
  const totalCheckboxCount = useMemo(
    () => items.reduce((acc, i) => acc + i.quantity, 0),
    [items]
  );
  const checkedCheckboxCount = progress.size;
  const totalUniqueItems = items.length;
  const progressPct = totalCheckboxCount > 0 ? checkedCheckboxCount / totalCheckboxCount : 0;

  // Per-category counts (across all checkbox indices)
  const categoryCounts = useMemo(() => {
    const out: Record<string, { done: number; total: number }> = {};
    for (const it of filtered) {
      if (!out[it.category]) out[it.category] = { done: 0, total: 0 };
      out[it.category].total += it.quantity;
      for (let i = 0; i < it.quantity; i++) {
        if (progress.has(`${it.idOriginal}-${i}`)) out[it.category].done += 1;
      }
    }
    return out;
  }, [filtered, progress]);

  // ── Render ─────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center py-16 px-6 gap-3 text-center">
        <AlertTriangle size={40} color="#F28C82" opacity={0.6} />
        <p className="text-sm text-[#4A2C2A]/60">{loadError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Toggle error banner */}
      {toggleError && (
        <div className="flex items-center gap-2 bg-orange-50 border border-orange-200 rounded-xl px-3 py-2">
          <AlertTriangle size={14} color="#F59E0B" />
          <p className="flex-1 text-xs text-[#4A2C2A]">{toggleError}</p>
          <button type="button" onClick={() => setToggleError('')} aria-label="Dismiss">
            <X size={12} color="#4A2C2A" opacity={0.5} />
          </button>
        </div>
      )}

      {/* Search bar — pill, white, soft shadow (mirrors iOS) */}
      <div className="bg-white rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.07)] px-4 py-2.5 flex items-center gap-2">
        <Search size={16} color="#4A2C2A" opacity={0.4} />
        <input
          type="text"
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          placeholder={t('mamaList.searchPlaceholderFull')}
          aria-label={t('mamaList.searchAria')}
          className="flex-1 text-sm text-[#4A2C2A] bg-transparent outline-none placeholder:text-[#4A2C2A]/30"
        />
        {searchText && (
          <button type="button" onClick={() => setSearchText('')} aria-label="Clear search">
            <X size={14} color="#4A2C2A" opacity={0.3} />
          </button>
        )}
      </div>

      {/* Overall progress card — hidden during search (matches iOS) */}
      {!searchText && (
        <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#4A2C2A]">
                {checkedCheckboxCount} of {totalCheckboxCount} {t('mamaList.itemsChecked')}
              </p>
              <p className="text-xs text-[#4A2C2A]/60">
                {Math.round(progressPct * 100)}%{' '}
                <span className="text-[#4A2C2A]/30">·</span>{' '}
                <span className="font-semibold text-[#F28C82]">{totalUniqueItems} {t('mamaList.totalProducts')}</span>
              </p>
            </div>
            {/* Circular progress ring */}
            <div className="relative w-13 h-13 flex-shrink-0">
              <svg width={52} height={52} className="rotate-[-90deg]">
                <circle cx={26} cy={26} r={22} stroke="#F5E5DD" strokeWidth={5} fill="none" />
                <circle
                  cx={26} cy={26} r={22}
                  stroke="#F28C82" strokeWidth={5} fill="none" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 22}`}
                  strokeDashoffset={`${2 * Math.PI * 22 * (1 - progressPct)}`}
                  className="transition-[stroke-dashoffset] duration-700 ease-out"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-[#F28C82]">
                {Math.round(progressPct * 100)}%
              </span>
            </div>
          </div>
          {/* Linear gradient bar */}
          <div className="w-full h-2 bg-[#F5E5DD] rounded-full overflow-hidden">
            {/* eslint-disable-next-line react/forbid-dom-props -- dynamic percentage + gradient cannot be a static class */}
            <div
              className="h-full rounded-full transition-[width] duration-600 ease-out"
              style={{
                width: `${progressPct * 100}%`,
                background: 'linear-gradient(to right, #F28C82, #F5CAC3)',
              }}
            />
          </div>
        </div>
      )}

      {/* Category sections */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center py-16 gap-3">
          <Search size={36} color="#F28C82" opacity={0.4} />
          <p className="text-sm text-[#4A2C2A]/50 text-center">
            {searchText ? t('mamaList.noItemsMatch') : t('mamaList.noItems')}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {orderedCategories.map(cat => {
            const catItems = filtered.filter(i => i.category === cat);
            const first = catItems[0];
            const isOpen = expandedCategories.has(cat);
            const counts = categoryCounts[cat] || { done: 0, total: 0 };
            const catPct = counts.total > 0 ? counts.done / counts.total : 0;

            // Group items by subcategory inside this category
            const subKeys: string[] = [];
            for (const it of catItems) {
              if (!subKeys.includes(it.subcategory)) subKeys.push(it.subcategory);
            }

            return (
              <div key={cat} className="bg-white rounded-2xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] overflow-hidden">
                {/* Category header */}
                <button
                  type="button"
                  onClick={() => setExpandedCategories(prev => {
                    const next = new Set(prev);
                    isOpen ? next.delete(cat) : next.add(cat);
                    return next;
                  })}
                  className="w-full flex items-center gap-3 px-4 py-3.5 active:bg-[#F5E5DD]/30"
                >
                  {/* Emoji on coloured circle — colour comes from category data (13 distinct colours) */}
                  {/* eslint-disable-next-line react/forbid-dom-props -- dynamic category tint cannot be a static class */}
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 text-xl"
                    style={{ backgroundColor: `${first.catColor}22` }}
                  >
                    {first.catEmoji}
                  </div>
                  <div className="flex-1 text-left min-w-0">
                    <p className="text-sm font-semibold text-[#4A2C2A] truncate">{cat}</p>
                    <p className="text-xs text-[#4A2C2A]/50">{counts.done}/{counts.total}</p>
                  </div>
                  {/* Mini progress bar */}
                  <div className="w-14 h-1 bg-[#F5E5DD] rounded-full overflow-hidden flex-shrink-0">
                    {/* eslint-disable-next-line react/forbid-dom-props -- dynamic percentage cannot be a static class */}
                    <div
                      className="h-full bg-[#F28C82] rounded-full transition-[width] duration-300"
                      style={{ width: `${catPct * 100}%` }}
                    />
                  </div>
                  <ChevronDown
                    size={14}
                    color="#4A2C2A"
                    className={`opacity-50 flex-shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {/* Expanded content — subcategories */}
                {isOpen && (
                  <div className="px-2 pb-2 space-y-1.5 bg-[#FFF9E6]/30">
                    {subKeys.map(sub => {
                      const subItems = catItems.filter(i => i.subcategory === sub);
                      if (subItems.length === 0) return null;
                      const subKey = `${cat}::${sub}`;
                      const isSubOpen = expandedSubcategories.has(subKey);
                      // Quantity-aware done count
                      let subDone = 0, subTotal = 0;
                      for (const it of subItems) {
                        subTotal += it.quantity;
                        for (let i = 0; i < it.quantity; i++) {
                          if (progress.has(`${it.idOriginal}-${i}`)) subDone += 1;
                        }
                      }
                      const subInfo = subItems[0];

                      // If no subcategory name, render items directly (orphan card)
                      if (!sub) {
                        return (
                          <div key={subKey} className="bg-white rounded-xl shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
                            {subItems.map((it, idx) => renderItemRows(it, idx, subItems.length))}
                          </div>
                        );
                      }

                      return (
                        <div key={subKey} className="rounded-xl bg-[#F28C82]/5">
                          <button
                            type="button"
                            onClick={() => setExpandedSubcategories(prev => {
                              const next = new Set(prev);
                              isSubOpen ? next.delete(subKey) : next.add(subKey);
                              return next;
                            })}
                            className="w-full flex items-center gap-2 px-3 py-2.5 active:opacity-70"
                          >
                            {/* Subcat emoji square chip — colour from subcategory keyword match */}
                            {/* eslint-disable-next-line react/forbid-dom-props -- dynamic subcategory tint cannot be a static class */}
                            <div
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
                              style={{ backgroundColor: `${subInfo.subcatColor}33` }}
                            >
                              {subInfo.subcatEmoji}
                            </div>
                            <span className="flex-1 text-left text-xs font-semibold text-[#F28C82] truncate">{sub}</span>
                            <span className="text-[10px] text-[#4A2C2A]/50">{subDone}/{subTotal}</span>
                            <ChevronRight
                              size={11}
                              color="#4A2C2A"
                              className={`opacity-30 transition-transform duration-150 ${isSubOpen ? 'rotate-90' : ''}`}
                            />
                          </button>
                          {isSubOpen && (
                            <div className="px-2 pb-2">
                              <div className="bg-white rounded-xl shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
                                {subItems.map((it, idx) => renderItemRows(it, idx, subItems.length))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="h-2" />
    </div>
  );

  // ── Item row renderer — handles quantity expansion (Item ×N = N checkboxes) ──
  function renderItemRows(it: DisplayItem, idx: number, total: number) {
    // For Quantity > 1, render N stacked rows, each with its own checkbox_index
    const rows: ReactNode[] = [];
    for (let q = 0; q < it.quantity; q++) {
      const key = `${it.idOriginal}-${q}`;
      const done = progress.has(key);
      const isLast = idx === total - 1 && q === it.quantity - 1;
      const labelSuffix = it.quantity > 1 ? ` (${q + 1}/${it.quantity})` : '';
      rows.push(
        <button
          key={key}
          type="button"
          onClick={() => toggleCheckbox(it.idOriginal, q)}
          className={`w-full flex items-center gap-3 px-3 py-3 text-left active:bg-[#F5E5DD]/40 ${!isLast ? 'border-b border-[#F5E5DD]/60' : ''}`}
        >
          {/* Item emoji on the LEFT */}
          <span className={`text-xl flex-shrink-0 w-8 text-center ${done ? 'opacity-40' : ''}`}>
            🛍️
          </span>
          {/* Item name + (n/N) suffix */}
          <span
            className={`flex-1 text-sm ${done ? 'line-through text-[#4A2C2A]/40' : 'text-[#4A2C2A]'}`}
          >
            {it.itemProduct}{labelSuffix}
          </span>
          {/* SQUARE checkbox on the RIGHT (matches iOS layout) */}
          <span
            className={`w-5 h-5 rounded border-[1.5px] flex items-center justify-center flex-shrink-0 transition-colors ${
              done ? 'bg-[#F28C82] border-[#F28C82]' : 'bg-white border-[#4A2C2A]/30'
            }`}
          >
            {done && <span className="text-white text-[11px] font-bold">✓</span>}
          </span>
        </button>
      );
    }
    return <div key={it.id}>{rows}</div>;
  }
}
