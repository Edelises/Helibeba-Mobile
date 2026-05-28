'use client';

// FAQPage — mirrors FAQView.swift exactly.
// 8 categories, ~52 questions. All content from translation keys (faq.questions.*).
// Category filter pills at top, expandable Q&A accordion.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronDown, ChevronUp, Mail } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

// 8 categories matching iOS FAQView
type FaqCategory = 'all' | 'general' | 'account' | 'features' | 'premium' | 'privacy' | 'technical' | 'support' | 'additional';

// All question keys matching iOS faq.questions structure
const FAQ_DATA: { category: Exclude<FaqCategory, 'all'>; key: string }[] = [
  // General
  { category: 'general',    key: 'whatIsHeliBeba' },
  { category: 'general',    key: 'isHeliBeba Free' },
  { category: 'general',    key: 'whatLanguages' },
  // Account
  { category: 'account',    key: 'needAccount' },
  { category: 'account',    key: 'howToRegister' },
  { category: 'account',    key: 'noConfirmationEmail' },
  { category: 'account',    key: 'resetPassword' },
  { category: 'account',    key: 'changeEmail' },
  { category: 'account',    key: 'deleteAccount' },
  // Features
  { category: 'features',   key: 'whatFeatures' },
  { category: 'features',   key: 'babyDevAccuracy' },
  { category: 'features',   key: 'whatIsMamaList' },
  { category: 'features',   key: 'whatAreDailyActivities' },
  { category: 'features',   key: 'whatIsBebaSquad' },
  { category: 'features',   key: 'howBabyNames' },
  { category: 'features',   key: 'whatIsQuickAdd' },
  { category: 'features',   key: 'whatIsShareMyJourney' },
  { category: 'features',   key: 'whatIsHeliBebaLog' },
  { category: 'features',   key: 'whatIsContractionTracker' },
  { category: 'features',   key: 'whatIsMeTime' },
  { category: 'features',   key: 'whatIsTodaysToDo' },
  { category: 'features',   key: 'whatIsGlowPath' },
  { category: 'features',   key: 'whatIsSweetDreams' },
  { category: 'features',   key: 'whatIsGrowthChart' },
  { category: 'features',   key: 'whatIsBabyInsights' },
  { category: 'features',   key: 'whatIsGuestEvents' },
  // Premium
  { category: 'premium',    key: 'whatInPremium' },
  { category: 'premium',    key: 'premiumCost' },
  { category: 'premium',    key: 'howToUpgrade' },
  { category: 'premium',    key: 'canCancelPremium' },
  { category: 'premium',    key: 'refundPremium' },
  { category: 'premium',    key: 'dataAfterCancel' },
  { category: 'premium',    key: 'howShareMyJourney' },
  // Privacy
  { category: 'privacy',    key: 'dataStorage' },
  { category: 'privacy',    key: 'dataSecure' },
  { category: 'privacy',    key: 'sellData' },
  { category: 'privacy',    key: 'deleteAccountData' },
  // Technical
  { category: 'technical',  key: 'appNotLoading' },
  { category: 'technical',  key: 'wrongPregnancyWeek' },
  { category: 'technical',  key: 'lostData' },
  { category: 'technical',  key: 'appRunSlow' },
  // Support
  { category: 'support',    key: 'contactSupport' },
  { category: 'support',    key: 'reportBug' },
  { category: 'support',    key: 'suggestFeatures' },
  { category: 'support',    key: 'multilingualSupport' },
  // Additional
  { category: 'additional', key: 'isMedicalDevice' },
  { category: 'additional', key: 'medicalEmergency' },
  { category: 'additional', key: 'planningPregnancy' },
  { category: 'additional', key: 'offlineMode' },
  { category: 'additional', key: 'multiplePregnancies' },
  { category: 'additional', key: 'platformsAvailable' },
  { category: 'additional', key: 'changeLanguage' },
];

// Category pill metadata (emojis match iOS)
const CATEGORIES: { id: FaqCategory; emoji: string }[] = [
  { id: 'all',        emoji: '📋' },
  { id: 'general',    emoji: '❓' },
  { id: 'account',    emoji: '👤' },
  { id: 'features',   emoji: '⭐' },
  { id: 'premium',    emoji: '👑' },
  { id: 'privacy',    emoji: '🔒' },
  { id: 'technical',  emoji: '🔧' },
  { id: 'support',    emoji: '💬' },
  { id: 'additional', emoji: '➕' },
];

// Strip HTML tags for clean rendering
function stripHtml(html: string): string {
  return html
    .replace(/<strong>(.*?)<\/strong>/g, '$1')
    .replace(/<em>(.*?)<\/em>/g, '$1')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<li>/g, '\n• ')
    .replace(/<\/li>/g, '')
    .replace(/<\/?(?:ul|ol|p)>/g, '\n')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export default function FAQPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [activeCategory, setActiveCategory] = useState<FaqCategory>('all');
  const [openKey, setOpenKey] = useState<string | null>(null);

  const visible = activeCategory === 'all'
    ? FAQ_DATA
    : FAQ_DATA.filter(q => q.category === activeCategory);

  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      {/* Header */}
      <div className="flex items-center px-4 py-3 border-b border-[#F5E5DD]">
        <button type="button" onClick={() => router.back()} className="flex items-center gap-1 text-[#F28C82] py-1">
          <ChevronLeft size={20} strokeWidth={2.5} />
          <span className="text-sm font-medium">{t('common.back')}</span>
        </button>
        <div className="flex-1 text-center -ml-10">
          <h1 className="text-base font-bold text-[#4A2C2A]">{t('faq.title')}</h1>
          <p className="text-xs text-[#4A2C2A]/50">{t('faq.subtitle')}</p>
        </div>
      </div>

      {/* Category filter pills */}
      <div className="flex gap-2 px-4 py-3 overflow-x-auto scrollbar-none flex-shrink-0">
        {CATEGORIES.map(({ id, emoji }) => {
          const label = t(`faq.categories.${id}`);
          const isActive = activeCategory === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => { setActiveCategory(id); setOpenKey(null); }}
              className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all active:scale-95 ${
                isActive ? 'bg-[#F28C82] text-white shadow-sm' : 'bg-white text-[#4A2C2A]/60 shadow-sm'
              }`}
            >
              <span>{emoji}</span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Q&A accordion list */}
      <div className="flex-1 page-scroll px-4 space-y-2 pb-4">
        {visible.map(({ category, key }) => {
          const question = t(`faq.questions.${category}.${key}.question`);
          const answer   = t(`faq.questions.${category}.${key}.answer`);
          const uid = `${category}.${key}`;
          const isOpen = openKey === uid;

          // Skip if translation missing (returns key itself)
          if (!question || question === `faq.questions.${category}.${key}.question`) return null;

          return (
            <div key={uid} className="bg-white rounded-2xl overflow-hidden shadow-sm">
              <button
                type="button"
                onClick={() => setOpenKey(isOpen ? null : uid)}
                className="w-full flex items-start justify-between px-4 py-3 active:bg-[#F5E5DD]/30 gap-2"
              >
                <span className="flex-1 text-left text-sm font-semibold text-[#4A2C2A] leading-snug">
                  {question}
                </span>
                {isOpen
                  ? <ChevronUp size={16} color="#F28C82" className="flex-shrink-0 mt-0.5" />
                  : <ChevronDown size={16} color="#4A2C2A" className="flex-shrink-0 mt-0.5 opacity-40" />
                }
              </button>
              {isOpen && (
                <div className="px-4 pb-4 border-t border-[#F5E5DD]">
                  <p className="text-xs text-[#4A2C2A]/70 leading-relaxed pt-3 whitespace-pre-line">
                    {stripHtml(answer || '')}
                  </p>
                </div>
              )}
            </div>
          );
        })}

        {/* Support footer — matches iOS contactSupport section */}
        <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-col items-center gap-3 mt-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F28C82]/10 flex items-center justify-center">
            <Mail size={24} color="#F28C82" />
          </div>
          <h3 className="text-base font-bold text-[#4A2C2A] text-center">{t('faq.contactSupport.title')}</h3>
          <p className="text-xs text-[#4A2C2A]/60 text-center">{t('faq.contactSupport.description')}</p>
          <p className="text-xs text-[#4A2C2A]/40 text-center">{t('faq.contactSupport.responseTime')}</p>
          <a
            href="mailto:helibebainfo@gmail.com"
            className="w-full py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm text-center active:scale-95 transition-transform"
          >
            {t('faq.contactSupport.emailButton')}
          </a>
        </div>

        {/* Footer version info */}
        <p className="text-center text-xs text-[#4A2C2A]/30 py-2">
          {t('faq.footer')}
        </p>

        <div className="h-4" />
      </div>
    </div>
  );
}
