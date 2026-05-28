'use client';

// LanguageSelectionView replica — mirrors iOS LanguageSelectionView.swift exactly.
// 14 languages in 2-column grid, flag + code + native name + English name.
// Tap → set language → navigate to /terms.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { useLanguage, LanguageCode } from '@/contexts/LanguageContext';

// Language list matches iOS order exactly (alphabetical by code)
const LANGUAGES: { code: LanguageCode; flag: string; native: string; english: string }[] = [
  { code: 'ar', flag: '🇸🇦', native: 'العربية',     english: 'Arabic' },
  { code: 'de', flag: '🇩🇪', native: 'Deutsch',      english: 'German' },
  { code: 'en', flag: '🇬🇧', native: 'English',      english: 'English' },
  { code: 'es', flag: '🇪🇸', native: 'Español',      english: 'Spanish' },
  { code: 'fr', flag: '🇫🇷', native: 'Français',     english: 'French' },
  { code: 'hi', flag: '🇮🇳', native: 'हिन्दी',       english: 'Hindi' },
  { code: 'ja', flag: '🇯🇵', native: '日本語',        english: 'Japanese' },
  { code: 'ko', flag: '🇰🇷', native: '한국어',        english: 'Korean' },
  { code: 'pt', flag: '🇵🇹', native: 'Português',    english: 'Portuguese' },
  { code: 'ro', flag: '🇷🇴', native: 'Română',       english: 'Romanian' },
  { code: 'ru', flag: '🇷🇺', native: 'Русский',      english: 'Russian' },
  { code: 'sw', flag: '🇰🇪', native: 'Kiswahili',   english: 'Swahili' },
  { code: 'ur', flag: '🇵🇰', native: 'اردو',         english: 'Urdu' },
  { code: 'zh', flag: '🇨🇳', native: '中文 (简体)',  english: 'Chinese' },
];

export default function LanguagePage() {
  const router = useRouter();
  const { language, setLanguage, t } = useLanguage();
  const [selected, setSelected] = useState<LanguageCode>(language);
  const [navigating, setNavigating] = useState(false);

  const handleSelect = async (code: LanguageCode) => {
    setSelected(code);
    await setLanguage(code);
    setNavigating(true);
    setTimeout(() => router.push('/terms'), 300);
  };

  return (
    <div className="splash-bg flex flex-col h-full">
      {/* Back button — iOS uses brown semibold, NOT coral. ChevronLeft size 14 weight semibold */}
      <div className="flex items-center px-3 pt-safe pb-2">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-[#4A2C2A] font-semibold py-2 active:opacity-60"
        >
          <ChevronLeft size={14} strokeWidth={2.5} />
          <span className="text-[14px]">{t('languageSelection.backToSplash')}</span>
        </button>
      </div>

      {/* Header — iOS uses VStack(spacing: 8): 48pt emoji + titleLarge title + bodyMedium brown/65 subtitle with 32px horizontal padding */}
      <div className="flex flex-col items-center gap-2 px-8 pt-2 pb-4">
        <span className="text-[48px] leading-none">🌍</span>
        <h1 className="text-[28px] font-bold text-[#4A2C2A] text-center leading-tight">
          {t('languageSelection.title')}
        </h1>
        <p className="text-[14px] text-[#4A2C2A]/65 text-center leading-snug">
          {t('languageSelection.subtitle')}
        </p>
      </div>

      {/* 2-column LazyVGrid with 12px gap (AppSpacing.md), 16px container padding */}
      <div className="flex-1 overflow-y-auto px-4 pb-8">
        <div className="grid grid-cols-2 gap-3">
          {LANGUAGES.map(({ code, flag, native, english }) => {
            const isActive = selected === code;
            return (
              <motion.button
                key={code}
                type="button"
                onClick={() => handleSelect(code)}
                disabled={navigating}
                animate={{ scale: isActive ? 1.03 : 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                className={[
                  // iOS tile: VStack(spacing: 4), padding(vertical: md=12, horizontal: sm=8), rounded-lg (16)
                  'flex flex-col items-center gap-1 py-3 px-2 rounded-2xl transition-all',
                  isActive
                    // iOS selected: coral fill, 2px coral stroke, shadow color coral/0.4 radius 10 y 4
                    ? 'bg-[#F28C82] shadow-[0_4px_10px_rgba(242,140,130,0.4)] ring-2 ring-[#F28C82]'
                    // iOS default: white fill, shadow color black/0.06 radius 6 y 2
                    : 'bg-white shadow-[0_2px_6px_rgba(0,0,0,0.06)]',
                ].join(' ')}
              >
                {/* Flag — 32pt */}
                <span className="text-[32px] leading-none">{flag}</span>
                {/* Code — 11pt bold, 1.5pt tracking, coral (white when selected) */}
                <span className={`text-[11px] font-bold tracking-[0.15em] ${isActive ? 'text-white' : 'text-[#F28C82]'}`}>
                  {code.toUpperCase()}
                </span>
                {/* Native name — bodySmall (13pt) semibold, brown */}
                <span
                  className={`text-[13px] font-semibold text-center leading-tight ${isActive ? 'text-white' : 'text-[#4A2C2A]'} ${['ar', 'ur'].includes(code) ? 'text-rtl' : 'text-ltr'}`}
                >
                  {native}
                </span>
                {/* English name — caption (11pt) brown/50 */}
                <span className={`text-[11px] ${isActive ? 'text-white/80' : 'text-[#4A2C2A]/50'}`}>
                  {english}
                </span>
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
