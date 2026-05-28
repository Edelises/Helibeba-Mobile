'use client';

// MamaListPage — mirrors MamaListView.swift
// 8 sub-tabs: Checklist, Me Time, To-Do, Contractions, GlowPath, Quick Add, Product Finder, Guest Events
// Tab is driven by ?tab= query param (synced with dashboard card navigation)
import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { CheckSquare, Coffee, Calendar, Activity, Sparkles, Plus, ShoppingCart, Users } from 'lucide-react';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/lib/supabase';

// Sub-tab components
import ChecklistTab from '@/components/mama/ChecklistTab';
import TodoTab from '@/components/mama/TodoTab';
import ContractionsTab from '@/components/mama/ContractionsTab';
import GlowPathTab from '@/components/mama/GlowPathTab';
import QuickAddTab from '@/components/mama/QuickAddTab';
import MeTimeTab from '@/components/mama/MeTimeTab';

type MamaTab = 'checklist' | 'me-time' | 'todo' | 'contractions' | 'glow-path' | 'quick-add' | 'product-finder' | 'guest-events';

interface TabDef {
  id: MamaTab;
  Icon: React.ElementType;
  labelKey: string;
  premium: boolean;       // iOS marks Me Time, GlowPath, Guest Events as premium
  adminOnly?: boolean;
}

// Tab labels mirror iOS tabDisplayName() — uses dashboard.todaysToDo (not "todo"),
// quickAdd.title, dashSummary.productFinder, dashSummary.guestEvents. Brand names
// "GlowPath" / "Quick Add" stay literal in all languages per iOS comment.
const TABS: TabDef[] = [
  { id: 'checklist',      Icon: CheckSquare, labelKey: 'dashboard.checklist',     premium: false },
  { id: 'me-time',        Icon: Coffee,      labelKey: 'mamaList.meTime',         premium: true  },
  { id: 'todo',           Icon: Calendar,    labelKey: 'dashboard.todaysToDo',    premium: false },
  { id: 'contractions',   Icon: Activity,    labelKey: 'dashboard.contractions',  premium: false },
  { id: 'glow-path',      Icon: Sparkles,    labelKey: 'dashSummary.glowPath',    premium: true  },
  { id: 'quick-add',      Icon: Plus,        labelKey: 'quickAdd.title',          premium: false },
  { id: 'product-finder', Icon: ShoppingCart,labelKey: 'dashSummary.productFinder', premium: true, adminOnly: true },
  { id: 'guest-events',   Icon: Users,       labelKey: 'dashSummary.guestEvents', premium: true  },
];

// Inner component that uses useSearchParams (must be inside Suspense)
function MamaListInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useUser();
  const { t } = useLanguage();

  const isAdmin = user?.role === 'admin' || user?.role === 'master_admin';
  const isPremium = user?.isPremium || isAdmin;

  // Active tab from ?tab= query, default to checklist
  const initialTab = (searchParams.get('tab') as MamaTab) || 'checklist';
  const [activeTab, setActiveTab] = useState<MamaTab>(initialTab);

  // Sync tab with URL query param when it changes externally
  useEffect(() => {
    const t = (searchParams.get('tab') as MamaTab) || 'checklist';
    setActiveTab(t);
  }, [searchParams]);

  const handleTabChange = (tab: TabDef) => {
    // Gate: admin-only tabs
    if (tab.adminOnly && !isAdmin) return;
    // Gate: premium tabs for non-premium users
    if (tab.premium && !isPremium && tab.id !== 'contractions') {
      router.push('/premium');
      return;
    }
    setActiveTab(tab.id);
    router.replace(`/mama-list?tab=${tab.id}`, { scroll: false });
  };

  // Visible tabs: hide product-finder from non-admins
  const visibleTabs = TABS.filter(tab => !tab.adminOnly || isAdmin);

  const renderContent = () => {
    switch (activeTab) {
      case 'checklist':      return <ChecklistTab />;
      case 'me-time':        return <MeTimeTab />;
      case 'todo':           return <TodoTab />;
      case 'contractions':   return <ContractionsTab />;
      case 'glow-path':      return <GlowPathTab />;
      case 'quick-add':      return <QuickAddTab />;
      case 'product-finder': return <ProductFinderPlaceholder />;
      case 'guest-events':   return <GuestEventsPlaceholder isPremium={isPremium} />;
      default:               return <ChecklistTab />;
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-[#FFF9E6]">
        <div className="flex-1">
          <h1 className="text-base font-bold text-[#4A2C2A]">{t('mamaList.title')}</h1>
        </div>
      </div>

      {/* Horizontal scrollable tab bar — mirrors iOS tabBar (line 531).
          Active tab is ALWAYS coral with 0.35 shadow + scale 1.05. ★ = premium, 🔑 = admin-only. */}
      <div className="flex gap-2 px-3 pb-3 overflow-x-auto scrollbar-none flex-shrink-0">
        {visibleTabs.map(tab => {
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
              {tab.premium    && <span className="text-[10px]">★</span>}
              {tab.adminOnly  && <span className="text-[10px]">🔑</span>}
            </button>
          );
        })}
      </div>

      {/* Content area */}
      <div className="flex-1 page-scroll px-4 space-y-3 py-1 pb-4">
        {renderContent()}
        <div className="h-2" />
      </div>
    </div>
  );
}

// Product Finder — admin-only placeholder (uses OSM/product search)
function ProductFinderPlaceholder() {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center py-16 gap-3">
      <ShoppingCart size={40} color="#4A2C2A" opacity={0.2} />
      <p className="text-sm font-semibold text-[#4A2C2A]">{t('dashboard.productFinder')}</p>
      <p className="text-xs text-[#4A2C2A]/40 text-center">{t('productFinder.adminFeatureDesc')}</p>
    </div>
  );
}

// ── Guest Events tab — mirrors iOS GuestEventsTabView ────────────────────
// Live feed of all activities performed by invited guests (partner, family, friends)
// against the owner's data. Reads from the `guest_activities` Supabase table.
function GuestEventsPlaceholder({ isPremium }: { isPremium: boolean }) {
  const router = useRouter();
  const { t } = useLanguage();
  const { user, guest } = useUser();
  const [activities, setActivities] = useState<GuestActivityRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Effective owner ID — invited guests see owner's events (matches iOS)
  const effectiveOwnerId = guest?.ownerId || user?.id;

  const loadActivities = useCallback(async () => {
    if (!effectiveOwnerId) { setLoading(false); return; }
    const { data } = await supabase
      .from('guest_activities')
      .select('id, owner_id, guest_name, guest_relationship, action_type, resource_type, resource_id, resource_name, description, metadata, created_at')
      .eq('owner_id', effectiveOwnerId)
      .order('created_at', { ascending: false })
      .limit(100);
    setActivities((data as GuestActivityRow[]) || []);
    setLoading(false);
  }, [effectiveOwnerId]);

  useEffect(() => { if (isPremium) loadActivities(); }, [isPremium, loadActivities]);

  // ── Premium gate ────────────────────────────────────────────────────────
  if (!isPremium) {
    return (
      <div className="flex flex-col items-center py-16 gap-4 px-4">
        <div className="w-16 h-16 rounded-2xl bg-[#A78BFA]/10 flex items-center justify-center">
          <Users size={32} color="#A78BFA" />
        </div>
        <h3 className="text-base font-bold text-[#4A2C2A]">{t('dashboard.guestEvents')}</h3>
        <p className="text-sm text-[#4A2C2A]/60 text-center">{t('guestEvents.description')}</p>
        <button type="button" onClick={() => router.push('/premium')}
          className="px-6 py-3 rounded-full bg-[#A78BFA] text-white font-semibold text-sm active:scale-95 transition-transform">
          {t('common.upgradeToPremium')}
        </button>
      </div>
    );
  }

  // ── Loading ─────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#A78BFA]/30 border-t-[#A78BFA] rounded-full animate-spin" />
      </div>
    );
  }

  // ── Empty state ─────────────────────────────────────────────────────────
  if (activities.length === 0) {
    return (
      <div className="flex flex-col items-center py-16 gap-3 px-6 text-center">
        <Users size={40} color="#A78BFA" opacity={0.4} />
        <h3 className="text-base font-bold text-[#4A2C2A]">{t('guestEvents.noActivityYet')}</h3>
        <p className="text-xs text-[#4A2C2A]/55 leading-relaxed">
          {t('guestEvents.inviteGuestsHint')}
        </p>
        <button
          type="button"
          onClick={() => router.push('/profile?section=partner')}
          className="mt-2 px-5 py-2.5 rounded-full bg-[#A78BFA] text-white text-sm font-semibold active:scale-95"
        >
          {t('dashboard.shareJourney')}
        </button>
      </div>
    );
  }

  // ── Activity feed ───────────────────────────────────────────────────────
  return (
    <div className="space-y-2">
      {activities.map(a => <GuestActivityCard key={a.id} activity={a} t={t} />)}
      <div className="h-2" />
    </div>
  );
}

// Row shape for guest_activities — matches iOS GuestActivity struct
interface GuestActivityRow {
  id: string;
  owner_id: string;
  guest_name: string;
  guest_relationship: string;
  action_type: string;
  resource_type: string | null;
  resource_id: string | null;
  resource_name: string | null;
  description: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

// Relative timestamp helper used by the activity feed — localised via notifications.* keys.
function relTime(iso: string, t: (k: string) => string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60)    return t('notifications.justNow');
  if (diff < 3600)  return `${Math.floor(diff / 60)}${t('notifications.minutesAgo')}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}${t('notifications.hoursAgo')}`;
  if (diff < 2592000) return `${Math.floor(diff / 86400)}${t('notifications.daysAgo')}`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// Map relationship → emoji + tint colour (matches iOS guest banner colours)
function relMeta(rel: string): { emoji: string; color: string; bg: string } {
  if (rel === 'partner') return { emoji: '💑', color: '#F28C82', bg: '#F28C821F' };
  if (rel === 'family')  return { emoji: '👨‍👩‍👧', color: '#9B72CF', bg: '#9B72CF1F' };
  if (rel === 'friend')  return { emoji: '👥', color: '#A5C9A4', bg: '#A5C9A41F' };
  return { emoji: '💝', color: '#A78BFA', bg: '#A78BFA1F' };
}

// Map action_type → human label key
function actionLabel(action: string, resource: string | null, t: (k: string) => string): string {
  if (action === 'completed' && resource === 'mama_list_item') return t('guestEvents.actionCompletedItem');
  if (action === 'unchecked' && resource === 'mama_list_item') return t('guestEvents.actionUncheckedItem');
  if (action === 'log_activity')                                return t('guestEvents.actionLoggedActivity');
  if (action === 'add_favorite')                                return t('guestEvents.actionFavorited');
  if (action === 'remove_favorite')                             return t('guestEvents.actionUnfavorited');
  if (action === 'start_contraction' || action === 'log_contraction') return t('guestEvents.actionContraction');
  if (action === 'task_completed')                              return t('guestEvents.actionTaskCompleted');
  return action.replace(/_/g, ' ');
}

// Single activity card in the feed (mirrors iOS activityRow exactly)
function GuestActivityCard({ activity, t }: { activity: GuestActivityRow; t: (k: string) => string }) {
  const meta = relMeta(activity.guest_relationship);
  const label = actionLabel(activity.action_type, activity.resource_type, t);

  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_6px_rgba(0,0,0,0.05)] p-3 flex items-start gap-3">
      {/* Guest avatar with relationship emoji */}
      {/* eslint-disable-next-line react/forbid-dom-props -- dynamic relationship tint */}
      <div
        className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-base"
        style={{ backgroundColor: meta.bg }}
      >
        {meta.emoji}
      </div>
      <div className="flex-1 min-w-0">
        {/* Guest name + action verb */}
        <p className="text-sm text-[#4A2C2A]">
          {/* eslint-disable-next-line react/forbid-dom-props -- relationship colour */}
          <span className="font-semibold" style={{ color: meta.color }}>
            {activity.guest_name}
          </span>
          <span className="text-[#4A2C2A]/60"> {label}</span>
        </p>
        {/* Resource name (truncated) */}
        {activity.resource_name && (
          <p className="text-xs text-[#4A2C2A]/70 mt-0.5 line-clamp-2">{activity.resource_name}</p>
        )}
        {/* Optional description */}
        {activity.description && activity.description !== activity.resource_name && (
          <p className="text-[11px] text-[#4A2C2A]/55 mt-0.5 line-clamp-2">{activity.description}</p>
        )}
        {/* Relative timestamp */}
        <p className="text-[10px] text-[#4A2C2A]/40 mt-1">{relTime(activity.created_at, t)}</p>
      </div>
    </div>
  );
}

// Main export wraps inner component in Suspense (required by Next.js for useSearchParams)
export default function MamaListPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full bg-[#FFF9E6]">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    }>
      <MamaListInner />
    </Suspense>
  );
}
