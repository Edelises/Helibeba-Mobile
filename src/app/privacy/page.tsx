'use client';

// PrivacyPolicyPage — mirrors PrivacyPolicyView.swift exactly.
// 8 collapsible sections loaded from privacyPolicy.* translation keys.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronDown, ChevronUp } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

// All 8 sections matching iOS PrivacyPolicyView structure
const SECTIONS: { id: string; titleKey: string; contentKeys: string[] }[] = [
  {
    id: 's1',
    titleKey: 'privacyPolicy.section1Title',
    contentKeys: [
      'privacyPolicy.section1_1Title',
      'privacyPolicy.section1_1Text',
      'privacyPolicy.section1_1List1',
      'privacyPolicy.section1_1List2',
      'privacyPolicy.section1_1List3',
      'privacyPolicy.section1_2Title',
      'privacyPolicy.section1_2Text',
      'privacyPolicy.section1_2List1',
      'privacyPolicy.section1_2List2',
      'privacyPolicy.section1_2List3',
      'privacyPolicy.section1_2List4',
      'privacyPolicy.section1_2List5',
      'privacyPolicy.section1_2List6',
      'privacyPolicy.appleComplianceTitle',
      'privacyPolicy.appleComplianceList1',
      'privacyPolicy.appleComplianceList2',
      'privacyPolicy.appleComplianceList3',
      'privacyPolicy.appleComplianceList4',
      'privacyPolicy.appleComplianceList5',
      'privacyPolicy.appleComplianceList6',
      'privacyPolicy.healthDataWarning',
    ],
  },
  {
    id: 's2',
    titleKey: 'privacyPolicy.section2Title',
    contentKeys: [
      'privacyPolicy.noAdvertisingTitle',
      'privacyPolicy.noAdvertisingText',
      'privacyPolicy.section2Text',
      'privacyPolicy.section2List1',
      'privacyPolicy.section2List2',
      'privacyPolicy.section2List3',
      'privacyPolicy.section2List4',
      'privacyPolicy.section2List5',
      'privacyPolicy.section2List6',
      'privacyPolicy.section2List7',
      'privacyPolicy.section2List8',
      'privacyPolicy.section2Footer',
    ],
  },
  {
    id: 's3',
    titleKey: 'privacyPolicy.section3Title',
    contentKeys: [
      'privacyPolicy.noSellDataTitle',
      'privacyPolicy.noSellDataText',
      'privacyPolicy.section3_1Title',
      'privacyPolicy.section3_1Text',
      'privacyPolicy.section3_1List1',
      'privacyPolicy.section3_1List2',
      'privacyPolicy.section3_1List3',
      'privacyPolicy.section3_1List4',
      'privacyPolicy.section3_1List5',
    ],
  },
  {
    id: 's4',
    titleKey: 'privacyPolicy.section4Title',
    contentKeys: [
      'privacyPolicy.section4Text',
      'privacyPolicy.section4List1',
      'privacyPolicy.section4List2',
      'privacyPolicy.section4List3',
      'privacyPolicy.section4List4',
      'privacyPolicy.section4List5',
      'privacyPolicy.section4List6',
      'privacyPolicy.section4Footer',
    ],
  },
  {
    id: 's5',
    titleKey: 'privacyPolicy.section5Title',
    contentKeys: [
      'privacyPolicy.section5Text',
      'privacyPolicy.section5_1Title',
      'privacyPolicy.section5_1List1',
      'privacyPolicy.section5_1List2',
      'privacyPolicy.section5_2Title',
      'privacyPolicy.section5_2List1',
      'privacyPolicy.section5_3Title',
      'privacyPolicy.section5_3List1',
      'privacyPolicy.section5_3List2',
      'privacyPolicy.section5_3List3',
      'privacyPolicy.section5_4Title',
      'privacyPolicy.section5_4List1',
      'privacyPolicy.section5_4List2',
      'privacyPolicy.section5_4List3',
      'privacyPolicy.section5_5Title',
      'privacyPolicy.section5_5Text',
      'privacyPolicy.section5_5List1',
      'privacyPolicy.section5_5List2',
      'privacyPolicy.section5_5List3',
      'privacyPolicy.section5_6Title',
      'privacyPolicy.section5_6Text',
      'privacyPolicy.section5_6List1',
      'privacyPolicy.section5_6List2',
      'privacyPolicy.section5_6List3',
      'privacyPolicy.section5_6List4',
    ],
  },
  {
    id: 's6',
    titleKey: 'privacyPolicy.section6Title',
    contentKeys: [
      'privacyPolicy.section6Text',
      'privacyPolicy.section6List1',
      'privacyPolicy.section6List2',
      'privacyPolicy.section6List3',
      'privacyPolicy.section6AfterDeleteTitle',
      'privacyPolicy.section6AfterDeleteList1',
      'privacyPolicy.section6AfterDeleteList2',
      'privacyPolicy.section6AfterDeleteList3',
    ],
  },
  {
    id: 's7',
    titleKey: 'privacyPolicy.section7Title',
    contentKeys: ['privacyPolicy.section7Text', 'privacyPolicy.section7Text2'],
  },
  {
    id: 's8',
    titleKey: 'privacyPolicy.section8Title',
    contentKeys: [
      'privacyPolicy.section8Text',
      'privacyPolicy.section8Email',
      'privacyPolicy.section8ResponseTime',
    ],
  },
];

// Strip HTML to plain text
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

export default function PrivacyPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [open, setOpen] = useState<string>('s1');

  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      {/* Header */}
      <div className="flex items-center px-4 py-3 border-b border-[#F5E5DD]">
        <button type="button" onClick={() => router.back()} className="flex items-center gap-1 text-[#F28C82] py-1">
          <ChevronLeft size={20} strokeWidth={2.5} />
          <span className="text-sm font-medium">{t('common.back')}</span>
        </button>
        <div className="flex-1 text-center -ml-10">
          <h1 className="text-base font-bold text-[#4A2C2A]">{t('privacyPolicy.title')}</h1>
          <p className="text-xs text-[#4A2C2A]/50">{t('privacyPolicy.subtitle')}</p>
        </div>
      </div>

      {/* Intro block */}
      <div className="px-4 py-3 border-b border-[#F5E5DD]">
        <p className="text-xs text-[#4A2C2A]/70 leading-relaxed">{t('privacyPolicy.introText')}</p>
        <p className="text-xs text-[#4A2C2A]/40 mt-1">Last Updated: March 27, 2026</p>
      </div>

      {/* 8 collapsible sections */}
      <div className="flex-1 page-scroll px-4 py-4 space-y-2">
        {SECTIONS.map(({ id, titleKey, contentKeys }) => {
          const isOpen = open === id;
          const title = t(titleKey);
          return (
            <div key={id} className="bg-white rounded-2xl overflow-hidden shadow-sm">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? '' : id)}
                className="w-full flex items-center justify-between px-4 py-3 active:bg-[#F5E5DD]/30"
              >
                <span className="flex-1 text-left font-semibold text-[#4A2C2A] text-sm leading-snug pr-2">
                  {title}
                </span>
                {isOpen
                  ? <ChevronUp size={16} color="#F28C82" className="flex-shrink-0" />
                  : <ChevronDown size={16} color="#4A2C2A" className="flex-shrink-0 opacity-40" />
                }
              </button>
              {isOpen && (
                <div className="px-4 pb-4 space-y-2 border-t border-[#F5E5DD]">
                  {contentKeys.map(key => {
                    const val = t(key);
                    if (!val || val === key) return null;
                    return (
                      <p key={key} className="text-xs text-[#4A2C2A]/75 leading-relaxed pt-2 whitespace-pre-line">
                        {stripHtml(val)}
                      </p>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Summary footer */}
        <div className="bg-[#F28C82]/5 rounded-2xl p-4 space-y-2">
          <p className="text-xs font-bold text-[#4A2C2A]">{t('privacyPolicy.summaryTitle')}</p>
          {(['summaryList1','summaryList2','summaryList3','summaryList4','summaryList5'] as const).map(k => {
            const val = t(`privacyPolicy.${k}`);
            if (!val || val.startsWith('privacyPolicy.')) return null;
            return <p key={k} className="text-xs text-[#4A2C2A]/70">• {stripHtml(val)}</p>;
          })}
        </div>

        {/* Contact link */}
        <div className="bg-white rounded-2xl p-4 shadow-sm flex flex-col gap-2">
          <p className="text-xs font-semibold text-[#4A2C2A]">{t('privacyPolicy.questionsTitle')}</p>
          <p className="text-xs text-[#4A2C2A]/60">{t('privacyPolicy.questionsDescription')}</p>
          <a
            href="mailto:helibebainfo@gmail.com"
            className="mt-1 text-center py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95 transition-transform"
          >
            {t('privacyPolicy.contactButton')}
          </a>
        </div>

        <div className="h-4" />
      </div>
    </div>
  );
}
