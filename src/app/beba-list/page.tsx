'use client';

// BebaListPage — mirrors BebaListView.swift
// 4 sub-tabs: Baby Development, HeliBeba Log, Baby Names, Sweet Dreams
import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Baby, BookOpen, Heart, Moon } from 'lucide-react';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

// Calculate pregnancy week from due date (same logic as Dashboard)
function calcWeek(dueDate?: string): number {
  if (!dueDate) return 0;
  const due = new Date(dueDate);
  const today = new Date();
  const daysLeft = Math.round((due.getTime() - today.getTime()) / 86400000);
  return Math.max(0, Math.min(40, 40 - Math.round(daysLeft / 7)));
}

import BabyDevTab from '@/components/beba/BabyDevTab';
import HeliLogTab from '@/components/beba/HeliLogTab';
import BabyNamesTab from '@/components/beba/BabyNamesTab';
import SweetDreamsTab from '@/components/beba/SweetDreamsTab';

type BebaTab = 'baby-dev' | 'heli-log' | 'baby-names' | 'sweet-dreams';

interface TabDef {
  id: BebaTab;
  Icon: React.ElementType;
  labelKey: string;
  premium: boolean;
}

// Tab labels mirror iOS bebaTabDisplayName() — bebaList.* keys for all four tabs.
const TABS: TabDef[] = [
  { id: 'baby-dev',     Icon: Baby,     labelKey: 'bebaList.babyDevelopment', premium: false },
  { id: 'heli-log',     Icon: BookOpen, labelKey: 'bebaList.helibebaLog',     premium: true  },
  { id: 'baby-names',   Icon: Heart,    labelKey: 'bebaList.babyNames',       premium: true  },
  { id: 'sweet-dreams', Icon: Moon,     labelKey: 'bebaList.littleDreams',    premium: false },
];

function BebaListInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useUser();
  const { t } = useLanguage();

  const isAdmin = user?.role === 'admin' || user?.role === 'master_admin';
  const isPremium = user?.isPremium || isAdmin;

  const initialTab = (searchParams.get('tab') as BebaTab) || 'baby-dev';
  const [activeTab, setActiveTab] = useState<BebaTab>(initialTab);

  useEffect(() => {
    const tab = (searchParams.get('tab') as BebaTab) || 'baby-dev';
    setActiveTab(tab);
  }, [searchParams]);

  const handleTabChange = (tab: TabDef) => {
    if (tab.premium && !isPremium) { router.push('/premium'); return; }
    setActiveTab(tab.id);
    router.replace(`/beba-list?tab=${tab.id}`, { scroll: false });
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'baby-dev':     return <BabyDevTab />;
      case 'heli-log':     return <HeliLogTab />;
      case 'baby-names':   return <BabyNamesTab />;
      case 'sweet-dreams': return <SweetDreamsTab />;
      default:             return <BabyDevTab />;
    }
  };

  const week = calcWeek(user?.dueDate);

  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#FFF9E6]/50 to-white">
      {/* Header card — iOS bebaHeader (line 241): title coral + subtitle brown/60 + 56pt week circle */}
      <div className="px-3 pt-3 pt-safe">
        <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[20px] font-bold text-[#F28C82] leading-tight">
              {user?.babyName
                ? t('bebaList.ownerJourney').replace('{{name}}', user.babyName)
                : t('bebaList.babysJourney')}
            </p>
            <p className="text-[15px] text-[#4A2C2A]/60 mt-0.5">
              {week > 0
                ? t('bebaList.weekGrowing').replace('{{n}}', String(week))
                : t('bebaList.trackJourney')}
            </p>
          </div>
          <div className="w-14 h-14 rounded-full bg-[#F28C82]/12 flex flex-col items-center justify-center flex-shrink-0">
            <span className="text-[20px] font-bold text-[#F28C82] font-rounded leading-none">{week}</span>
            <span className="text-[11px] text-[#F28C82]/80 leading-tight mt-0.5">{t('bebaList.wksShort')}</span>
          </div>
        </div>
      </div>

      {/* Tab bar — 4 pills, iOS bebaTabBar pattern: active ALWAYS coral, scale 1.05, ★ for premium */}
      <div className="flex gap-2 px-3 pb-3 overflow-x-auto scrollbar-none flex-shrink-0">
        {TABS.map(tab => {
          const Icon = tab.Icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab)}
              aria-label={t(tab.labelKey)}
              className={`flex-shrink-0 flex items-center gap-1 px-3 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap transition-all active:scale-95 ${
                isActive
                  ? 'bg-[#F28C82] text-white scale-[1.05] shadow-[0_2px_6px_rgba(242,140,130,0.35)]'
                  : 'bg-white text-[#4A2C2A] shadow-[0_2px_4px_rgba(0,0,0,0.05)]'
              }`}
            >
              <Icon size={13} color={isActive ? '#FFFFFF' : '#4A2C2A'} strokeWidth={2} />
              <span>{t(tab.labelKey)}</span>
              {tab.premium && <span className="text-[10px]">★</span>}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex-1 page-scroll px-4 space-y-3 py-1 pb-4">
        {renderContent()}
        <div className="h-2" />
      </div>
    </div>
  );
}

export default function BebaListPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full bg-[#FFF9E6]">
        <div className="w-8 h-8 border-2 border-[#34D399]/30 border-t-[#34D399] rounded-full animate-spin" />
      </div>
    }>
      <BebaListInner />
    </Suspense>
  );
}
