'use client';

// BottomTabs — glass tab bar, mirrors iOS MainTabView.swift
// Tab names are NEVER translated (brand identifiers).
// Active = coral #F28C82 | Inactive = brown at 60% opacity.
// Inline styles removed — colours live in globals.css tab-bar-* classes.
import { usePathname, useRouter } from 'next/navigation';
import { Home, CheckSquare, Star, Users, BarChart2, LogIn } from 'lucide-react';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

const TABS = [
  { label: 'HeliBeba',   href: '/dashboard',  Icon: Home,        roles: 'all' },
  { label: 'Mama List',  href: '/mama-list',  Icon: CheckSquare, roles: 'all' },
  { label: 'Beba List',  href: '/beba-list',  Icon: Star,        roles: 'all' },
  { label: 'Beba Squad', href: '/beba-squad', Icon: Users,       roles: 'registered' },
  { label: 'Analytics',  href: '/analytics',  Icon: BarChart2,   roles: 'admin' },
] as const;

// Pages that should NOT show the bottom tab bar (auth/onboarding/legal/payment flows)
const HIDDEN_ON = [
  '/', '/login', '/register', '/setup', '/language',
  '/terms', '/privacy', '/faq',
  '/share-journey/accept',
  '/payment/success',
];

export default function BottomTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, guest } = useUser();
  const { t } = useLanguage();

  if (HIDDEN_ON.some(p => pathname === p || pathname.startsWith(p + '/'))) return null;

  const isAdmin      = user?.role === 'admin' || user?.role === 'master_admin';
  const isRegistered = user?.isRegistered ?? false;
  const isGuest      = !!guest;
  const showSignIn   = !isRegistered && !isGuest;

  const visibleTabs = TABS.filter(tab => {
    if (tab.roles === 'admin')      return isAdmin;
    if (tab.roles === 'registered') return isRegistered || isGuest;
    return true;
  });

  return (
    // glass + hairline shadow (tab-bar-shadow) + safe-area bottom (tab-bar-padding).
    // z-30 so modals (z-[40]–z-[70]) reliably render above it. Without this, fixed
    // modals inside main-content were appearing BEHIND the tab bar.
    <nav className="fixed bottom-0 left-0 right-0 z-30 glass border-t border-white/30 tab-bar-shadow tab-bar-padding">
      <div className="flex items-end justify-around h-16">
        {visibleTabs.map(({ label, href, Icon }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/');
          return (
            <button key={href} type="button"
              onClick={() => router.push(href)}
              className="flex flex-col items-center justify-center gap-0.5 flex-1 h-full pt-2 active:opacity-70 transition-opacity">
              <Icon
                size={24}
                strokeWidth={isActive ? 2.2 : 1.6}
                color={isActive ? '#F28C82' : 'rgba(74,44,42,0.6)'}
              />
              <span className={`text-[10px] font-semibold leading-tight ${
                isActive ? 'text-[#F28C82]' : 'text-[#4A2C2A]/60'
              }`}>
                {label}
              </span>
            </button>
          );
        })}

        {showSignIn && (
          <button type="button"
            onClick={() => router.push('/login')}
            className="flex flex-col items-center justify-center gap-0.5 flex-1 h-full pt-2 active:opacity-70 transition-opacity">
            <LogIn size={24} strokeWidth={1.6} color="rgba(74,44,42,0.6)" />
            <span className="text-[10px] font-semibold leading-tight text-[#4A2C2A]/60">
              {t('signIn.title')}
            </span>
          </button>
        )}
      </div>
    </nav>
  );
}
