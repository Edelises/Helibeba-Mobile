'use client';

// Full SplashView replica — mirrors SplashView.swift exactly.
// Gradient BeigeYellow→Beige→White, staggered Framer Motion entrance
// (title 0s, logo 0.3s, motto 0.6s, buttons 0.9s).
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, type Easing } from 'framer-motion';
import Image from 'next/image';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/contexts/LanguageContext';

// Framer Motion variant helpers — opacity + y slide (matches iOS .easeOut 0.8s)
const EASE: Easing = 'easeOut';

const fadeUp = (delay: number) => ({
  hidden:  { opacity: 0, y: -16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE, delay } },
});

const fadeScale = (delay: number) => ({
  hidden:  { opacity: 0, scale: 0.9 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.8, ease: EASE, delay } },
});

const fadeUpFrom = (delay: number) => ({
  hidden:  { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE, delay } },
});

export default function SplashPage() {
  const router = useRouter();
  const { t } = useLanguage();

  // If already logged in, skip straight to dashboard
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace('/dashboard');
    });
  }, [router]);

  return (
    // Gradient background: BeigeYellow → Beige → White (matches iOS LinearGradient)
    <main className="splash-bg flex flex-col items-center justify-between h-full overflow-hidden">
      {/* Top spacer — 3% of height */}
      <div className="flex-[0.03]" />

      {/* ── App name + taglines — exact iOS sizes (48pt/22pt/15pt, 4pt spacing) ── */}
      <motion.div
        className="flex flex-col items-center text-center"
        variants={fadeUp(0)}
        initial="hidden"
        animate="visible"
      >
        {/* 48pt bold rounded coral */}
        <h1 className="font-rounded text-[48px] font-bold text-[#F28C82] leading-tight">
          {t('common.appName')}
        </h1>
        {/* 22pt semibold rounded coral, 4pt below title */}
        <p className="font-rounded text-[22px] font-semibold text-[#F28C82] mt-1">
          {t('common.tagline')}
        </p>
        {/* 15pt light brown, 4pt below tagline, 32px horizontal padding */}
        <p className="text-[15px] font-light text-[#4A2C2A] mt-1 px-8 leading-snug">
          {t('splash.title')}
        </p>
      </motion.div>

      {/* ── Logo — 41% of screen height ── */}
      {/* ── Logo — 41% of screen height, real iOS logo.png ── */}
      <motion.div
        className="splash-logo-container flex items-center justify-center"
        variants={fadeScale(0.3)}
        initial="hidden"
        animate="visible"
      >
        <Image
          src="/logo.png"
          alt="HeliBeba"
          fill
          className="object-contain"
          priority
        />
      </motion.div>

      {/* ── Motto — 18pt light serif italic, brown 65% opacity, 40px horizontal padding ── */}
      <motion.p
        className="splash-motto text-[18px] font-light italic text-[#4A2C2A]/65 text-center px-10 leading-relaxed"
        variants={fadeUp(0.6)}
        initial="hidden"
        animate="visible"
      >
        &ldquo;{t('common.motto')}&rdquo;
      </motion.p>

      {/* Spacer */}
      <div className="flex-[0.02]" />

      {/* ── CTA + login section — iOS uses VStack(spacing:12) outer + VStack(spacing:8) inner ── */}
      <motion.div
        className="flex flex-col items-center w-full px-8"
        variants={fadeUpFrom(0.9)}
        initial="hidden"
        animate="visible"
      >
        {/* Start My Journey — full-width coral capsule (32px horizontal padding via .splash-cta-btn class) */}
        <button
          type="button"
          onClick={() => router.push('/language')}
          className="splash-cta-btn w-full py-4 rounded-full font-semibold text-[18px] text-white active:scale-95 transition-transform"
        >
          {t('splash.startButton')}
        </button>

        {/* "Already a member?" group — 12pt below button, 8pt between label and link */}
        <div className="flex flex-col items-center mt-3 gap-2">
          <p className="text-[14px] text-[#4A2C2A]/65 text-center">
            {t('splash.alreadyMember')}
          </p>
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="text-[14px] font-semibold text-[#F28C82] underline underline-offset-2 active:opacity-60"
          >
            {t('splash.loginLink')}
          </button>
        </div>
      </motion.div>

      {/* Bottom spacer — 3% */}
      <div className="flex-[0.03]" />
    </main>
  );
}
