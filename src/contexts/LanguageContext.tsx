'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { detectLanguageFromLocation, getLanguageFromCountry } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import enTranslations from '@/translations/en.json';

export type LanguageCode = 'en' | 'sw' | 'fr' | 'pt' | 'zh' | 'hi' | 'ar' | 'ru' | 'ur' | 'ja' | 'ko' | 'es' | 'de' | 'ro';

interface LanguageContextType {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: string, options?: { returnObjects?: boolean; [key: string]: any }) => any;
  isLoading: boolean;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>('en');
  const [translations, setTranslations] = useState<any>(enTranslations);
  // English bundle is always loaded as a fallback so missing keys in other
  // languages never show as raw keys in the UI (mirrors iOS LanguageManager).
  const [enFallback] = useState<any>(enTranslations);
  const [isLoading, setIsLoading] = useState(false);

  // Priority: Supabase profile → localStorage → geo-detection
  useEffect(() => {
    const init = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user?.id) {
          const { data } = await supabase
            .from('users')
            .select('language_code')
            .eq('id', session.user.id)
            .single();
          if (data?.language_code) {
            setLanguageState(data.language_code as LanguageCode);
            localStorage.setItem('userLanguage', data.language_code);
            return;
          }
        }
      } catch {}

      const saved = localStorage.getItem('userLanguage') as LanguageCode;
      if (saved) { setLanguageState(saved); return; }

      const detected = await detectLanguageFromLocation();
      setLanguageState(detected as LanguageCode);
      localStorage.setItem('userLanguage', detected);
    };
    init();
  }, []);

  // Load translation file whenever language changes
  useEffect(() => {
    const load = async () => {
      try {
        let mod: any;
        switch (language) {
          case 'es': mod = await import('@/translations/es.json'); break;
          case 'fr': mod = await import('@/translations/fr.json'); break;
          case 'de': mod = await import('@/translations/de.json'); break;
          case 'pt': mod = await import('@/translations/pt.json'); break;
          case 'zh': mod = await import('@/translations/zh.json'); break;
          case 'ja': mod = await import('@/translations/ja.json'); break;
          case 'ko': mod = await import('@/translations/ko.json'); break;
          case 'ar': mod = await import('@/translations/ar.json'); break;
          case 'hi': mod = await import('@/translations/hi.json'); break;
          case 'ur': mod = await import('@/translations/ur.json'); break;
          case 'ru': mod = await import('@/translations/ru.json'); break;
          case 'ro': mod = await import('@/translations/ro.json'); break;
          case 'sw': mod = await import('@/translations/sw.json'); break;
          default:   mod = await import('@/translations/en.json');
        }
        setTranslations(JSON.parse(JSON.stringify(mod.default)));
      } catch {
        const fallback = await import('@/translations/en.json');
        setTranslations(JSON.parse(JSON.stringify(fallback.default)));
      }
    };
    load();
  }, [language]);

  const setLanguage = async (lang: LanguageCode) => {
    setLanguageState(lang);
    localStorage.setItem('userLanguage', lang);
    if (typeof document !== 'undefined') {
      document.documentElement.dir = ['ar', 'ur'].includes(lang) ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.id) {
        await supabase.from('users').update({ language_code: lang }).eq('id', session.user.id);
      }
    } catch {}
  };

  // Translate key with optional interpolation {{param}}.
  // Falls back to the English bundle when the key is missing in the active
  // language so the UI never displays a raw key string.
  const t = (key: string, options?: { returnObjects?: boolean; [key: string]: any }): any => {
    const keys = key.split('.');

    // Try active language first, then fall back to English
    const lookup = (source: any): any => {
      let value: any = source;
      for (const k of keys) {
        value = value?.[k];
        if (value === undefined) return undefined;
      }
      return value;
    };

    let value = lookup(translations);
    if (value === undefined) value = lookup(enFallback);
    if (value === undefined) return key;

    if (options?.returnObjects) return value;
    if (typeof value !== 'string') return key;
    if (options) {
      return value.replace(/\{\{?(\w+)\}\}?/g, (_: string, k: string) =>
        options[k] !== undefined ? String(options[k]) : _
      );
    }
    return value;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, isLoading }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
