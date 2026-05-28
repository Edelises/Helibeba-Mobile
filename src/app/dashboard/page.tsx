'use client';

// DashboardPage — mirrors iOS DashboardView.swift exactly.
//
// LAYOUT (top-down, matches iOS):
//   1. TOP TOOLBAR (right side): small 34pt profile avatar → /profile, Share Journey, Sign Out, plus Bell on left
//   2. HEADER CARD (white): greeting + 64pt fruit-in-circle + pregnancy progress bar + 3 stat cells
//   3. THREE SECTIONS, each: sectionHeader (emoji 20pt + title + subtitle + "(2 of N)" + "View All" toggle)
//                            cardGrid (2-column LazyVGrid with AppSpacing.md = 12pt gap)
//                            cards default to .prefix(2) — toggle expands to full list
//   4. FeatureCardView style: bgColor-tinted background, 48x48 icon circle in color/15, title in card.color,
//      subtitle in brown/55, premium ⭐ badge top-right, lock overlay when premium-locked or guest-locked.
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell, LogOut, CalendarPlus, ChevronRight, ChevronUp, ChevronDown,
  CheckSquare, Coffee, Calendar, Activity, Sparkles, Plus, Search, Users,
  Baby, BookOpen, Heart, Moon, Lock, Globe, UsersRound,
} from 'lucide-react';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/lib/supabase';
import FruitFloat from '@/components/beba/FruitFloat';

// ── Feature card shape — matches iOS DashboardFeatureCard ─────────────────────
interface FeatureCard {
  id: string;
  title: string;       // resolved translated title
  Icon: React.ElementType;
  color: string;       // accent for icon container + title
  bgColor: string;     // card background tint (e.g. coral → #FFF5F5)
  premium: boolean;
  description: string; // dynamic subtitle from stats
  tab: string;
  subtab?: string;
  adminOnly?: boolean;
}

// ── Stats — mirrors iOS Stats struct (8 counters from Supabase) ───────────────
interface Stats {
  checklistCompleted: number;
  checklistTotal: number;
  meTimeFavs: number;
  todoCompleted: number;
  contractions: number;
  quickAddItems: number;
  logEntries: number;
  savedNames: number;
  sweetDreamsFavs: number;
}

const EMPTY_STATS: Stats = {
  checklistCompleted: 0, checklistTotal: 0, meTimeFavs: 0, todoCompleted: 0,
  contractions: 0, quickAddItems: 0, logEntries: 0, savedNames: 0, sweetDreamsFavs: 0,
};

// Language CODE → FULL English name (mama_list_essentials.Language uses full name)
const LANG_FULL: Record<string, string> = {
  en: 'English', es: 'Spanish', fr: 'French',  de: 'German',
  pt: 'Portuguese', zh: 'Chinese', ja: 'Japanese', ko: 'Korean',
  ar: 'Arabic', hi: 'Hindi', ur: 'Urdu', ru: 'Russian',
  ro: 'Romanian', sw: 'Swahili',
};

// ── Pregnancy helpers ─────────────────────────────────────────────────────────
function calcWeek(dueDate: string): number {
  if (!dueDate) return 0;
  const due = new Date(dueDate);
  const today = new Date();
  const daysLeft = Math.round((due.getTime() - today.getTime()) / 86400000);
  return Math.max(0, Math.min(40, 40 - Math.round(daysLeft / 7)));
}

function trimesterLabel(week: number, t: (k: string) => string): string {
  if (week <= 13) return t('dashboard.firstTrimester');
  if (week <= 26) return t('dashboard.secondTrimester');
  return t('dashboard.thirdTrimester');
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, logout, endGuestSession, guest } = useUser();
  const { language, setLanguage, t } = useLanguage();

  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  // iOS uses 3 independent showAll bindings — NOT a single openSection.
  const [showAllMama,  setShowAllMama]  = useState(false);
  const [showAllBeba,  setShowAllBeba]  = useState(false);
  const [showAllSquad, setShowAllSquad] = useState(false);

  const isAdmin = user?.role === 'admin' || user?.role === 'master_admin';
  const isMasterAdmin = user?.role === 'master_admin';
  const isPremium = user?.isPremium || isAdmin;
  const week = calcWeek(user?.dueDate || '');
  const weeksLeft = Math.max(0, 40 - week);
  const progressPct = user?.dueDate ? Math.min(100, (week / 40) * 100) : 0;

  // Guest-display name → guest > firstName > email-prefix > t('dashboard.mama')
  const displayName = guest?.name
    || user?.firstName
    || user?.email?.split('@')[0]
    || t('dashboard.mama');
  // Sanitised initial — must be a single A–Z character; defaults to 'M' (Mama) if
  // displayName resolves to something non-alpha or an unresolved translation key.
  const rawInitial = (displayName || '').trim().charAt(0).toUpperCase();
  const initial = /^[A-Z]$/.test(rawInitial) ? rawInitial : 'M';

  // Track whether the avatar image failed to load, so we can fall back to the initial.
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const showAvatarImage = !!user?.avatarUrl && !avatarLoadFailed;

  // Inline language picker sheet (iOS pattern — LanguageMenuButton.swift opens
  // a .sheet, not a navigation). State lives here on the dashboard.
  const [showLanguageSheet, setShowLanguageSheet] = useState(false);

  // ── Stats fetch — 8 parallel queries matching iOS loadStats() ──
  const fetchStats = useCallback(async () => {
    if (!user?.id || !user.isRegistered) return;
    const uid = user.id;
    const langName = LANG_FULL[language] ?? 'English';

    const [
      checklistDone, checklistRows, meTime, todo, contractions,
      quickAdd, log, names, sweetDreams,
    ] = await Promise.all([
      supabase.from('mama_list_progress').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('is_completed', true),
      // Total checklist items = sum of Quantity from mama_list_essentials for current language
      supabase.from('mama_list_essentials').select('"Quantity"').eq('Language', langName),
      supabase.from('user_favorites').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('item_type', 'me_time'),
      supabase.from('user_daily_task_progress').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('is_completed', true),
      supabase.from('contractions').select('id', { count: 'exact', head: true }).eq('user_id', uid),
      supabase.from('quick_add_items').select('id', { count: 'exact', head: true }).eq('user_id', uid),
      supabase.from('helibeba_log').select('id', { count: 'exact', head: true }).eq('user_id', uid),
      supabase.from('user_favorite_baby_names').select('id', { count: 'exact', head: true }).eq('user_id', uid),
      supabase.from('user_favorites').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('item_type', 'sweet_dreams'),
    ]);

    // Sum quantities from mama_list_essentials (matches web/iOS exactly)
    const qtyRows = (checklistRows.data as unknown as { Quantity: number | null }[] | null) ?? [];
    const checklistTotal = qtyRows.reduce((sum, r) => sum + Math.max(r.Quantity ?? 1, 1), 0);

    setStats({
      checklistCompleted: checklistDone.count || 0,
      checklistTotal,
      meTimeFavs:         meTime.count       || 0,
      todoCompleted:      todo.count         || 0,
      contractions:       contractions.count || 0,
      quickAddItems:      quickAdd.count     || 0,
      logEntries:         log.count          || 0,
      savedNames:         names.count        || 0,
      sweetDreamsFavs:    sweetDreams.count  || 0,
    });
  }, [user?.id, user?.isRegistered, language]);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  // ── Translation helper — fills BOTH {{var}} and {var} placeholders ─────────
  // (translation files mix double-brace and single-brace conventions.)
  const tv = useCallback(
    (key: string, vars: Record<string, string | number> = {}): string => {
      let s = t(key);
      for (const [k, v] of Object.entries(vars)) {
        s = s.replace(`{{${k}}}`, String(v)).replace(`{${k}}`, String(v));
      }
      return s;
    },
    [t],
  );

  // ── First-visit flag (localStorage) — mirrors iOS isFirstDashboardVisit ──
  // Once any user reaches the dashboard, we flip to "returning" so the next visit
  // uses the *Back greetings instead of *First.
  const [isFirstVisit, setIsFirstVisit] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const KEY = 'helibeba_dashboard_visited';
    const visited = localStorage.getItem(KEY) === 'true';
    setIsFirstVisit(!visited);
    if (!visited) localStorage.setItem(KEY, 'true');
  }, []);

  // ── iOS-matching greeting (DashboardView.swift:863-935).
  // Branches on: guest vs registered → relationship → first-visit/returning → has-name.
  const greetingMessage = (() => {
    // Guest session branch
    if (guest) {
      const rel = guest.relationshipType || 'friend';
      const owner = guest.ownerData?.firstName || t('dashboard.mama');
      const name = guest.name || '';
      const hasName = name.trim().length > 0;
      const back = !isFirstVisit;

      const keyMap: Record<string, string> = back
        ? (hasName
            ? { partner: 'dashboard.guestPartnerBackName', family: 'dashboard.guestFamilyBackName', friend: 'dashboard.guestFriendBackName' }
            : { partner: 'dashboard.guestPartnerBack',     family: 'dashboard.guestFamilyBack',     friend: 'dashboard.guestFriendBack'     })
        : (hasName
            ? { partner: 'dashboard.guestPartnerFirstName', family: 'dashboard.guestFamilyFirstName', friend: 'dashboard.guestFriendFirstName' }
            : { partner: 'dashboard.guestPartnerFirst',     family: 'dashboard.guestFamilyFirst',     friend: 'dashboard.guestFriendFirst'     });

      return tv(keyMap[rel] || keyMap.friend, { name, owner });
    }

    // Registered/non-registered branch
    const name = user?.firstName || '';
    const hasName = name.trim().length > 0;
    const isNonReg = !user?.isRegistered;
    const isPrem = user?.isPremium || user?.role === 'admin' || user?.role === 'master_admin';

    if (isFirstVisit) {
      if (isNonReg || !hasName) return t('dashboard.greetingNonRegFirst');
      if (isPrem) return tv('dashboard.greetingPremiumFirst', { name });
      return tv('dashboard.greetingFreeFirst', { name });
    }
    if (isNonReg || !hasName) return t('dashboard.greetingNonRegBack');
    if (isPrem) return tv('dashboard.greetingPremiumBack', { name });
    return tv('dashboard.greetingFreeBack', { name });
  })();

  // ── Mama List cards (8 — Product Finder filtered out for non-master admins) ──
  const mamaListCards: FeatureCard[] = ([
    {
      id: 'checklist', title: t('dashboard.checklist'), Icon: CheckSquare,
      color: '#F28C82', bgColor: '#FFF5F5', premium: false,
      description: stats.checklistTotal > 0
        ? tv('dashboard.descItemsDone', { n: stats.checklistCompleted, total: stats.checklistTotal })
        : t('dashboard.descTrackEssentials'),
      tab: '/mama-list', subtab: 'checklist',
    },
    {
      id: 'metime', title: t('dashboard.meTime'), Icon: Coffee,
      color: '#F5A623', bgColor: '#FFFBF0', premium: true,
      description: stats.meTimeFavs > 0
        ? tv('dashboard.descFavSaved', { n: stats.meTimeFavs })
        : t('dashboard.descRelaxSounds'),
      tab: '/mama-list', subtab: 'me-time',
    },
    {
      id: 'todo', title: t('dashboard.todaysToDo'), Icon: Calendar,
      color: '#5B8DEF', bgColor: '#F0F5FF', premium: false,
      description: stats.todoCompleted > 0
        ? tv('dashboard.descTasksComplete', { n: stats.todoCompleted })
        : t('dashboard.descPlanTasks'),
      tab: '/mama-list', subtab: 'todo',
    },
    {
      id: 'contractions', title: t('dashboard.contractions'), Icon: Activity,
      color: '#9B72CF', bgColor: '#F7F0FF', premium: false,
      description: stats.contractions > 0
        ? tv('dashboard.descContractionsLogged', { n: stats.contractions })
        : t('dashboard.descTrackContractions'),
      tab: '/mama-list', subtab: 'contractions',
    },
    {
      id: 'glowpath', title: t('dashSummary.glowPath'), Icon: Sparkles,
      color: '#4CAF7D', bgColor: '#F0FAF5', premium: true,
      description: t('dashboard.descBabyMilestones'),
      tab: '/mama-list', subtab: 'glow-path',
    },
    {
      id: 'quickadd', title: t('dashboard.quickAdd'), Icon: Plus,
      color: '#26C6DA', bgColor: '#F0FBFC', premium: false,
      description: stats.quickAddItems > 0
        ? tv('dashboard.descItemsAdded', { n: stats.quickAddItems })
        : t('dashboard.descQuickAdd'),
      tab: '/mama-list', subtab: 'quick-add',
    },
    {
      id: 'productfinder', title: t('dashboard.productFinder'), Icon: Search,
      color: '#607D8B', bgColor: '#F5F7F8', premium: true, adminOnly: true,
      description: t('dashboard.descSearchProducts'),
      tab: '/mama-list', subtab: 'product-finder',
    },
    {
      id: 'guestevents', title: t('dashboard.guestEvents'), Icon: Users,
      color: '#9B72CF', bgColor: '#F7F0FF', premium: true,
      description: t('dashboard.descGuestActivities'),
      tab: '/mama-list', subtab: 'guest-events',
    },
  ] as FeatureCard[]).filter(c => c.id !== 'productfinder' || isMasterAdmin);

  const bebaListCards: FeatureCard[] = [
    {
      id: 'babydev', title: t('bebaList.babyDevelopment'), Icon: Baby,
      color: '#4CAF7D', bgColor: '#F0FAF5', premium: false,
      description: week > 0
        ? tv('dashboard.descWeekMilestones', { n: week })
        : t('dashboard.descWeekByWeek'),
      tab: '/beba-list', subtab: 'baby-dev',
    },
    {
      id: 'helilog', title: t('bebaList.helibebaLog'), Icon: BookOpen,
      color: '#F5A623', bgColor: '#FFFBF0', premium: true,
      description: stats.logEntries > 0
        ? tv('dashboard.descActivitiesLogged', { n: stats.logEntries })
        : t('dashboard.descLogActivities'),
      tab: '/beba-list', subtab: 'heli-log',
    },
    {
      id: 'babynames', title: t('bebaList.babyNames'), Icon: Heart,
      color: '#E07B9A', bgColor: '#FFF0F5', premium: true,
      description: stats.savedNames > 0
        ? tv('dashboard.descNamesSaved', { n: stats.savedNames })
        : t('dashboard.descExploreNames'),
      tab: '/beba-list', subtab: 'baby-names',
    },
    {
      id: 'sweetdreams', title: t('bebaList.littleDreams'), Icon: Moon,
      color: '#5B8DEF', bgColor: '#F0F5FF', premium: false,
      description: stats.sweetDreamsFavs > 0
        ? tv('dashboard.descFavSaved', { n: stats.sweetDreamsFavs })
        : t('dashboard.descSoothingBaby'),
      tab: '/beba-list', subtab: 'sweet-dreams',
    },
  ];

  const bebaSquadCards: FeatureCard[] = [
    {
      id: 'bebasquad', title: t('dashSummary.bebaCommunity'), Icon: Users,
      color: '#E07B9A', bgColor: '#FFF0F5', premium: true,
      description: t('dashboard.descBebaSquad'),
      tab: '/beba-squad',
    },
  ];

  // ── Tap routing — premium gate + admin gate + guest gate ─────────────────
  const handleCardTap = (card: FeatureCard) => {
    if (card.adminOnly && !isAdmin) return;
    if (card.premium && !isPremium && !guest) { router.push('/premium'); return; }
    const url = card.subtab ? `${card.tab}?tab=${card.subtab}` : card.tab;
    router.push(url);
  };

  // Guest-permission lock — mirrors iOS isGuestLocked + memory access matrix.
  const isGuestLocked = (id: string): boolean => {
    if (!guest) return false;
    const rel = guest.relationshipType;
    if (id === 'quickadd' || id === 'guestevents' || id === 'bebasquad') return true;
    if (id === 'metime' || id === 'glowpath' || id === 'todo')           return true;
    if (id === 'contractions') return rel !== 'partner';
    if (id === 'helilog')      return rel !== 'partner';
    if (id === 'babynames')    return rel !== 'partner';
    if (id === 'sweetdreams')  return !(rel === 'partner' || rel === 'family');
    return false;
  };

  // Premium lock — only when card.premium AND user not premium AND not in guest session.
  const isPremiumLocked = (card: FeatureCard): boolean => {
    if (!card.premium) return false;
    if (guest) return false;          // guests inherit owner's premium (matches iOS)
    if (user?.isRegistered) return !isPremium;
    return true;                       // non-registered → always locked
  };

  const handleSignOut = () => {
    if (user?.isRegistered) {
      logout();
    } else if (guest) {
      endGuestSession();
      router.replace('/');
    } else {
      router.replace('/');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      {/* ───── TOP TOOLBAR — iOS .toolbar (lines 256-314) ───── */}
      <div className="flex items-center justify-between px-3 pt-safe py-2 bg-[#FFF9E6]">
        {/* Left: bell + HeliBeba brand title (iOS shows app name next to bell) */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.push('/notifications')}
            aria-label={t('dashboard.notifications')}
            className="p-2 active:opacity-60"
          >
            <Bell size={20} color="#4A2C2A" strokeWidth={1.8} />
          </button>
          <span className="text-[17px] font-bold text-[#4A2C2A] font-rounded">HeliBeba</span>
        </div>

        {/* 4-icon cluster — matches iOS HStack(spacing: 12) on lines 256-314 */}
        <div className="flex items-center gap-3">
          {/* Small 34pt profile avatar → /profile (iOS profileAvatarButton lines 771-778) */}
          <button
            type="button"
            onClick={() => router.push('/profile')}
            aria-label={t('dashboard.openProfile')}
            className="relative w-[34px] h-[34px] rounded-full bg-[#F28C82]/15 flex items-center justify-center active:opacity-60 overflow-hidden"
          >
            {showAvatarImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user!.avatarUrl!}
                alt={t('dashboard.openProfile')}
                className="w-full h-full object-cover"
                onError={() => setAvatarLoadFailed(true)}
              />
            ) : (
              <span className="text-sm font-bold text-[#F28C82]">{initial}</span>
            )}
          </button>

          {/* Language menu button — iOS opens a SHEET (LanguageMenuButton.swift:30-49),
              not a navigation to a separate screen. We mirror that here. */}
          <button
            type="button"
            onClick={() => setShowLanguageSheet(true)}
            aria-label={t('languageSelection.title')}
            className="p-2 active:opacity-60"
          >
            <Globe size={20} color="#4A2C2A" strokeWidth={1.8} />
          </button>

          {/* Share Journey — iOS uses `person.2.fill` (two people).
              lucide UsersRound is the closest equivalent. Hidden for invited guests. */}
          {!guest && (
            <button
              type="button"
              onClick={() => router.push('/share-journey')}
              aria-label={t('dashboard.shareJourney')}
              className="p-2 active:opacity-60"
            >
              <UsersRound size={20} color="#4A2C2A" strokeWidth={1.8} />
            </button>
          )}

          <button
            type="button"
            onClick={handleSignOut}
            aria-label={t('profile.signOut')}
            className="p-2 active:opacity-60"
          >
            <LogOut size={20} color="#4A2C2A" strokeWidth={1.8} />
          </button>
        </div>
      </div>

      <div className="flex-1 page-scroll px-3 pb-6">
        {/* ───── HEADER CARD — greeting + 64pt fruit circle + progress ───── */}
        <div className="bg-white rounded-3xl p-5 shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <h1 className="text-lg font-bold text-[#4A2C2A]">
                {greetingMessage}
              </h1>
              {/* iOS dashboard does NOT have a "Baby {name} is on the way" sub-line —
                  removed to match. The fruit-in-circle is the visual cue instead. */}
            </div>

            {/* 64pt fruit-in-circle → Baby Development. Mirrors iOS
                `FruitCube3DView(...).frame(64,64).clipShape(Circle())` — size matches
                the circle so the fruit fills it naturally (NO outer scale transform). */}
            <button
              type="button"
              onClick={() => router.push('/beba-list?tab=baby-dev')}
              aria-label={t('dashboard.openBabyDev')}
              className="relative w-16 h-16 rounded-full bg-[#F28C82]/10 flex items-center justify-center overflow-hidden flex-shrink-0 active:opacity-80"
            >
              <FruitFloat week={week > 0 ? week : 1} size={56} showShadow={false} />
            </button>
          </div>

          {/* Add-due-date prompt — registered user without dueDate */}
          {week === 0 && user?.isRegistered && !guest && (
            <button
              type="button"
              onClick={() => router.push('/profile?edit=1')}
              className="mt-4 w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#F28C82]/6 active:bg-[#F28C82]/12"
            >
              <CalendarPlus size={16} color="#F28C82" />
              <div className="flex-1 text-left">
                <p className="text-xs font-semibold text-[#4A2C2A]">{t('dashboard.setupDueDate')}</p>
                <p className="text-[11px] text-[#4A2C2A]/60">{t('dashboard.setupDueDateSubtitle')}</p>
              </div>
              <ChevronRight size={12} color="#4A2C2A" className="opacity-40" />
            </button>
          )}

          {/* Pregnancy progress + 3 stat cells */}
          {week > 0 && (
            <div className="mt-4 space-y-3">
              <div className="flex justify-between text-[11px] text-[#4A2C2A]/60">
                <span>
                  {t('dashboard.weekOfTotal').replace('{{n}}', String(week)).replace('{n}', String(week))}
                  {' · '}
                  {t('dashboard.percentComplete').replace('{{p}}', String(Math.round(progressPct))).replace('{p}', String(Math.round(progressPct)))}
                </span>
              </div>
              <div className="w-full h-2 bg-[#F5E5DD] rounded-full overflow-hidden">
                {/* eslint-disable-next-line react/forbid-dom-props -- dynamic % width */}
                <div
                  className="h-full rounded-full transition-[width] duration-700 ease-out"
                  style={{ width: `${progressPct}%`, background: 'linear-gradient(to right, #F28C82, #F5CAC3)' }}
                />
              </div>
              <button
                type="button"
                onClick={() => router.push('/beba-list?tab=baby-dev')}
                className="grid grid-cols-3 gap-2 active:opacity-70"
              >
                <div className="flex flex-col items-center py-2">
                  <p className="text-sm font-bold text-[#F28C82]">{trimesterLabel(week, t)}</p>
                  <p className="text-[10px] text-[#4A2C2A]/50 mt-0.5">{t('dashboard.trimester')}</p>
                </div>
                <div className="flex flex-col items-center py-2">
                  <p className="text-sm font-bold text-[#4A2C2A]">{week}</p>
                  <p className="text-[10px] text-[#4A2C2A]/50 mt-0.5">{t('dashboard.week')}</p>
                </div>
                <div className="flex flex-col items-center py-2">
                  <p className="text-sm font-bold text-[#A5C9A4]">{weeksLeft}</p>
                  <p className="text-[10px] text-[#4A2C2A]/50 mt-0.5">{t('dashboard.weeksLeft')}</p>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* ───── THREE SECTIONS — iOS LazyVStack(spacing: lg=16) ───── */}
        <div className="mt-4 space-y-4">
          {/* MAMA LIST */}
          <SectionHeader
            emoji="🤱"
            title={t('dashboard.mamaList')}
            subtitle={t('dashboard.mamaListSubtitle')}
            showAll={showAllMama}
            total={mamaListCards.length}
            onToggle={() => setShowAllMama(v => !v)}
            t={t}
            tv={tv}
          />
          <CardGrid
            cards={showAllMama ? mamaListCards : mamaListCards.slice(0, 2)}
            onTap={handleCardTap}
            isPremiumLocked={isPremiumLocked}
            isGuestLocked={isGuestLocked}
          />

          {/* BEBA LIST */}
          <SectionHeader
            emoji="👶"
            title={t('dashSummary.bebaList')}
            subtitle={t('dashboard.bebaListSubtitle')}
            showAll={showAllBeba}
            total={bebaListCards.length}
            onToggle={() => setShowAllBeba(v => !v)}
            t={t}
            tv={tv}
          />
          <CardGrid
            cards={showAllBeba ? bebaListCards : bebaListCards.slice(0, 2)}
            onTap={handleCardTap}
            isPremiumLocked={isPremiumLocked}
            isGuestLocked={isGuestLocked}
          />

          {/* BEBA SQUAD */}
          <SectionHeader
            emoji="👯"
            title={t('dashboard.bebaSquad')}
            subtitle={t('dashboard.bebaSquadSubtitle')}
            showAll={showAllSquad}
            total={bebaSquadCards.length}
            onToggle={() => setShowAllSquad(v => !v)}
            t={t}
            tv={tv}
          />
          <CardGrid
            cards={showAllSquad ? bebaSquadCards : bebaSquadCards.slice(0, 2)}
            onTap={handleCardTap}
            isPremiumLocked={isPremiumLocked}
            isGuestLocked={isGuestLocked}
          />
        </div>

        <div className="h-2" />
      </div>

      {/* ── Language picker sheet — iOS LanguageMenuButton .sheet(.medium).
            14 languages, ordered alphabetically by code, same as splash language screen. */}
      {showLanguageSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-end justify-center"
          onClick={() => setShowLanguageSheet(false)}
        >
          <div
            className="bg-white rounded-t-3xl w-full max-h-[70vh] flex flex-col"
            onClick={e => e.stopPropagation()}
            onTouchMove={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#F5E5DD] flex items-center justify-between flex-shrink-0">
              <p className="text-[16px] font-bold text-[#4A2C2A]">{t('languageSelection.title')}</p>
              <button
                type="button"
                onClick={() => setShowLanguageSheet(false)}
                aria-label={t('common.close')}
                className="text-[14px] font-semibold text-[#F28C82] active:opacity-60"
              >
                {t('common.close')}
              </button>
            </div>
            <div
              className="flex-1 overflow-y-auto overscroll-contain px-3 py-2"
              // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {LANGUAGES.map(({ code, flag, native, english }) => {
                const isActive = language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={async () => { await setLanguage(code); setShowLanguageSheet(false); }}
                    aria-label={native}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-2xl text-left active:opacity-70 ${
                      isActive ? 'bg-[#F28C82]/10' : ''
                    }`}
                  >
                    <span className="text-[26px] leading-none">{flag}</span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[15px] font-semibold ${isActive ? 'text-[#F28C82]' : 'text-[#4A2C2A]'}`}>{native}</p>
                      <p className="text-[12px] text-[#4A2C2A]/55">{english}</p>
                    </div>
                    {isActive && <span className="text-[16px] text-[#F28C82]">✓</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 14 supported languages — order matches splash LanguageSelectionView + iOS picker.
const LANGUAGES: { code: 'en'|'es'|'fr'|'de'|'pt'|'zh'|'ja'|'ko'|'ar'|'hi'|'ur'|'ru'|'ro'|'sw'; flag: string; native: string; english: string }[] = [
  { code: 'ar', flag: '🇸🇦', native: 'العربية',         english: 'Arabic'   },
  { code: 'de', flag: '🇩🇪', native: 'Deutsch',         english: 'German'   },
  { code: 'en', flag: '🇬🇧', native: 'English',         english: 'English'  },
  { code: 'es', flag: '🇪🇸', native: 'Español',         english: 'Spanish'  },
  { code: 'fr', flag: '🇫🇷', native: 'Français',        english: 'French'   },
  { code: 'hi', flag: '🇮🇳', native: 'हिन्दी',           english: 'Hindi'    },
  { code: 'ja', flag: '🇯🇵', native: '日本語',           english: 'Japanese' },
  { code: 'ko', flag: '🇰🇷', native: '한국어',           english: 'Korean'   },
  { code: 'pt', flag: '🇵🇹', native: 'Português',       english: 'Portuguese' },
  { code: 'ro', flag: '🇷🇴', native: 'Română',          english: 'Romanian' },
  { code: 'ru', flag: '🇷🇺', native: 'Русский',         english: 'Russian'  },
  { code: 'sw', flag: '🇰🇪', native: 'Kiswahili',       english: 'Swahili'  },
  { code: 'ur', flag: '🇵🇰', native: 'اردو',            english: 'Urdu'     },
  { code: 'zh', flag: '🇨🇳', native: '中文 (简体)',      english: 'Chinese'  },
];

// ── Section header: emoji 20pt + title (titleSmall bold) + subtitle (caption brown/50)
//    + right-aligned "(N of TOTAL)" hint when collapsed + "View All / Show Less" coral toggle ──
interface SectionHeaderProps {
  emoji: string;
  title: string;
  subtitle: string;
  showAll: boolean;
  total: number;
  onToggle: () => void;
  t: (k: string) => string;
  tv: (k: string, v?: Record<string, string | number>) => string;
}

function SectionHeader({ emoji, title, subtitle, showAll, total, onToggle, t, tv }: SectionHeaderProps) {
  return (
    <div className="flex items-center gap-2 px-3 pt-2">
      <span className="text-[20px] leading-none">{emoji}</span>
      <div className="flex-1 min-w-0">
        <p className="text-[17px] font-bold text-[#4A2C2A] truncate">{title}</p>
        <p className="text-[11px] text-[#4A2C2A]/50 truncate">{subtitle}</p>
      </div>
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1 active:opacity-60"
      >
        {!showAll && total > 2 && (
          <span className="text-[10px] font-medium text-[#4A2C2A]/40">
            {tv('dashboard.nOfTotal', { n: 2, total })}
          </span>
        )}
        <span className="text-[11px] font-semibold text-[#F28C82]">
          {showAll ? t('dashboard.showLess') : t('dashboard.viewAll')}
        </span>
        {showAll
          ? <ChevronUp    size={10} color="#F28C82" strokeWidth={2.5} />
          : <ChevronRight size={10} color="#F28C82" strokeWidth={2.5} />}
      </button>
    </div>
  );
}

// ── Card grid: 2-column LazyVGrid with 12pt gap (AppSpacing.md) ──
interface CardGridProps {
  cards: FeatureCard[];
  onTap: (c: FeatureCard) => void;
  isPremiumLocked: (c: FeatureCard) => boolean;
  isGuestLocked: (id: string) => boolean;
}

function CardGrid({ cards, onTap, isPremiumLocked, isGuestLocked }: CardGridProps) {
  return (
    <div className="grid grid-cols-2 gap-3 px-1">
      {cards.map(card => (
        <FeatureCardView
          key={card.id}
          card={card}
          onTap={() => onTap(card)}
          isPremiumLocked={isPremiumLocked(card)}
          isGuestLocked={isGuestLocked(card.id)}
        />
      ))}
    </div>
  );
}

// ── FeatureCardView — iOS-exact replica ──
interface FeatureCardViewProps {
  card: FeatureCard;
  onTap: () => void;
  isPremiumLocked: boolean;
  isGuestLocked: boolean;
}

function FeatureCardView({ card, onTap, isPremiumLocked, isGuestLocked }: FeatureCardViewProps) {
  const Icon = card.Icon;
  const showLock = isPremiumLocked || isGuestLocked;

  return (
    <button
      type="button"
      onClick={onTap}
      className="relative w-full text-left rounded-2xl p-3 min-h-[130px] flex flex-col gap-2 shadow-[0_3px_8px_rgba(0,0,0,0.05)] active:scale-[0.98] transition-transform"
      // eslint-disable-next-line react/forbid-dom-props -- dynamic bgColor per card
      style={{ backgroundColor: card.bgColor }}
    >
      {/* Icon container — 48x48 rounded-xl, card.color/15 fill */}
      <div
        className="w-12 h-12 rounded-xl flex items-center justify-center"
        // eslint-disable-next-line react/forbid-dom-props -- dynamic accent color
        style={{ backgroundColor: `${card.color}26` }}
      >
        <Icon size={20} color={card.color} strokeWidth={2.2} />
      </div>

      <div className="flex-1" />

      {/* Title — text-[15px] semibold in card.color, single line */}
      <p
        className="text-[15px] font-semibold truncate"
        // eslint-disable-next-line react/forbid-dom-props -- dynamic accent color
        style={{ color: card.color }}
      >
        {card.title}
      </p>

      {/* Subtitle — text-[13px] brown/55, 2-line clamp */}
      <p className="text-[13px] text-[#4A2C2A]/55 line-clamp-2 leading-tight">
        {card.description}
      </p>

      {/* Premium ⭐ badge — top-right */}
      {card.premium && (
        <span className="absolute top-1.5 right-1.5 text-[12px]">⭐</span>
      )}

      {/* Lock overlay — coral circle with white lock icon */}
      {showLock && (
        <>
          <div className="absolute inset-0 rounded-2xl bg-black/[0.03] pointer-events-none" />
          <div
            className={`absolute right-2 w-5 h-5 rounded-full bg-[#F28C82] flex items-center justify-center ${
              isGuestLocked ? 'top-2' : 'top-7'
            }`}
          >
            <Lock size={11} color="#FFFFFF" strokeWidth={2.5} />
          </div>
        </>
      )}
    </button>
  );
}
