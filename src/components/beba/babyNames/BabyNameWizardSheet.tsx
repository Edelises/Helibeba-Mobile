'use client';

// BabyNameWizardSheet — full-screen detail sheet for a single baby name.
// Mirrors iOS BabyNameWizardSheet: gradient header + name + cards (meaning, pronunciation,
// origin/country badges) + favourite button + close.

import { useEffect } from 'react';
import { Heart } from 'lucide-react';
import { BabyNameEntry } from './types';

interface Props {
  name: BabyNameEntry | null;
  isSaved: boolean;
  onToggleFavourite: () => void;
  onClose: () => void;
  t: (k: string, vars?: Record<string, string>) => string;
}

function headerGradient(gender?: string | null): [string, string] {
  switch ((gender || '').toLowerCase()) {
    case 'male':   return ['#1E4FD8', '#5B8DEF'];
    case 'female': return ['#C2185B', '#F28C82'];
    case 'unisex': return ['#00796B', '#A5C9A4'];
    default:       return ['#F28C82', '#F5A623'];
  }
}

function genderIconFor(g?: string | null): string {
  switch ((g || '').toLowerCase()) {
    case 'male':   return '👦';
    case 'female': return '👧';
    default:       return '🌟';
  }
}

export default function BabyNameWizardSheet({ name, isSaved, onToggleFavourite, onClose, t }: Props) {
  useEffect(() => {
    if (!name) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [name]);

  if (!name) return null;

  const [g1, g2] = headerGradient(name.gender);
  const genderLabel = (() => {
    const g = (name.gender || '').toLowerCase();
    if (g === 'male')   return t('babyNames.boy');
    if (g === 'female') return t('babyNames.girl');
    if (g === 'unisex') return t('babyNames.unisex');
    return name.gender;
  })();

  return (
    <div className="fixed inset-0 z-[60] bg-[#F5E5DD]/30 flex items-end justify-center" onClick={onClose}>
      <div
        className="bg-[#F5E5DD]/30 w-full sm:max-w-[520px] rounded-t-3xl flex flex-col"
        style={{ maxHeight: '94dvh' }}
        onClick={e => e.stopPropagation()}
        onTouchMove={e => e.stopPropagation()}
      >
        {/* Scrollable body */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y"
          // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* Gradient header */}
          <div
            className="relative h-[260px] flex flex-col items-center justify-center gap-2"
            // eslint-disable-next-line react/forbid-dom-props -- gender-specific gradient
            style={{ background: `linear-gradient(135deg, ${g1}, ${g2})` }}
          >
            <div className="absolute top-2 w-9 h-1 rounded-full bg-white/35" />
            <span className="text-[52px] leading-none">{genderIconFor(name.gender)}</span>
            <p className="text-[38px] font-bold font-rounded text-white">{name.name}</p>
            <span className="text-[12px] font-semibold text-white px-3.5 py-1 rounded-full bg-white/20">
              {genderLabel}
            </span>
          </div>

          {/* Content cards */}
          <div className="p-4 space-y-3">
            {name.meaning && (
              <WizardCard icon="💡" title={t('babyNames.meaning')} content={name.meaning} />
            )}
            {name.pronunciation && (
              <WizardCard icon="🔊" title={t('babyNames.pronunciation')} content={name.pronunciation} />
            )}
            {(name.origin || (name.country && name.country.length > 0)) && (
              <div className="flex gap-2">
                {name.origin && <WizardBadge icon="🌍" label={t('babyNames.origin')}  value={name.origin} />}
                {name.country && name.country.length > 0 && (
                  <WizardBadge icon="🗺️" label={t('babyNames.country')} value={name.country} />
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onToggleFavourite}
              className={`w-full py-3.5 rounded-full flex items-center justify-center gap-2 font-bold text-[14px] active:scale-95 ${
                isSaved
                  ? 'bg-[#F28C82] text-white'
                  : 'bg-[#F28C82]/10 text-[#F28C82] border border-[#F28C82]/50'
              }`}
            >
              <Heart size={16} fill={isSaved ? '#fff' : 'none'} color={isSaved ? '#fff' : '#F28C82'} />
              {isSaved ? t('babyNames.savedToFavourites') : t('babyNames.saveToFavourites')}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 text-[14px] text-[#4A2C2A]/50"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function WizardCard({ icon, title, content }: { icon: string; title: string; content: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_6px_rgba(0,0,0,0.05)] p-3 flex items-start gap-2">
      <span className="text-[22px]">{icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold text-[#4A2C2A]/45 tracking-[1px] uppercase">{title}</p>
        <p className="text-[14px] text-[#4A2C2A] mt-0.5">{content}</p>
      </div>
    </div>
  );
}

function WizardBadge({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="flex-1 bg-white rounded-2xl shadow-[0_2px_6px_rgba(0,0,0,0.05)] p-3 flex flex-col items-center gap-1">
      <span className="text-[20px]">{icon}</span>
      <p className="text-[10px] font-bold text-[#4A2C2A]/45 tracking-[0.8px] uppercase">{label}</p>
      <p className="text-[14px] font-semibold text-[#4A2C2A] text-center">{value}</p>
    </div>
  );
}
