'use client';

// TutorialCard — dismissible info card shown on first visit to each screen.
// Mirrors iOS TutorialCard exactly: floating bottom-anchored card with title,
// body, "Skip" and "Got it / Next" actions. Dismisses permanently via TutorialContext.
//
// Usage:
//   <TutorialCard tutorialKey="dashboardGreeting" title="..." body="..." />
//
// Multi-step tours (e.g. checklist intro) can be implemented by chaining cards:
// when one dismisses, set state to show the next key.

import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTutorial } from '@/contexts/TutorialContext';
import { useLanguage } from '@/contexts/LanguageContext';

interface TutorialCardProps {
  tutorialKey: string;        // Unique key tracked in TutorialContext
  titleKey: string;           // i18n key for the title
  bodyKey: string;            // i18n key for the body text
  onNext?: () => void;        // Called when "Got it" is tapped (for multi-step tours)
  ctaLabelKey?: string;       // Override the default "Got it" label
  delayMs?: number;           // Wait before showing (matches iOS .asyncAfter)
}

export default function TutorialCard({
  tutorialKey,
  titleKey,
  bodyKey,
  onNext,
  ctaLabelKey,
  delayMs = 600,
}: TutorialCardProps) {
  const { isDismissed, dismiss, isReady } = useTutorial();
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);

  // Wait for context to hydrate from localStorage, then show after delayMs
  useEffect(() => {
    if (!isReady) return;
    if (isDismissed(tutorialKey)) return;
    const id = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(id);
  }, [isReady, isDismissed, tutorialKey, delayMs]);

  if (!visible || isDismissed(tutorialKey)) return null;

  const handleNext = () => {
    dismiss(tutorialKey);
    setVisible(false);
    onNext?.();
  };

  const handleSkip = () => {
    dismiss(tutorialKey);
    setVisible(false);
  };

  return (
    <div
      className="fixed left-4 right-4 z-40 pointer-events-none"
      style={{ bottom: 'calc(96px + env(safe-area-inset-bottom))' }}
    >
      <div className="pointer-events-auto bg-white rounded-2xl shadow-[0_8px_28px_rgba(0,0,0,0.18)] p-4 max-w-md mx-auto border border-[#F28C82]/15 animate-[slideUp_0.3s_ease-out]">
        {/* Header — title + close button */}
        <div className="flex items-start gap-3 mb-2">
          <span className="text-xl flex-shrink-0">💡</span>
          <h3 className="flex-1 text-sm font-bold text-[#4A2C2A] leading-snug">{t(titleKey)}</h3>
          <button
            type="button"
            onClick={handleSkip}
            aria-label={t('tutorial.skipTour')}
            className="p-1 active:opacity-60"
          >
            <X size={14} color="#4A2C2A" opacity={0.4} />
          </button>
        </div>

        {/* Body */}
        <p className="text-xs text-[#4A2C2A]/70 leading-relaxed mb-3 whitespace-pre-line">
          {t(bodyKey)}
        </p>

        {/* Action buttons */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSkip}
            className="flex-1 py-2 rounded-full border border-[#4A2C2A]/15 text-[#4A2C2A]/60 font-semibold text-xs active:opacity-70"
          >
            {t('tutorial.skipTour')}
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="flex-1 py-2 rounded-full bg-[#F28C82] text-white font-semibold text-xs active:scale-95 shadow-md"
          >
            {t(ctaLabelKey || 'tutorial.gotIt')}
          </button>
        </div>
      </div>
    </div>
  );
}
