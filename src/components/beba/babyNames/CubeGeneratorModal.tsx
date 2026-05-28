'use client';

// CubeGeneratorModal — full-screen modal shown when the user taps the cube.
// Mirrors iOS CubeGeneratorModal exactly:
//   • Status header: "Consulting the stars" while generating → "The stars have spoken" on reveal
//   • Big 220×220 SceneKit-equivalent CSS 3D cube
//   • Bottom: View Details + Save + Re-Roll buttons (only when revealed)
//   • Close button always available

import { useEffect } from 'react';
import { X, Star } from 'lucide-react';
import BabyNameCube3D from './BabyNameCube3D';
import { BabyNameEntry } from './types';

interface Props {
  isOpen: boolean;
  isGenerating: boolean;
  result: BabyNameEntry | null;
  isSaved: boolean;
  cubeGradient: [string, string];
  genderIcon: string;
  onViewDetails: () => void;
  onToggleFavourite: () => void;
  onReRoll: () => void;
  onClose: () => void;
  t: (k: string, vars?: Record<string, string>) => string;
}

export default function CubeGeneratorModal({
  isOpen, isGenerating, result, isSaved, cubeGradient, genderIcon,
  onViewDetails, onToggleFavourite, onReRoll, onClose, t,
}: Props) {
  // Lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isOpen]);

  if (!isOpen) return null;

  const statusText = isGenerating
    ? t('babyNames.consultingStarsTitle')
    : result
      ? t('babyNames.starsHaveSpoken')
      : t('babyNames.readyToReveal');

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-between px-5"
      style={{ background: 'linear-gradient(135deg, #FFF9E6 0%, #F5E5DD 60%, #ffffff 100%)' }}
    >
      {/* ── Top: status header ─────────────────────────────────────────── */}
      <div className="pt-12 pb-4 flex flex-col items-center gap-2">
        <span className="flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#F28C82]/10">
          <span className="text-[11px]">⭐</span>
          <span className="text-[10px] font-black text-[#F28C82] tracking-[2px]">
            {t('babyNames.babyNameGenerator')}
          </span>
        </span>
        <p className={`text-[22px] font-black font-rounded text-center ${isGenerating ? 'text-[#F28C82]' : 'text-[#4A2C2A]'}`}>
          {statusText}
        </p>
      </div>

      {/* ── Middle: cube + name reveal ─────────────────────────────────── */}
      <div className="flex-1 flex flex-col items-center justify-center gap-6 w-full">
        {/* Cube with platform shadow */}
        <div className="relative w-[220px] h-[220px] flex items-center justify-center">
          <div className="absolute bottom-[-12px] w-32 h-2 rounded-full bg-black/10 blur-sm" />
          <BabyNameCube3D
            mode={isGenerating ? 'generating' : result ? 'revealed' : 'idle'}
            result={result}
            cubeGradient={cubeGradient}
            genderIcon={genderIcon}
            size="lg"
          />
        </div>

        {/* Status / result text */}
        <div className="min-h-[80px] flex flex-col items-center justify-center gap-1 px-2">
          {isGenerating ? (
            <>
              <p className="text-[11px] font-black text-[#F28C82] tracking-[3px] uppercase">
                {t('babyNames.consultingStars')}
              </p>
              <div className="flex gap-1.5 mt-1.5">
                {[0, 1, 2].map(i => (
                  <span
                    key={i}
                    className="w-1.5 h-1.5 rounded-full bg-[#F28C82]/60 animate-bounce"
                    style={{ animationDelay: `${i * 0.2}s` }}
                  />
                ))}
              </div>
            </>
          ) : result ? (
            <>
              <p className="text-[34px] font-black font-rounded text-[#4A2C2A] text-center">
                {result.name} ✨
              </p>
              {result.meaning && (
                <p className="text-[13px] text-[#4A2C2A]/60 text-center line-clamp-2 max-w-[280px]">
                  {result.meaning}
                </p>
              )}
              <div className="flex gap-2 mt-1">
                {result.origin && (
                  <span className="text-[11px] font-semibold text-[#4A2C2A]/70 px-2.5 py-1 rounded-full bg-[#4A2C2A]/8">
                    🌍 {result.origin}
                  </span>
                )}
                <span className="text-[14px] px-2.5 py-1 rounded-full bg-[#4A2C2A]/8">
                  {genderIcon}
                </span>
              </div>
            </>
          ) : (
            <p className="text-[12px] font-black text-[#4A2C2A]/35 tracking-[2px] uppercase">
              {t('babyNames.tapToBegin')}
            </p>
          )}
        </div>
      </div>

      {/* ── Bottom action buttons (only when revealed) ─────────────────── */}
      {!isGenerating && result && (
        <div className="w-full flex flex-col gap-2 max-w-md">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onViewDetails}
              className="flex-1 py-3.5 rounded-2xl flex items-center justify-center gap-2 text-white font-black text-[14px] active:scale-[0.98]"
              // eslint-disable-next-line react/forbid-dom-props -- gender-specific gradient
              style={{
                background: `linear-gradient(90deg, ${cubeGradient[0]}, ${cubeGradient[1]})`,
                boxShadow: `0 6px 14px ${cubeGradient[0]}66`,
              }}
            >
              <span className="text-[16px]">👶</span>
              <span>{t('babyNames.viewDetails')}</span>
            </button>
            <button
              type="button"
              onClick={onToggleFavourite}
              className={`flex-1 py-3.5 rounded-2xl flex items-center justify-center gap-2 font-bold text-[14px] active:scale-[0.98] border ${
                isSaved
                  ? 'bg-[#FEF3C7] text-[#D97706] border-[#4A2C2A]/15'
                  : 'bg-white text-[#4A2C2A]/60 border-[#4A2C2A]/15'
              }`}
            >
              <Star size={15} fill={isSaved ? '#D97706' : 'none'} color={isSaved ? '#D97706' : '#4A2C2A99'} />
              <span>{isSaved ? t('babyNames.saved') : t('common.save')}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onReRoll}
            className="w-full py-3.5 rounded-2xl flex items-center justify-center gap-2 text-[#F28C82] font-bold text-[14px] bg-[#F28C82]/8 border border-[#F28C82]/25 active:scale-[0.98]"
          >
            <span className="text-[16px]">🎲</span>
            <span>{t('babyNames.rollAgain')}</span>
          </button>
        </div>
      )}

      {/* ── Close button ───────────────────────────────────────────────── */}
      <button
        type="button"
        onClick={onClose}
        className="mt-3 mb-6 flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#4A2C2A]/6 text-[#4A2C2A]/45 text-[13px] font-semibold active:opacity-70"
        aria-label={t('common.close')}
      >
        <X size={12} strokeWidth={2.5} />
        {t('common.close')}
      </button>
    </div>
  );
}

