'use client';

// TutorialContext — mirrors iOS TutorialManager exactly.
// Tracks which tutorial cards the user has already seen (dismissed).
// Persists dismissed keys to localStorage so cards never reappear once tapped through.
//
// Usage:
//   const { isDismissed, dismiss, reset } = useTutorial();
//   {!isDismissed('dashboardGreeting') && <TutorialCard tutorialKey="dashboardGreeting" .../>}

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';

const STORAGE_KEY = 'helibeba_tutorial_dismissed';

interface TutorialContextType {
  isDismissed: (key: string) => boolean;
  dismiss: (key: string) => void;
  reset: () => void;             // Reset all dismissed cards (Profile → Replay tour)
  isReady: boolean;
}

const TutorialContext = createContext<TutorialContextType | undefined>(undefined);

export function TutorialProvider({ children }: { children: ReactNode }) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [isReady, setIsReady] = useState(false);

  // Hydrate from localStorage on mount (client-only)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setDismissed(new Set(JSON.parse(raw)));
    } catch {
      // Fresh start — ignore parse errors
    }
    setIsReady(true);
  }, []);

  const persist = (next: Set<string>) => {
    setDismissed(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next)));
    } catch {
      // Quota / privacy mode — silent fail
    }
  };

  const isDismissed = (key: string) => dismissed.has(key);

  const dismiss = (key: string) => {
    if (dismissed.has(key)) return;
    const next = new Set(dismissed);
    next.add(key);
    persist(next);
  };

  // Used by Profile → "Replay app guide" — clears all dismissed keys
  const reset = () => persist(new Set());

  return (
    <TutorialContext.Provider value={{ isDismissed, dismiss, reset, isReady }}>
      {children}
    </TutorialContext.Provider>
  );
}

export function useTutorial(): TutorialContextType {
  const ctx = useContext(TutorialContext);
  if (!ctx) {
    // If provider missing, return a no-op stub (tutorial cards just never show)
    return {
      isDismissed: () => true,
      dismiss: () => undefined,
      reset: () => undefined,
      isReady: false,
    };
  }
  return ctx;
}
