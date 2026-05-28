'use client';

// BabyDevTab — mirrors iOS BabyDevTabView (BebaListView.swift lines 395-800) EXACTLY.
// Layout from top to bottom:
//   1. Week chips row — prev pill (Wk N-1) + center "Week N" coral pill + next pill (Wk N+1)
//   2. "Week N of 40" label + percentage + gradient progress bar (12pt height)
//   3. Fruit inside WHITE SQUARE CARD (rounded-3xl, shadow) + comparison name below
//   4. TWO side-by-side WHITE CARDS — LENGTH (cm + in) | WEIGHT (g + oz)
//   5. Key Developments card (⭐ + bulleted list, max 4 lines)
//   6. Yellow Please Note disclaimer (#FEF3C7 bg, #F59E0B border, #92400E text)
import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import FruitFloat from '@/components/beba/FruitFloat';

interface BabyDevWeek {
  week_number: number;
  key_development: string | null;
}

interface BabyGestationalData {
  week_number: number;
  average_size_cm: string | null;
  average_size_inches: string | null;
  average_weight_g: string | null;
  average_weight_oz: string | null;
  notes: string | null;
  estimated_baby_size_comparison: string | null;
}

function fruitEmojiForWeek(week: number): string {
  const fruits = ['🫐','🫐','🫐','🫐','🌱','🌱','🌱','🍓','🍓','🫒','🫒','🫒','🍋','🍋','🍋','🥑','🥑','🥑','🥭','🥭','🥭','🍆','🍆','🍆','🥥','🥥','🥥','🥦','🥦','🥦','🍍','🍍','🍍','🎃','🎃','🎃','🍉','🍉','🍉','👶'];
  return fruits[Math.min(week - 1, fruits.length - 1)] || '🤰';
}

function calcWeek(dueDate?: string): number {
  if (!dueDate) return 20;
  const due = new Date(dueDate);
  const today = new Date();
  const daysLeft = Math.round((due.getTime() - today.getTime()) / 86400000);
  return Math.max(1, Math.min(40, 40 - Math.round(daysLeft / 7)));
}

export default function BabyDevTab() {
  const { user } = useUser();
  const { t, language } = useLanguage();
  const currentWeek = calcWeek(user?.dueDate);

  const [displayWeek, setDisplayWeek] = useState(currentWeek);
  const [devData, setDevData] = useState<BabyDevWeek | null>(null);
  const [gestData, setGestData] = useState<BabyGestationalData | null>(null);
  const [loading, setLoading] = useState(true);

  const isEarlyWeek = displayWeek >= 1 && displayWeek <= 4;
  const progressPct = Math.min(100, (displayWeek / 40) * 100);

  // Load baby_development_weeks + baby_gestational_age in parallel, with EN fallback.
  // iOS bug-fix parity: key_development comes from baby_gestational_age.notes, not the
  // baby_development_weeks.key_development column.
  const load = useCallback(async (week: number) => {
    setLoading(true);
    try {
      const DEV_COLS = 'week_number, key_development';
      const GEST_COLS = 'week_number, average_size_cm, average_size_inches, average_weight_g, average_weight_oz, notes, estimated_baby_size_comparison';

      async function fetchDev(): Promise<BabyDevWeek | null> {
        const primary = await supabase.from('baby_development_weeks').select(DEV_COLS).eq('week_number', week).eq('language', language);
        const p = primary.data as unknown as BabyDevWeek[] | null;
        if (p && p.length > 0) return p[0];
        if (language !== 'en') {
          const fb = await supabase.from('baby_development_weeks').select(DEV_COLS).eq('week_number', week).eq('language', 'en');
          const fbData = fb.data as unknown as BabyDevWeek[] | null;
          return (fbData && fbData[0]) || null;
        }
        return null;
      }
      async function fetchGest(): Promise<BabyGestationalData | null> {
        const primary = await supabase.from('baby_gestational_age').select(GEST_COLS).eq('week_number', week).eq('language', language);
        const p = primary.data as unknown as BabyGestationalData[] | null;
        if (p && p.length > 0) return p[0];
        if (language !== 'en') {
          const fb = await supabase.from('baby_gestational_age').select(GEST_COLS).eq('week_number', week).eq('language', 'en');
          const fbData = fb.data as unknown as BabyGestationalData[] | null;
          return (fbData && fbData[0]) || null;
        }
        return null;
      }

      const [dev, gest] = await Promise.all([fetchDev(), fetchGest()]);
      // iOS parity: key_development = gestational notes (not dev row's key_development).
      if (dev && gest) dev.key_development = gest.notes;
      setDevData(dev);
      setGestData(gest);
    } finally {
      setLoading(false);
    }
  }, [language]);

  useEffect(() => { load(displayWeek); }, [load, displayWeek]);

  return (
    <div className="space-y-4 px-1">
      {/* ── 1. Week chips row — prev | Week N (center coral) | next ── */}
      <div className="flex items-center justify-between">
        {displayWeek > 1 ? (
          <button
            type="button"
            onClick={() => setDisplayWeek(w => Math.max(1, w - 1))}
            aria-label={t('common.previousWeek')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F5E5DD]/50 active:opacity-60"
          >
            <ChevronLeft size={10} color="#4A2C2A" strokeWidth={2.5} className="opacity-40" />
            <span className="text-[11px] font-semibold text-[#4A2C2A]/40">
              {t('bebaList.wkN').replace('{{n}}', String(displayWeek - 1))}
            </span>
          </button>
        ) : <div className="w-16" />}

        <div className="px-3 py-1.5 rounded-full bg-[#F28C82]/10">
          <span className="text-[13px] font-bold text-[#F28C82]">
            {t('bebaList.weekN').replace('{{n}}', String(displayWeek))}
          </span>
        </div>

        {displayWeek < 40 ? (
          <button
            type="button"
            onClick={() => setDisplayWeek(w => Math.min(40, w + 1))}
            aria-label={t('common.nextWeek')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F5E5DD]/50 active:opacity-60"
          >
            <span className="text-[11px] font-semibold text-[#4A2C2A]/40">
              {t('bebaList.wkN').replace('{{n}}', String(displayWeek + 1))}
            </span>
            <ChevronRight size={10} color="#4A2C2A" strokeWidth={2.5} className="opacity-40" />
          </button>
        ) : <div className="w-16" />}
      </div>

      {/* ── 2. Week N of 40 + percentage + gradient bar (iOS lines 488-514) ── */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-semibold text-[#4A2C2A]">
            {t('bebaList.weekOf40').replace('{{n}}', String(displayWeek))}
          </span>
          <span className="text-[15px] font-bold text-[#F28C82]">{Math.round(progressPct)}%</span>
        </div>
        <div className="w-full h-3 bg-[#F5E5DD] rounded-full overflow-hidden">
          {/* eslint-disable-next-line react/forbid-dom-props -- dynamic % */}
          <div
            className="h-full rounded-full transition-[width] duration-700 ease-out"
            style={{ width: `${progressPct}%`, background: 'linear-gradient(to right, #F28C82, #F5CAC3)' }}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {/* ── 3. Fruit inside WHITE SQUARE CARD (iOS fruit3DCard lines 721-745) ── */}
          <div className="bg-white rounded-3xl shadow-[0_10px_24px_rgba(0,0,0,0.07)] p-5 flex flex-col items-center gap-2">
            <FruitFloat week={displayWeek} size={180} emojiFallback={fruitEmojiForWeek(displayWeek)} />
            {gestData?.estimated_baby_size_comparison && (
              <p className="text-[20px] font-semibold text-[#4A2C2A]/80 tracking-wide">
                {gestData.estimated_baby_size_comparison.charAt(0).toUpperCase() + gestData.estimated_baby_size_comparison.slice(1)}
              </p>
            )}
          </div>

          {/* ── 4. TWO side-by-side measurement cards — LENGTH | WEIGHT ── */}
          {!isEarlyWeek && (gestData?.average_size_cm || gestData?.average_weight_g) && (
            <div className="grid grid-cols-2 gap-3">
              {gestData?.average_size_cm && (
                <MeasureCard
                  label={t('babyDev.length')}
                  primary={gestData.average_size_cm}
                  unit="cm"
                  secondary={gestData.average_size_inches ? `${gestData.average_size_inches} in` : ''}
                />
              )}
              {gestData?.average_weight_g && (
                <MeasureCard
                  label={t('babyDev.weight')}
                  primary={gestData.average_weight_g}
                  unit="g"
                  secondary={gestData.average_weight_oz ? `${gestData.average_weight_oz} oz` : ''}
                />
              )}
            </div>
          )}

          {/* ── 5. Key Developments — ⭐ + bulleted list (max 4 items) ── */}
          {devData?.key_development && (
            <KeyDevelopmentsCard text={devData.key_development} t={t} />
          )}

          {/* ── 6. Yellow Please Note disclaimer (iOS medicalDisclaimerBanner lines 562-583) ── */}
          <div className="rounded-2xl p-4 flex items-start gap-2 bg-[#FEF3C7] border border-[#F59E0B]/40">
            <span className="text-base leading-none">⚠️</span>
            <p className="text-[13px] leading-relaxed text-[#92400E]">
              {t('bebaList.measurementsNote')}
            </p>
          </div>
        </>
      )}
    </div>
  );
}

// ── Side-by-side LENGTH / WEIGHT card — iOS measureCard (lines 690-716) ──
function MeasureCard({ label, primary, unit, secondary }: { label: string; primary: string; unit: string; secondary: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-[0_6px_14px_rgba(0,0,0,0.06)] p-4 flex flex-col items-center gap-1">
      <p className="text-[10px] font-bold text-[#F28C82]/60 tracking-[1px] uppercase">{label}</p>
      <div className="flex items-baseline gap-0.5">
        <span className="text-[26px] font-bold text-[#F28C82] font-rounded">{primary}</span>
        <span className="text-[11px] font-semibold text-[#F28C82]/70">{unit}</span>
      </div>
      {secondary && (
        <p className="text-[11px] text-[#4A2C2A]/50">{secondary}</p>
      )}
    </div>
  );
}

// ── Key Developments card — splits on \n, max 4 bullets (iOS keyDevelopmentsCard lines 748-790) ──
function KeyDevelopmentsCard({ text, t }: { text: string; t: (k: string) => string }) {
  const lines = text.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 4);
  return (
    <div className="bg-white rounded-2xl shadow-[0_6px_16px_rgba(0,0,0,0.06)] p-4">
      <div className="flex items-center gap-1.5 mb-2">
        <span className="text-base leading-none">⭐</span>
        <p className="text-[16px] font-bold text-[#4A2C2A]">{t('bebaList.keyDevelopments')}</p>
      </div>
      {lines.length <= 1 ? (
        <p className="text-[14px] text-[#4A2C2A] leading-relaxed">{text}</p>
      ) : (
        <div className="space-y-1.5">
          {lines.map((line, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="text-[14px] text-[#F28C82] mt-[1px]">•</span>
              <span className="text-[14px] text-[#4A2C2A] leading-relaxed flex-1">{line}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
