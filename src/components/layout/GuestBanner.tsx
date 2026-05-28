'use client';

// GuestBanner — persistent top bar shown during guest sessions
// Colours mirror iOS: partner=coral #F28C82, family=purple #9B72CF, friend=teal #A5C9A4
// Inline styles removed — all colours live in globals.css guest-banner-* classes
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { usePathname, useRouter } from 'next/navigation';

// Maps relationship type → CSS class (defined in globals.css) + display values
const RELATIONSHIP: Record<string, { cls: string; emoji: string; label: string }> = {
  partner: { cls: 'guest-banner-partner', emoji: '👫',    label: 'Partner View' },
  family:  { cls: 'guest-banner-family',  emoji: '👨‍👩‍👧', label: 'Family View'  },
  friend:  { cls: 'guest-banner-friend',  emoji: '👤',    label: 'Friend View'  },
};

const HIDDEN_ON = ['/', '/login', '/register', '/setup', '/language', '/terms', '/privacy',
  '/share-journey/accept'];

export default function GuestBanner() {
  const { guest } = useUser();
  const { t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();

  if (!guest) return null;
  if (HIDDEN_ON.some(p => pathname === p || pathname.startsWith(p + '/'))) return null;

  const rel = RELATIONSHIP[guest.relationshipType] ?? RELATIONSHIP.friend;

  const exitGuest = () => {
    ['guestSessionToken', 'guestOwnerData', 'guestRelationshipType', 'guestCanWrite', 'guestName']
      .forEach(k => localStorage.removeItem(k));
    router.replace('/');
  };

  return (
    <div className={`fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-4 guest-banner-padding ${rel.cls}`}>
      <span className="text-sm font-semibold">
        {rel.emoji} {rel.label} — {guest.name}
      </span>
      <div className="flex items-center gap-2">
        {/* Read-only indicator */}
        {!guest.canWrite && (
          <span className="text-[10px] font-medium opacity-75 bg-white/20 px-2 py-0.5 rounded-full">
            {t('guestBanner.readOnly')}
          </span>
        )}
        <button type="button" onClick={exitGuest}
          className="text-xs font-bold underline opacity-80 active:opacity-60">
          {t('guestBanner.exit')}
        </button>
      </div>
    </div>
  );
}
