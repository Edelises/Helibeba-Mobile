'use client';

// BabyNameCube3D — CSS 3D cube replacement for iOS BabyNameCubeView (SceneKit).
// Faithful to iOS face design: gradient background + emoji on each of 6 faces,
// with the FRONT face becoming the "name reveal" surface when result is present.
//
// Three modes (matches iOS CubeMode enum):
//   • idle       — slow multi-axis rotation (9s linear infinite)
//   • generating — wild rapid spin with scale pulse (0.7s linear infinite)
//   • revealed   — smooth deceleration to slight 3D tilt, front face shows name
//
// Rendering uses CSS perspective + transform-style: preserve-3d so it works on
// every iOS Safari / Chrome version without SceneKit / WebGL. Each face is a
// real DOM element so the emoji + name text stay crisp at any DPR.

import { BabyNameEntry, CubeMode, cubeGradient as defaultGradient } from './types';

interface Props {
  mode: CubeMode;
  result: BabyNameEntry | null;
  cubeGradient: [string, string];
  genderIcon: string;
  size?: 'sm' | 'lg';   // sm = 160px (in-tab), lg = 220px (in modal)
}

// 6 face specs — front becomes the name reveal face when result is present
const FACE_EMOJIS: { class: string; emoji: string }[] = [
  { class: 'cube-face-front',  emoji: '👶' },
  { class: 'cube-face-back',   emoji: '✨' },
  { class: 'cube-face-right',  emoji: '🪐' },
  { class: 'cube-face-left',   emoji: '⭐' },
  { class: 'cube-face-top',    emoji: '🎲' },
  { class: 'cube-face-bottom', emoji: '❓' },
];

export default function BabyNameCube3D({ mode, result, cubeGradient, genderIcon, size = 'sm' }: Props) {

  // During "generating" the iOS version switches ALL faces to coral gradient.
  // (web BabyNameCube.tsx mirror: from-coral/80 to-coral)
  const activeGradient: [string, string] = mode === 'generating'
    ? ['#F4A39B', '#F28C82']
    : (cubeGradient || defaultGradient(result?.gender));

  const [c1, c2] = activeGradient;
  const gradientStyle = `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`;
  // Subtle white inner glow → adds the same "polished" look as iOS makeEmojiFaceImage
  const innerGlow = 'radial-gradient(circle at center, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 65%)';

  // Mode class controls the rotation keyframes (defined in globals.css)
  const modeClass =
    mode === 'idle' ? 'cube-mode-idle' :
    mode === 'generating' ? 'cube-mode-generating' :
    'cube-mode-revealed';

  const sizeClass = size === 'lg' ? 'cube-element-lg' : '';

  return (
    <div className="cube-scene">
      <div className={`cube-element ${sizeClass} ${modeClass}`}>
        {FACE_EMOJIS.map(face => {
          // The FRONT face becomes the name-reveal face when result is present and revealed
          const isFrontReveal = face.class === 'cube-face-front' && mode === 'revealed' && result?.name;
          return (
            <div
              key={face.class}
              className={`cube-face ${face.class}`}
              // eslint-disable-next-line react/forbid-dom-props -- per-face gradient (dynamic)
              style={{ backgroundImage: `${innerGlow}, ${gradientStyle}` }}
            >
              {isFrontReveal ? (
                <NameRevealFace name={result!.name} genderIcon={genderIcon} />
              ) : (
                <span className={size === 'lg' ? 'text-[88px]' : 'text-[64px]'} aria-hidden="true">
                  {face.class === 'cube-face-front' && result ? genderIcon : face.emoji}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// "IT'S A {NAME}" face — matches iOS makeNameFaceImage layout exactly:
// gender icon → "IT'S A" caption → big bold uppercase name
function NameRevealFace({ name, genderIcon }: { name: string; genderIcon: string }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-1 px-2 text-white text-center">
      <span className="text-[40px] leading-none">{genderIcon}</span>
      <span className="text-[10px] font-black tracking-[4px] text-white/75">IT&apos;S A</span>
      <span className="text-[22px] font-black uppercase leading-tight break-all">{name}</span>
    </div>
  );
}
