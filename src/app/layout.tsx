import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { UserProvider } from '@/contexts/UserContext';
import { TutorialProvider } from '@/contexts/TutorialContext';
import BottomTabs from '@/components/layout/BottomTabs';
import GuestBanner from '@/components/layout/GuestBanner';

export const metadata: Metadata = {
  title: 'HeliBeba',
  description: 'Your pregnancy companion',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'HeliBeba',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover', // enables env(safe-area-inset-*) for notch/home bar
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body
        className="h-full overflow-hidden bg-[#FFF9F6]"
        // Prevent pull-to-refresh on iOS which can look jarring in a native-feel app
        style={{ overscrollBehavior: 'none' }}
      >
        <LanguageProvider>
          <UserProvider>
            <TutorialProvider>
              {/* Guest banner sits above everything when a guest session is active */}
              <GuestBanner />

              {/* Main content area — fills between top (+ guest banner) and bottom tab bar */}
              <div
                id="main-content"
                className="absolute inset-0 overflow-hidden"
                style={{ paddingBottom: 'calc(64px + env(safe-area-inset-bottom))' }}
              >
                {children}
              </div>

              {/* Glass bottom tab bar — always on top */}
              <BottomTabs />
            </TutorialProvider>
          </UserProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
