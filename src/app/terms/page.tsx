'use client';

// TermsView replica — mirrors TermsView.swift exactly.
// 20 collapsible sections loaded from translation keys (terms.section1_title, etc).
// Checkbox accept → /setup. Decline → back.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronUp, ChevronLeft } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

// 20 sections exactly matching iOS TermsView sections
const SECTIONS: { id: string; titleKey: string; contentKeys: string[] }[] = [
  {
    id: 's1',
    titleKey: 'terms.section1_title',
    contentKeys: [
      'terms.section1_text',
      'terms.section1_1_title',
      'terms.section1_1_header',
      'terms.section1_1_dataCollection',
      'terms.section1_1_dataUse',
      'terms.section1_1_dataStorage',
      'terms.section1_1_dataProcessing',
      'terms.section1_1_limitedSharing',
      'terms.section1_1_withdrawConsent',
      'terms.section1_2_title',
      'terms.section1_2_text',
    ],
  },
  {
    id: 's2',
    titleKey: 'terms.section2_title',
    contentKeys: [
      'terms.section2_warning',
      'terms.section2_notMedicalDevice',
      'terms.section2_text',
      'terms.section2_purposeIntro',
      'terms.section2_purpose1',
      'terms.section2_purpose2',
      'terms.section2_purpose3',
      'terms.section2_purpose4',
      'terms.section2_purpose5',
      'terms.section2_consult_title',
      'terms.section2_consult_text',
      'terms.section2_consult_list1',
      'terms.section2_consult_list2',
      'terms.section2_consult_list3',
      'terms.section2_consult_list4',
      'terms.section2_consult_list5',
      'terms.section2_never_disregard',
      'terms.section2_emergency_title',
      'terms.section2_emergency_warning',
      'terms.section2_emergency_intro',
      'terms.section2_emergency_symptom1',
      'terms.section2_emergency_symptom2',
      'terms.section2_emergency_symptom3',
      'terms.section2_emergency_symptom4',
      'terms.section2_emergency_symptom5',
      'terms.section2_emergency_symptom6',
      'terms.section2_1_title',
      'terms.section2_1_warning',
      'terms.section2_1_text',
      'terms.section2_1_list1',
      'terms.section2_1_list2',
      'terms.section2_1_list3',
      'terms.section2_1_list4',
      'terms.section2_1_list5',
      'terms.section2_1_emergency',
      'terms.section2_1_guidelines_title',
      'terms.section2_1_guidelines_list1',
      'terms.section2_1_guidelines_list2',
      'terms.section2_1_guidelines_list3',
      'terms.section2_1_guidelines_list4',
      'terms.section2_1_follow',
    ],
  },
  {
    id: 's3',
    titleKey: 'terms.section3_title',
    contentKeys: [
      'terms.section3_text',
      'terms.section3_acknowledge',
      'terms.section3_1_locationTitle',
      'terms.section3_1_locationText',
    ],
  },
  {
    id: 's4',
    titleKey: 'terms.section4_title',
    contentKeys: ['terms.section4_text', 'terms.section4_warning'],
  },
  {
    id: 's5',
    titleKey: 'terms.section5_title',
    contentKeys: [
      'terms.section5_text',
      'terms.section5_1_title',
      'terms.section5_1_header',
      'terms.section5_1_list1',
      'terms.section5_1_list2',
      'terms.section5_1_list3',
      'terms.section5_1_list4',
      'terms.section5_1_list5',
      'terms.section5_1_list6',
      'terms.section5_2_title',
      'terms.section5_2_text',
      'terms.section5_2_list1',
      'terms.section5_2_list2',
      'terms.section5_2_list3',
      'terms.section5_2_list4',
      'terms.section5_2_list5',
      'terms.section5_2_list6',
      'terms.section5_3_title',
      'terms.section5_3_text',
      'terms.section5_3_list1',
      'terms.section5_3_list2',
      'terms.section5_3_list3',
      'terms.section5_3_list4',
      'terms.section5_3_list5',
      'terms.section5_3_list6',
      'terms.section5_3_never_sell',
    ],
  },
  {
    id: 's6',
    titleKey: 'terms.section6_title',
    contentKeys: [
      'terms.section6_text',
      'terms.section6_list1',
      'terms.section6_list2',
      'terms.section6_list3',
      'terms.section6_list4',
      'terms.section6_list5',
    ],
  },
  {
    id: 's7',
    titleKey: 'terms.section7_title',
    contentKeys: [
      'terms.section7_text',
      'terms.section7_list1',
      'terms.section7_list2',
      'terms.section7_list3',
      'terms.section7_list4',
      'terms.section7_list5',
      'terms.section7_list6',
      'terms.section7_list7',
    ],
  },
  {
    id: 's8',
    titleKey: 'terms.section8_title',
    contentKeys: [
      'terms.section8_text',
      'terms.section8_list1',
      'terms.section8_list2',
      'terms.section8_list3',
      'terms.section8_list4',
      'terms.section8_list5',
      'terms.section8_list6',
    ],
  },
  {
    id: 's9',
    titleKey: 'terms.section9_title',
    contentKeys: ['terms.section9_text'],
  },
  {
    id: 's10',
    titleKey: 'terms.section10_title',
    contentKeys: [
      'terms.section10_text',
      'terms.section10_text2',
      'terms.section10_ownership_title',
      'terms.section10_ownership_text',
      'terms.section10_ownership_list1',
      'terms.section10_ownership_list2',
      'terms.section10_ownership_list3',
      'terms.section10_ownership_list4',
      'terms.section10_ownership_list5',
      'terms.section10_ugc_title',
      'terms.section10_ugc_text',
      'terms.section10_dmca_title',
      'terms.section10_dmca_text',
      'terms.section10_prohibition_text',
    ],
  },
  {
    id: 's11',
    titleKey: 'terms.section11_title',
    contentKeys: [
      'terms.section11_text',
      'terms.section11_list1',
      'terms.section11_list2',
      'terms.section11_list3',
      'terms.section11_list4',
      'terms.section11_list5',
      'terms.section11_text2',
      'terms.section11_cap_title',
      'terms.section11_cap_text',
      'terms.section11_medical_title',
      'terms.section11_medical_text',
      'terms.section11_force_title',
      'terms.section11_force_text',
    ],
  },
  {
    id: 's12',
    titleKey: 'terms.section12_title',
    contentKeys: [
      'terms.section12_text',
      'terms.section12_scenarios_title',
      'terms.section12_scenarios_text',
      'terms.section12_scenarios_list1',
      'terms.section12_scenarios_list2',
      'terms.section12_scenarios_list3',
      'terms.section12_scenarios_list4',
    ],
  },
  {
    id: 's13',
    titleKey: 'terms.section13_title',
    contentKeys: ['terms.section13_text'],
  },
  {
    id: 's14',
    titleKey: 'terms.section14_title',
    contentKeys: ['terms.section14_text'],
  },
  {
    id: 's15',
    titleKey: 'terms.section15_title',
    contentKeys: [
      'terms.section15_text',
      'terms.section15_grounds_title',
      'terms.section15_grounds_text',
      'terms.section15_grounds_list1',
      'terms.section15_grounds_list2',
      'terms.section15_grounds_list3',
      'terms.section15_grounds_list4',
      'terms.section15_grounds_list5',
      'terms.section15_premium_title',
      'terms.section15_premium_text',
      'terms.section15_data_title',
      'terms.section15_data_text',
      'terms.section15_appeal_title',
      'terms.section15_appeal_text',
    ],
  },
  {
    id: 's16',
    titleKey: 'terms.section16_title',
    contentKeys: [
      'terms.section16_text',
      'terms.section16_list1',
      'terms.section16_list2',
      'terms.section16_list3',
      'terms.section16_list4',
      'terms.section16_text2',
      'terms.section16_informal_title',
      'terms.section16_informal_text',
      'terms.section16_class_title',
      'terms.section16_class_text',
      'terms.section16_small_title',
      'terms.section16_small_text',
      'terms.section16_arbitration_title',
      'terms.section16_arbitration_text',
    ],
  },
  {
    id: 's17',
    titleKey: 'terms.section17_title',
    contentKeys: [
      'terms.section17_header',
      'terms.section17_list1',
      'terms.section17_list2',
      'terms.section17_list3',
      'terms.section17_list4',
      'terms.section17_list5',
    ],
  },
  {
    id: 's18',
    titleKey: 'terms.section18_title',
    contentKeys: [
      'terms.section18_1_title',
      'terms.section18_1_text',
      'terms.section18_1_list1',
      'terms.section18_1_list2',
      'terms.section18_1_list3',
      'terms.section18_1_list4',
      'terms.section18_1_list5',
      'terms.section18_2_title',
      'terms.section18_2_text',
      'terms.section18_2_list1',
      'terms.section18_2_list2',
      'terms.section18_2_list3',
      'terms.section18_2_list4',
      'terms.section18_3_title',
      'terms.section18_3_text',
    ],
  },
  {
    id: 's19',
    titleKey: 'terms.section19_title',
    contentKeys: ['terms.section19_text'],
  },
  {
    id: 's20',
    titleKey: 'terms.section20_title',
    contentKeys: [
      'terms.section20_text',
      'terms.section20_list1',
      'terms.section20_list2',
      'terms.section20_final',
    ],
  },
];

// Strip HTML tags for plain text rendering (iOS uses plain text, no HTML parser)
function stripHtml(html: string): string {
  return html
    .replace(/<strong>/g, '')
    .replace(/<\/strong>/g, '')
    .replace(/<em>/g, '')
    .replace(/<\/em>/g, '')
    .replace(/<br\/>/g, '\n')
    .replace(/<br>/g, '\n')
    .replace(/<\/?(ul|ol|li)>/g, '')
    .replace(/<\/?(ol)>/g, '')
    .trim();
}

export default function TermsPage() {
  const router = useRouter();
  const { t } = useLanguage();
  // iOS uses Set<String> so multiple sections can be expanded simultaneously
  // (matches iOS expandedSections state). First section open by default.
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['s1']));
  const [agreed, setAgreed] = useState(false);

  const lastUpdated = 'March 23, 2026';
  const allSectionIds = SECTIONS.map(s => s.id);

  const toggleSection = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  return (
    <div className="splash-bg flex flex-col h-full">
      {/* Header — iOS chevron-left + "Back" semibold brown */}
      <div className="flex items-center px-3 pt-safe pb-2 border-b border-[#F5E5DD]">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-[#4A2C2A] font-semibold py-2 active:opacity-60"
        >
          <ChevronLeft size={14} strokeWidth={2.5} />
          <span className="text-[14px]">{t('common.back')}</span>
        </button>
        <h1 className="flex-1 text-center text-[17px] font-bold text-[#4A2C2A] -ml-12 pr-3">
          {t('terms.title')}
        </h1>
      </div>

      {/* Last updated subtitle */}
      <p className="text-center text-[11px] text-[#4A2C2A]/50 py-2 border-b border-[#F5E5DD]">
        {t('terms.lastUpdated').replace('{{date}}', lastUpdated)}
      </p>

      {/* Scrollable section list with Expand/Collapse All controls */}
      <div className="flex-1 page-scroll px-4 py-3 space-y-2">
        {/* iOS Expand All / Collapse All row — right-aligned coral + brown */}
        <div className="flex justify-end items-center gap-2 pb-1">
          <button
            type="button"
            onClick={() => setExpanded(new Set(allSectionIds))}
            className="flex items-center gap-1 text-[12px] font-semibold text-[#F28C82] active:opacity-60"
          >
            <ChevronDown size={12} strokeWidth={2.5} />
            {t('terms.expandAll')}
          </button>
          <span className="text-[12px] text-[#4A2C2A]/30">|</span>
          <button
            type="button"
            onClick={() => setExpanded(new Set())}
            className="flex items-center gap-1 text-[12px] font-semibold text-[#4A2C2A]/55 active:opacity-60"
          >
            <ChevronUp size={12} strokeWidth={2.5} />
            {t('terms.collapseAll')}
          </button>
        </div>

        {SECTIONS.map(({ id, titleKey, contentKeys }) => {
          const isOpen = expanded.has(id);
          const title = t(titleKey);
          return (
            <div key={id} className="bg-white rounded-2xl overflow-hidden shadow-sm">
              <button
                type="button"
                className="w-full flex items-center justify-between px-4 py-3 active:bg-[#F5E5DD]/30"
                onClick={() => toggleSection(id)}
              >
                <span className="flex-1 text-left font-semibold text-[#4A2C2A] text-[14px] leading-snug pr-2">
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
                    // Skip keys that returned the key itself (missing) or are empty
                    if (!val || val === key) return null;
                    return (
                      <p key={key} className="text-[13px] text-[#4A2C2A]/75 leading-relaxed pt-2 whitespace-pre-line">
                        {stripHtml(val)}
                      </p>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Agreement checkbox — matches iOS checkbox */}
        <div
          className="flex items-start gap-3 bg-white rounded-2xl p-4 shadow-sm cursor-pointer active:bg-[#F5E5DD]/30"
          onClick={() => setAgreed(a => !a)}
          role="checkbox"
          aria-checked={agreed ? 'true' : 'false'}
          tabIndex={0}
          onKeyDown={e => e.key === ' ' && setAgreed(a => !a)}
        >
          <div
            className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 border-2 transition-colors ${
              agreed ? 'bg-[#F28C82] border-[#F28C82]' : 'bg-white border-[#F5E5DD]'
            }`}
          >
            {agreed && <span className="text-white text-xs font-bold">✓</span>}
          </div>
          <span className="text-sm text-[#4A2C2A] leading-relaxed">
            {t('terms.checkboxLabel')}
          </span>
        </div>

        {/* Accept / Decline buttons */}
        <button
          type="button"
          disabled={!agreed}
          onClick={() => {
            if (agreed) {
              localStorage.setItem('termsAccepted', 'true');
              router.push('/setup');
            }
          }}
          className={`w-full py-4 rounded-full font-semibold text-lg text-white transition-all ${
            agreed
              ? 'bg-[#F28C82] shadow-[0_8px_16px_rgba(242,140,130,0.45)] active:scale-95'
              : 'bg-[#F28C82]/40'
          }`}
        >
          {t('terms.acceptButton')}
        </button>

        <button
          type="button"
          onClick={() => router.back()}
          className="w-full py-3 rounded-full font-semibold text-sm text-[#4A2C2A]/50 active:opacity-60"
        >
          {t('terms.declineButton')}
        </button>

        <div className="h-4" />
      </div>
    </div>
  );
}
