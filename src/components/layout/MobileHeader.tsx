'use client';

import { useRouter } from 'next/navigation';
import { ChevronLeft, Bell } from 'lucide-react';

interface MobileHeaderProps {
  title: string;
  showBack?: boolean;
  showNotifications?: boolean;
  rightElement?: React.ReactNode;
}

// Top header bar matching iOS navigation bar style.
export default function MobileHeader({
  title,
  showBack = false,
  showNotifications = false,
  rightElement,
}: MobileHeaderProps) {
  const router = useRouter();

  return (
    <header
      className="flex items-center justify-between px-4 bg-[#FFF9F6]/90 backdrop-blur-md border-b border-[#F5E5DD]"
      style={{
        height: '56px',
        paddingTop: 'env(safe-area-inset-top)',
      }}
    >
      {/* Left: back button or spacer */}
      <div className="w-10 flex items-center">
        {showBack && (
          <button type="button" onClick={() => router.back()} className="p-1 -ml-1">
            <ChevronLeft size={28} color="#F28C82" strokeWidth={2} />
          </button>
        )}
      </div>

      {/* Centre: title */}
      <h1 className="text-lg font-semibold text-[#4A2C2A] tracking-tight">{title}</h1>

      {/* Right: notifications or custom element */}
      <div className="w-10 flex items-center justify-end">
        {rightElement ?? (
          showNotifications && (
            <button type="button" onClick={() => router.push('/notifications')} className="p-1 -mr-1">
              <Bell size={22} color="#4A2C2A" strokeWidth={1.8} />
            </button>
          )
        )}
      </div>
    </header>
  );
}
