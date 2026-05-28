'use client';

// FruitFloat — mirrors iOS FruitCube3DView.swift exactly.
// • Loads /baby-comparisons/week-{week}.png (PNG, NOT emoji) — same source as web frontend.
// • Animation: floating bob (12pt total vertical travel, 2s easeInOut autoreverse infinite)
//   + subtle breath scale (0.97 ↔ 1.03, 2.5s easeInOut autoreverse infinite).
// • NO background card / box — just the floating PNG with a soft elliptical shadow below.
// • Falls back to week-0.png if specific week image not found, then emoji as last resort.
import Image from 'next/image';
import { useState } from 'react';

interface FruitFloatProps {
  /** Pregnancy week 0–40. Falls back to 0 if image missing. */
  week: number;
  /** Display size in px. iOS uses 220 for BabyDevTab, ~44 (0.20 scale) inside dashboard's 64px circle. */
  size?: number;
  /** Whether to show the soft elliptical shadow below the fruit. */
  showShadow?: boolean;
  /** Emoji fallback if the image fails to load (e.g. '🍓'). */
  emojiFallback?: string;
}

export default function FruitFloat({
  week,
  size = 220,
  showShadow = true,
  emojiFallback = '🤰',
}: FruitFloatProps) {
  // If primary image fails, try week-0; if that fails too, use emoji
  const [imgSrc, setImgSrc] = useState(`/baby-comparisons/week-${Math.max(0, Math.min(40, week))}.png`);
  const [imgFailed, setImgFailed] = useState(false);

  // Shadow scales proportionally with fruit
  const shadowW = size * 0.55;
  const shadowH = size * 0.135;
  const shadowOffset = size * 0.32;

  return (
    <div
      className="relative flex items-center justify-center overflow-visible"
      // The container itself has no background — only the fruit + soft shadow are visible.
      // eslint-disable-next-line react/forbid-dom-props -- dynamic size from prop cannot be a static class
      style={{ width: size, height: size }}
    >
      {/* Soft elliptical shadow beneath the fruit — matches iOS RadialGradient */}
      {showShadow && (
        // eslint-disable-next-line react/forbid-dom-props -- dynamic shadow size from fruit size
        <div
          className="absolute fruit-shadow"
          style={{
            width: shadowW,
            height: shadowH,
            bottom: -shadowOffset + size / 2,
            left: '50%',
            transform: 'translateX(-50%)',
          }}
        />
      )}

      {/* The fruit itself — floating bob + breath scale (combined in a single keyframe in globals.css) */}
      {imgFailed ? (
        // eslint-disable-next-line react/forbid-dom-props -- dynamic emoji size from prop
        <span className="fruit-bob" style={{ fontSize: size * 0.6 }}>
          {emojiFallback}
        </span>
      ) : (
        <div className="fruit-bob relative" style={{ width: size, height: size }}>
          <Image
            src={imgSrc}
            alt={`Baby size comparison week ${week}`}
            fill
            sizes={`${size}px`}
            className="object-contain"
            priority={size > 100}
            onError={() => {
              // Try week-0 once, then give up and show emoji
              if (!imgSrc.endsWith('week-0.png')) setImgSrc('/baby-comparisons/week-0.png');
              else setImgFailed(true);
            }}
          />
        </div>
      )}
    </div>
  );
}
