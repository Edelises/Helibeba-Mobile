'use client';

// BabyNamesTab — full mobile rebuild matching iOS BabyNamesTabView byte-for-byte.
//
// Features:
//   • Hero section (coral/gold gradient, total name count)
//   • Tap the 3D cube → CubeGeneratorModal opens, wild spin, name reveals
//   • All 5 filters (Gender, Country, Origin, Meaning, Starting Letter) + search
//   • Cascading filter loading (country → origin → meaning)
//   • Browse list paginated (20/page) with infinite "Load more"
//   • Favourites stored in user_favorite_baby_names
//   • Premium gate for non-premium users
//
// All names + filter options come from the Supabase `baby_names` table — NOTHING is hardcoded.

import { useCallback, useEffect, useState } from 'react';
import { Heart, Search, SlidersHorizontal, ChevronDown, X, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRouter } from 'next/navigation';

import BabyNameCube3D from './babyNames/BabyNameCube3D';
import CubeGeneratorModal from './babyNames/CubeGeneratorModal';
import FilterPickerSheet from './babyNames/FilterPickerSheet';
import BabyNameWizardSheet from './babyNames/BabyNameWizardSheet';
import { BabyNameEntry, cubeGradient, genderDotColor, genderIconFor } from './babyNames/types';

type Dropdown = 'country' | 'origin' | 'meaning' | null;

const ALPHABET = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
const PAGE_SIZE = 20;
const SELECT_COLS = 'id, name, gender, country, origin, meaning, pronunciation';

export default function BabyNamesTab() {
  const { user } = useUser();
  const { t } = useLanguage();
  const router = useRouter();

  const isAdmin   = user?.role === 'admin' || user?.role === 'master_admin';
  const isPremium = user?.isPremium || isAdmin;

  // ── Generator state ─────────────────────────────────────────────────
  const [currentName, setCurrentName] = useState<BabyNameEntry | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showCubeModal, setShowCubeModal] = useState(false);

  // ── Filter state ───────────────────────────────────────────────────
  const [genderFilter, setGenderFilter] = useState<'all' | 'Male' | 'Female' | 'Unisex'>('all');
  const [originFilter, setOriginFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [meaningFilter, setMeaningFilter] = useState('');
  const [letterFilter, setLetterFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<Dropdown>(null);

  // ── Dropdown option lists ──────────────────────────────────────────
  const [availableCountries, setAvailableCountries] = useState<string[]>([]);
  const [availableOrigins, setAvailableOrigins]     = useState<string[]>([]);
  const [availableMeanings, setAvailableMeanings]   = useState<string[]>([]);

  // ── Browse list ────────────────────────────────────────────────────
  const [browseNames, setBrowseNames] = useState<BabyNameEntry[]>([]);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseLoadingMore, setBrowseLoadingMore] = useState(false);
  const [browsePage, setBrowsePage] = useState(1);
  const [browseTotal, setBrowseTotal] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  // ── Favourites ─────────────────────────────────────────────────────
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [savedNameEntries, setSavedNameEntries] = useState<BabyNameEntry[]>([]);

  // ── Sheets state ───────────────────────────────────────────────────
  const [selectedWizardName, setSelectedWizardName] = useState<BabyNameEntry | null>(null);
  const [showFavouritesPanel, setShowFavouritesPanel] = useState(false);

  const hasActiveFilters = genderFilter !== 'all' || !!originFilter || !!countryFilter
    || !!meaningFilter || !!letterFilter || !!searchText;

  // ── Total count (hero badge) ───────────────────────────────────────
  const loadTotalCount = useCallback(async () => {
    let q = supabase.from('baby_names').select('id', { count: 'exact', head: true });
    if (genderFilter !== 'all') q = q.ilike('gender', genderFilter);
    const { count } = await q;
    setTotalCount(count || 0);
  }, [genderFilter]);

  // ── Browse list ────────────────────────────────────────────────────
  const loadBrowse = useCallback(async (reset: boolean) => {
    if (reset) {
      setBrowsePage(1);
      setBrowseLoading(true);
    } else {
      setBrowseLoadingMore(true);
    }
    const page = reset ? 1 : browsePage;
    const offset = (page - 1) * PAGE_SIZE;

    // Build query with all active filters (count + data).
    // We use `any` for the chain because the typed builder is too strict on
    // dynamic conditional chains — this is a common Supabase JS pattern.
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const apply = (q: any, includeSearch: boolean): any => {
      let qb = q;
      if (genderFilter !== 'all') qb = qb.ilike('gender', genderFilter);
      if (originFilter)           qb = qb.eq('origin', originFilter);
      if (countryFilter)          qb = qb.eq('country', countryFilter);
      if (letterFilter)           qb = qb.ilike('name', `${letterFilter}%`);
      if (meaningFilter)          qb = qb.eq('meaning', meaningFilter);
      if (includeSearch && searchText) {
        qb = qb.or(`name.ilike.%${searchText}%,origin.ilike.%${searchText}%,meaning.ilike.%${searchText}%`);
      }
      return qb;
    };

    const { count: total } = await apply(
      supabase.from('baby_names').select('id', { count: 'exact', head: true }), true,
    );
    setBrowseTotal(total || 0);

    const { data } = await apply(
      supabase.from('baby_names').select(SELECT_COLS), true,
    ).order('name', { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
    /* eslint-enable @typescript-eslint/no-explicit-any */
    const rows = (data || []) as BabyNameEntry[];
    setBrowseNames(prev => reset ? rows : [...prev, ...rows]);
    setBrowsePage(page + 1);

    if (reset) setBrowseLoading(false); else setBrowseLoadingMore(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genderFilter, originFilter, countryFilter, meaningFilter, letterFilter, searchText]);

  // ── Generic distinct fetcher with cascade filters ──────────────────
  const fetchDistinct = useCallback(async (
    column: 'origin' | 'country' | 'meaning',
    extra: { country?: string; origin?: string } = {},
  ): Promise<string[]> => {
    const all = new Set<string>();
    const batch = 1000;
    let offset = 0;
    while (true) {
      let q = supabase.from('baby_names').select('origin, country, meaning');
      if (extra.country) q = q.eq('country', extra.country);
      if (extra.origin)  q = q.eq('origin', extra.origin);
      const { data, error } = await q.order(column, { ascending: true }).range(offset, offset + batch - 1);
      if (error || !data || data.length === 0) break;
      for (const row of data as Record<string, string | null>[]) {
        const v = row[column];
        if (v && v.length > 0) all.add(v);
      }
      if (data.length < batch) break;
      offset += batch;
    }
    return [...all].sort();
  }, []);

  // ── Initial filter load (countries / origins / meanings) ───────────
  const loadFilters = useCallback(async () => {
    const [countries, origins, meanings] = await Promise.all([
      fetchDistinct('country'),
      fetchDistinct('origin'),
      fetchDistinct('meaning'),
    ]);
    if (countries.length > 0) setAvailableCountries(countries);
    if (origins.length > 0)   setAvailableOrigins(origins);
    if (meanings.length > 0)  setAvailableMeanings(meanings.slice(0, 500));
  }, [fetchDistinct]);

  // ── Cascade reload when country changes ────────────────────────────
  const cascadeOnCountryChange = useCallback(async (country: string) => {
    setOriginFilter(''); setMeaningFilter('');
    const [origins, meanings] = await Promise.all([
      fetchDistinct('origin',  { country }),
      fetchDistinct('meaning', { country }),
    ]);
    setAvailableOrigins(origins);
    setAvailableMeanings(meanings.slice(0, 500));
  }, [fetchDistinct]);

  // ── Cascade reload when origin changes (meanings only) ─────────────
  const cascadeOnOriginChange = useCallback(async (origin: string) => {
    setMeaningFilter('');
    const meanings = await fetchDistinct('meaning', { country: countryFilter, origin });
    setAvailableMeanings(meanings.slice(0, 500));
  }, [fetchDistinct, countryFilter]);

  // ── Load favourites ────────────────────────────────────────────────
  const loadFavourites = useCallback(async () => {
    if (!user?.id || !user.isRegistered) { setSavedIds(new Set()); setSavedNameEntries([]); return; }
    const { data: favs } = await supabase
      .from('user_favorite_baby_names')
      .select('baby_name_id')
      .eq('user_id', user.id);
    const ids = new Set<number>((favs || []).map(f => f.baby_name_id as number));
    setSavedIds(ids);
    if (ids.size > 0) {
      const { data: entries } = await supabase
        .from('baby_names')
        .select(SELECT_COLS)
        .in('id', [...ids])
        .order('name', { ascending: true });
      setSavedNameEntries((entries || []) as BabyNameEntry[]);
    } else {
      setSavedNameEntries([]);
    }
  }, [user?.id, user?.isRegistered]);

  // ── Toggle favourite ───────────────────────────────────────────────
  async function toggleFavourite(name: BabyNameEntry) {
    if (!user?.id || !user.isRegistered) { router.push('/login'); return; }
    const isFav = savedIds.has(name.id);
    setSavedIds(prev => {
      const next = new Set(prev);
      if (isFav) next.delete(name.id); else next.add(name.id);
      return next;
    });
    setSavedNameEntries(prev => isFav
      ? prev.filter(n => n.id !== name.id)
      : [...prev, name].sort((a, b) => a.name.localeCompare(b.name))
    );
    if (isFav) {
      await supabase.from('user_favorite_baby_names').delete()
        .eq('user_id', user.id).eq('baby_name_id', name.id);
    } else {
      await supabase.from('user_favorite_baby_names').insert({
        user_id: user.id, baby_name_id: name.id,
      });
    }
  }

  // ── Generate name ─────────────────────────────────────────────────
  const generateName = useCallback(async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setShowCubeModal(true);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const apply = (q: any) => {
      let qb = q;
      if (genderFilter !== 'all') qb = qb.ilike('gender', genderFilter);
      if (originFilter)           qb = qb.eq('origin', originFilter);
      if (countryFilter)          qb = qb.eq('country', countryFilter);
      if (letterFilter)           qb = qb.ilike('name', `${letterFilter}%`);
      if (meaningFilter)          qb = qb.eq('meaning', meaningFilter);
      return qb;
    };

    const { count } = await apply(supabase.from('baby_names').select('id', { count: 'exact', head: true }));
    const safeCount = Math.max(1, count || 1);
    const safeOffset = Math.floor(Math.random() * safeCount);

    // Minimum 2s spin (matches iOS dramatic delay)
    const spinPromise = new Promise(res => setTimeout(res, 2000));

    const { data } = await apply(supabase.from('baby_names').select(SELECT_COLS))
      .range(safeOffset, safeOffset);
    await spinPromise;
    setCurrentName(((data || [])[0] as BabyNameEntry) || null);
    setIsGenerating(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGenerating, genderFilter, originFilter, countryFilter, meaningFilter, letterFilter]);

  // ── Effects: load initial data + reload on filter changes ─────────
  useEffect(() => { if (isPremium) loadFilters(); }, [isPremium, loadFilters]);
  useEffect(() => { if (isPremium) loadFavourites(); }, [isPremium, loadFavourites]);
  useEffect(() => { if (isPremium) loadTotalCount(); }, [isPremium, loadTotalCount]);
  useEffect(() => {
    if (!isPremium) return;
    if (searchText) {
      const id = setTimeout(() => loadBrowse(true), 400);
      return () => clearTimeout(id);
    }
    loadBrowse(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPremium, genderFilter, originFilter, countryFilter, meaningFilter, letterFilter, searchText]);

  // ── Premium gate ──────────────────────────────────────────────────
  if (!isPremium) {
    return (
      <div className="flex flex-col items-center py-16 gap-4 px-4">
        <div className="w-16 h-16 rounded-2xl bg-[#F28C82]/10 flex items-center justify-center">
          <Sparkles size={32} color="#F28C82" />
        </div>
        <h3 className="text-base font-bold text-[#4A2C2A]">{t('babyNames.featureName')}</h3>
        <p className="text-sm text-[#4A2C2A]/60 text-center">{t('babyNames.premiumDesc')}</p>
        <button
          type="button" onClick={() => router.push('/premium')}
          className="px-6 py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95"
        >
          {t('common.upgradeToPremium')}
        </button>
      </div>
    );
  }

  const activeFilterCount = [
    genderFilter !== 'all', !!originFilter, !!countryFilter, !!meaningFilter, !!letterFilter,
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">

      {/* ── Hero (coral/gold gradient banner) ─────────────────────────── */}
      <div
        className="rounded-3xl p-5 text-center text-white relative overflow-hidden"
        // eslint-disable-next-line react/forbid-dom-props -- brand gradient
        style={{ background: 'linear-gradient(135deg, #F28C82 0%, #F5A623 60%, #FF9B85 100%)' }}
      >
        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/12 mb-2 border border-white/15">
          <span className="text-[12px]">⭐</span>
          <span className="text-[10px] font-black text-[#FFD700] tracking-[1.5px]">
            {t('babyNames.premiumFeature')}
          </span>
        </span>
        <p className="text-[24px] font-black font-rounded text-white">{t('babyNames.starsAlign')}</p>
        <p className="text-[12px] text-white/80 mt-1">
          ✨ {t('babyNames.discoverPerfectFrom')} {totalCount > 0 ? `${totalCount.toLocaleString()}+` : '5,410+'} {t('babyNames.options')}
        </p>
        <p className="text-[10px] text-white/55 mt-0.5">{t('babyNames.applyFiltersTap')}</p>
      </div>

      {/* ── Cube section — tap to generate ─────────────────────────────── */}
      <div className="flex flex-col items-center gap-3 py-2">
        <button
          type="button"
          onClick={generateName}
          disabled={isGenerating}
          className="active:scale-95 transition-transform disabled:opacity-70"
          aria-label={t('babyNames.tapCubeGenerate')}
        >
          <BabyNameCube3D
            mode="idle"
            result={currentName}
            cubeGradient={cubeGradient(currentName?.gender)}
            genderIcon={genderIconFor(currentName?.gender)}
            size="sm"
          />
        </button>
        {currentName ? (
          <div className="flex items-center gap-2">
            <p className="text-[16px] font-black text-[#4A2C2A]">{currentName.name} ✨</p>
            <button
              type="button"
              onClick={() => toggleFavourite(currentName)}
              aria-label={savedIds.has(currentName.id) ? t('babyNames.savedToFavourites') : t('babyNames.saveToFavourites')}
            >
              <Heart
                size={20}
                fill={savedIds.has(currentName.id) ? '#F28C82' : 'none'}
                color={savedIds.has(currentName.id) ? '#F28C82' : 'rgba(74,44,42,0.4)'}
              />
            </button>
          </div>
        ) : (
          <p className="text-[11px] text-[#4A2C2A]/45">{t('babyNames.tapCubeGenerate')}</p>
        )}
      </div>

      {/* ── Filters toggle (collapsed by default) ──────────────────────── */}
      <button
        type="button"
        onClick={() => setShowFilters(v => !v)}
        className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-full border-[1.5px] shadow-[0_2px_4px_rgba(0,0,0,0.05)] ${
          hasActiveFilters
            ? 'bg-[#F28C82]/8 border-[#F28C82]/40 text-[#F28C82]'
            : 'bg-white border-[#F5E5DD] text-[#4A2C2A]/60'
        }`}
      >
        <SlidersHorizontal size={13} strokeWidth={2.2} />
        <span className="text-[13px] font-semibold">
          {showFilters ? t('babyNames.hideFilters') : t('babyNames.showFilters')}
        </span>
        {hasActiveFilters && activeFilterCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-[#F28C82] text-white text-[10px] font-bold">
            {activeFilterCount}
          </span>
        )}
        <span className="flex-1" />
        <ChevronDown size={11} strokeWidth={2.5} className={`transition-transform ${showFilters ? 'rotate-180' : ''}`} />
      </button>

      {/* ── Filters section (expanded) ──────────────────────────────────── */}
      {showFilters && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-[10px] font-bold text-[#4A2C2A]/50 tracking-[1px]">🔍 {t('babyNames.filters')}</p>
            <button
              type="button"
              disabled={!hasActiveFilters}
              onClick={() => {
                setGenderFilter('all'); setOriginFilter(''); setCountryFilter('');
                setMeaningFilter(''); setLetterFilter(''); setSearchText('');
                loadFilters();
              }}
              className={`flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                hasActiveFilters ? 'bg-[#F28C82]/10 text-[#F28C82]' : 'bg-[#F5E5DD]/40 text-[#4A2C2A]/35'
              }`}
            >
              <X size={11} strokeWidth={2.5} />
              {t('babyNames.resetAll')}
            </button>
          </div>

          {/* Gender pills */}
          <div>
            <p className="text-[11px] font-semibold text-[#4A2C2A]/45 mb-1.5">👶 {t('babyNames.gender')}</p>
            <div className="flex flex-wrap gap-2">
              {([
                ['all',    t('babyNames.all'),    'rgba(74,44,42,0.5)'],
                ['Female', t('babyNames.girls'),  '#F28C82'],
                ['Male',   t('babyNames.boys'),   '#5B8DEF'],
                ['Unisex', t('babyNames.unisex'), '#A5C9A4'],
              ] as const).map(([val, label, color]) => {
                const active = genderFilter === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setGenderFilter(val as 'all' | 'Male' | 'Female' | 'Unisex')}
                    className={`px-3 py-1.5 rounded-full text-[12px] font-semibold transition-all active:scale-95`}
                    // eslint-disable-next-line react/forbid-dom-props -- dynamic gender color
                    style={{
                      backgroundColor: active ? color : 'rgba(245,229,221,0.7)',
                      color: active ? '#fff' : '#4A2C2A',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Country dropdown trigger */}
          <DropdownTrigger
            icon="🗺️"
            label={t('babyNames.country')}
            placeholder={t('babyNames.allCountries')}
            selected={countryFilter}
            onClick={() => setActiveDropdown('country')}
            onClear={() => setCountryFilter('')}
          />

          {/* Origin dropdown trigger */}
          <DropdownTrigger
            icon="🌍"
            label={t('babyNames.origin')}
            placeholder={t('babyNames.allOrigins')}
            selected={originFilter}
            onClick={() => setActiveDropdown('origin')}
            onClear={() => setOriginFilter('')}
          />

          {/* Meaning dropdown trigger */}
          <DropdownTrigger
            icon="💡"
            label={t('babyNames.meaning')}
            placeholder={t('babyNames.allMeanings')}
            selected={meaningFilter}
            onClick={() => setActiveDropdown('meaning')}
            onClear={() => setMeaningFilter('')}
          />

          {/* Letter filter */}
          <div>
            <p className="text-[11px] font-semibold text-[#4A2C2A]/45 mb-1.5">🔤 {t('babyNames.startingLetter')}</p>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-1 px-1">
              <LetterChip label={t('babyNames.all')} value="" current={letterFilter} onSelect={setLetterFilter} />
              {ALPHABET.map(L => (
                <LetterChip key={L} label={L} value={L} current={letterFilter} onSelect={setLetterFilter} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Browse section ─────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[14px] font-bold text-[#4A2C2A]">📖 {t('babyNames.browseAllNames')}</p>
          <button
            type="button"
            onClick={() => setShowFavouritesPanel(true)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F28C82]/10 border border-[#F28C82]/30"
          >
            <Heart size={12} fill="#F28C82" color="#F28C82" />
            <span className="text-[12px] font-semibold text-[#F28C82]">{t('babyNames.favourites')}</span>
            {savedIds.size > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#F28C82] text-white text-[10px] font-bold">
                {savedIds.size}
              </span>
            )}
          </button>
        </div>

        {/* Search bar */}
        <div className="bg-white rounded-full px-4 py-2.5 flex items-center gap-2 shadow-[0_2px_4px_rgba(0,0,0,0.07)]">
          <Search size={14} color="rgba(74,44,42,0.4)" />
          <input
            type="text"
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            placeholder={t('babyNames.searchPlaceholder')}
            aria-label={t('babyNames.searchPlaceholder')}
            className="flex-1 bg-transparent outline-none text-[14px] text-[#4A2C2A] placeholder:text-[#4A2C2A]/40"
          />
          {searchText && (
            <button type="button" onClick={() => setSearchText('')} aria-label="Clear">
              <X size={14} color="rgba(74,44,42,0.4)" />
            </button>
          )}
        </div>

        {/* Total + list */}
        {browseLoading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
          </div>
        ) : browseNames.length === 0 ? (
          <div className="flex flex-col items-center py-12 gap-2">
            <span className="text-[44px]">💫</span>
            <p className="text-[14px] text-[#4A2C2A]/50">{t('babyNames.noNamesFound')}</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-[0_2px_6px_rgba(0,0,0,0.05)] overflow-hidden">
            {browseNames.map((name, i) => (
              <div key={name.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5E5DD]' : ''}`}>
                <button
                  type="button"
                  onClick={() => setSelectedWizardName(name)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left active:opacity-70"
                >
                  {/* eslint-disable-next-line react/forbid-dom-props -- gender dot */}
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: genderDotColor(name.gender) }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold text-[#4A2C2A]">{name.name}</p>
                    {name.meaning && (
                      <p className="text-[12px] text-[#4A2C2A]/55 truncate">{name.meaning}</p>
                    )}
                    <div className="flex items-center gap-1.5 text-[11px] text-[#4A2C2A]/40">
                      {name.origin && <span>{name.origin}</span>}
                      {name.country && name.country !== name.origin && (
                        <><span>·</span><span>{name.country}</span></>
                      )}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleFavourite(name)}
                  aria-label={savedIds.has(name.id) ? t('babyNames.savedToFavourites') : t('babyNames.saveToFavourites')}
                  className="p-1 active:scale-90"
                >
                  <Heart
                    size={18}
                    fill={savedIds.has(name.id) ? '#F28C82' : 'none'}
                    color={savedIds.has(name.id) ? '#F28C82' : 'rgba(74,44,42,0.3)'}
                  />
                </button>
              </div>
            ))}

            {browseNames.length < browseTotal && (
              <button
                type="button"
                onClick={() => loadBrowse(false)}
                disabled={browseLoadingMore}
                className="w-full py-3 border-t border-[#F5E5DD] text-[#F28C82] font-bold text-[13px] active:opacity-70 disabled:opacity-50"
              >
                {browseLoadingMore ? '…' : t('babyNames.loadMoreNames')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Sheets / Modal ─────────────────────────────────────────────── */}
      <FilterPickerSheet
        isOpen={activeDropdown !== null}
        title={activeDropdown === 'country' ? t('babyNames.country')
             : activeDropdown === 'origin'  ? t('babyNames.origin')
             :                                 t('babyNames.meaning')}
        allLabel={activeDropdown === 'country' ? t('babyNames.allCountries')
                : activeDropdown === 'origin'  ? t('babyNames.allOrigins')
                :                                 t('babyNames.allMeanings')}
        searchPrompt={activeDropdown === 'country' ? t('babyNames.searchCountries')
                    : activeDropdown === 'origin'  ? t('babyNames.searchOrigins')
                    :                                 t('babyNames.searchMeanings')}
        doneLabel={t('babyNames.done')}
        options={activeDropdown === 'country' ? availableCountries
              : activeDropdown === 'origin'  ? availableOrigins
              :                                 availableMeanings}
        selected={activeDropdown === 'country' ? countryFilter
                : activeDropdown === 'origin'  ? originFilter
                :                                 meaningFilter}
        onSelect={(val) => {
          if (activeDropdown === 'country') {
            setCountryFilter(val);
            if (val) cascadeOnCountryChange(val);
          } else if (activeDropdown === 'origin') {
            setOriginFilter(val);
            if (val) cascadeOnOriginChange(val);
          } else if (activeDropdown === 'meaning') {
            setMeaningFilter(val);
          }
        }}
        onClose={() => setActiveDropdown(null)}
      />

      <CubeGeneratorModal
        isOpen={showCubeModal}
        isGenerating={isGenerating}
        result={currentName}
        isSaved={currentName ? savedIds.has(currentName.id) : false}
        cubeGradient={cubeGradient(currentName?.gender)}
        genderIcon={genderIconFor(currentName?.gender)}
        onViewDetails={() => {
          setShowCubeModal(false);
          setTimeout(() => setSelectedWizardName(currentName), 300);
        }}
        onToggleFavourite={() => { if (currentName) toggleFavourite(currentName); }}
        onReRoll={generateName}
        onClose={() => setShowCubeModal(false)}
        t={t}
      />

      <BabyNameWizardSheet
        name={selectedWizardName}
        isSaved={selectedWizardName ? savedIds.has(selectedWizardName.id) : false}
        onToggleFavourite={() => { if (selectedWizardName) toggleFavourite(selectedWizardName); }}
        onClose={() => setSelectedWizardName(null)}
        t={t}
      />

      {showFavouritesPanel && (
        <FavouritesPanel
          savedNames={savedNameEntries}
          onClose={() => setShowFavouritesPanel(false)}
          onOpenWizard={(n) => { setShowFavouritesPanel(false); setTimeout(() => setSelectedWizardName(n), 250); }}
          onToggleFavourite={toggleFavourite}
          t={t}
        />
      )}
    </div>
  );
}

// ── Dropdown trigger (Country / Origin / Meaning) ────────────────────────
function DropdownTrigger({ icon, label, placeholder, selected, onClick, onClear }: {
  icon: string; label: string; placeholder: string; selected: string;
  onClick: () => void; onClear: () => void;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold text-[#4A2C2A]/45 mb-1.5">{icon} {label}</p>
      <button
        type="button"
        onClick={onClick}
        className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border-[1.5px] shadow-[0_1px_3px_rgba(0,0,0,0.05)] ${
          selected ? 'border-[#F28C82]/50' : 'border-[#F5E5DD]'
        }`}
      >
        <span className={`flex-1 text-left text-[13px] ${selected ? 'text-[#4A2C2A]' : 'text-[#4A2C2A]/50'}`}>
          {selected || placeholder}
        </span>
        {selected && (
          <span
            role="button" tabIndex={0} aria-label="Clear"
            onClick={e => { e.stopPropagation(); onClear(); }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); onClear(); } }}
            className="cursor-pointer"
          >
            <X size={13} color="rgba(74,44,42,0.3)" />
          </span>
        )}
        <ChevronDown size={12} strokeWidth={2.2} color="rgba(74,44,42,0.4)" />
      </button>
    </div>
  );
}

function LetterChip({ label, value, current, onSelect }: {
  label: string; value: string; current: string; onSelect: (v: string) => void;
}) {
  const active = current === value;
  return (
    <button
      type="button"
      onClick={() => onSelect(value)}
      className={`flex-shrink-0 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border ${
        active
          ? 'bg-[#F28C82]/15 text-[#4A2C2A] border-[#F28C82]/50'
          : 'bg-[#F5E5DD]/50 text-[#4A2C2A]/70 border-transparent'
      }`}
    >
      {label}
    </button>
  );
}

// ── Favourites panel ────────────────────────────────────────────────────
function FavouritesPanel({ savedNames, onClose, onOpenWizard, onToggleFavourite, t }: {
  savedNames: BabyNameEntry[];
  onClose: () => void;
  onOpenWizard: (n: BabyNameEntry) => void;
  onToggleFavourite: (n: BabyNameEntry) => void;
  t: (k: string, vars?: Record<string, string>) => string;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] modal-overlay flex items-end justify-center" onClick={onClose}>
      <div
        className="bg-[#F5E5DD]/30 w-full sm:max-w-[520px] rounded-t-3xl flex flex-col"
        // eslint-disable-next-line react/forbid-dom-props -- dynamic viewport
        style={{ maxHeight: '90dvh' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2 pb-1">
          <div className="w-9 h-1 rounded-full bg-[#4A2C2A]/20" />
        </div>
        <div className="bg-white px-5 py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[16px] font-bold text-[#4A2C2A]">❤️ {t('babyNames.favouriteNames')}</p>
            <p className="text-[11px] text-[#4A2C2A]/45">
              {t('babyNames.nSaved', { n: String(savedNames.length) })}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('common.close')}>
            <X size={20} color="rgba(74,44,42,0.25)" />
          </button>
        </div>

        <div
          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3"
          // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {savedNames.length === 0 ? (
            <div className="flex flex-col items-center py-12 gap-2">
              <span className="text-[52px]">💫</span>
              <p className="text-[14px] text-[#4A2C2A]/50">{t('babyNames.noFavsYet')}</p>
              <p className="text-[12px] text-[#4A2C2A]/35 text-center">{t('babyNames.tapHeartSave')}</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-[0_2px_6px_rgba(0,0,0,0.05)] overflow-hidden">
              {savedNames.map((name, i) => (
                <div key={name.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5E5DD]' : ''}`}>
                  <button
                    type="button"
                    onClick={() => onOpenWizard(name)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left active:opacity-70"
                  >
                    {/* eslint-disable-next-line react/forbid-dom-props -- gender dot */}
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: genderDotColor(name.gender) }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-semibold text-[#4A2C2A]">{name.name}</p>
                      {name.meaning && <p className="text-[12px] text-[#4A2C2A]/55 truncate">{name.meaning}</p>}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavourite(name)}
                    aria-label={t('babyNames.savedToFavourites')}
                    className="p-1 active:scale-90"
                  >
                    <Heart size={18} fill="#F28C82" color="#F28C82" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
