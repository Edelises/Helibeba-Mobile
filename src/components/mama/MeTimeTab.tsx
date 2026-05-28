'use client';

// MeTimeTab — wraps the shared SoundLibrary with MeTime theme.
// • PREMIUM-gated (matches iOS MamaListView.swift:1908-1920)
// • Categories: All / Meditation / Affirmations / Stories / Music
// • Mama Wellness Insights — 7 hardcoded tips (matches iOS lines 2207-2271)
// • user_favorites.item_type = 'me_time'
//
// CRITICAL: sound IDs + audio file names MUST match iOS (MamaListView.swift:1806-1891)
// so favourites synchronise across iOS / mobile / web.

import SoundLibrary, { SoundItem, Tip } from '@/components/shared/SoundLibrary';
import { useLanguage } from '@/contexts/LanguageContext';

// Affirmations get both an ambient track AND a voice track (Voice toggle in wizard
// switches between them). Transcript is shown beneath the player. Matches iOS
// MeTimeTabView pattern where each affirmation has voiceFile + transcript.
const SOUNDS: SoundItem[] = [
  // ── Affirmations ──
  { id: 'healing',            title: 'Body Love & Healing',          description: 'Gentle affirmations for postnatal recovery and body acceptance.', category: 'Affirmations', duration: '5 min', emoji: '🌸', file: 'meditation', voiceFile: 'meditation',
    transcript: 'I release judgment towards my body. It has performed a miracle. I am strong, I am healing, and I deserve patience. I honor the journey my body has taken.' },
  { id: 'worth',              title: 'I Am Enough',                  description: 'A powerful affirmation focused on self-worth and unconditional value.', category: 'Affirmations', duration: '4 min', emoji: '💎', file: 'meditation' },
  { id: 'boundaries',         title: 'Kind Boundaries',              description: 'Protect your peace and your energy.', category: 'Affirmations', duration: '5 min', emoji: '🛡️', file: 'meditation' },
  { id: 'resilience',         title: 'Motherly Resilience',          description: 'Power through the exhaustion with mental clarity.', category: 'Affirmations', duration: '6 min', emoji: '🔋', file: 'focus' },
  { id: 'imperfection',       title: 'Permission to Be Imperfect',   description: 'Release the weight of expectation and embrace being human.', category: 'Affirmations', duration: '5 min', emoji: '🍂', file: 'meditation' },
  { id: 'help',               title: 'The Strength in Help',         description: 'Normalize asking for support and finding your village.', category: 'Affirmations', duration: '4 min', emoji: '🤝', file: 'meditation' },
  { id: 'unconditional-love', title: 'Unconditional Love',           description: 'Love for your baby, and love for yourself.', category: 'Affirmations', duration: '4 min', emoji: '💖', file: 'meditation' },
  // ── Meditation ──
  { id: 'body-gratitude',     title: 'Body Gratitude',               description: 'A meditation on the miracle of birth and healing.', category: 'Meditation',  duration: '8 min', emoji: '🧘', file: 'meditation' },
  { id: 'healing-light',      title: 'Healing Light',                description: 'Visualizing physical and emotional recovery.', category: 'Meditation', duration: '10 min', emoji: '🕯️', file: 'meditation' },
  { id: 'inner-child',        title: 'Inner Child Comfort',          description: 'Nurture yourself as you nurture your baby.', category: 'Meditation',  duration: '7 min', emoji: '🧸', file: 'meditation' },
  { id: 'voice-of-wisdom',    title: 'Inner Wisdom',                 description: 'Connect with your higher self.', category: 'Meditation', duration: '6 min', emoji: '🔮', file: 'focus' },
  { id: 'patience-pulse',     title: 'Patience Pulse',               description: 'Find calm in the middle of a chaotic moment.', category: 'Meditation', duration: '5 min', emoji: '⏳', file: 'meditation' },
  { id: 'letting-go',         title: 'The Great Release',            description: 'Let go of the should-haves and must-dos.', category: 'Meditation', duration: '7 min', emoji: '🍃', file: 'meditation' },
  { id: 'skill',              title: 'The Sleep Skill',              description: "Separate your identity from your baby's sleep patterns.", category: 'Meditation', duration: '6 min', emoji: '😴', file: 'meditation' },
  { id: 'instinct',           title: 'Trust & Instinct',             description: 'Reclaim your inner wisdom and trust your motherly bond.', category: 'Meditation', duration: '5 min', emoji: '🧠', file: 'focus' },
  // ── Stories ──
  { id: 'joy-spark',          title: 'Joy in the Small',             description: 'Focus on the tiny miracles of the day.', category: 'Stories', duration: '6 min', emoji: '✨', file: 'meditation' },
  { id: 'new-horizons',       title: 'New Horizons',                 description: 'Embracing the shift in your identity.', category: 'Stories', duration: '7 min', emoji: '🌅', file: 'meditation' },
  { id: 'community-bond',     title: 'The Silent Village',           description: 'Feel the connection to mothers everywhere.', category: 'Stories', duration: '8 min', emoji: '🏘️', file: 'meditation' },
  { id: 'village',            title: 'You Are Not Alone',            description: 'Connection for when the nights feel long and lonely.', category: 'Stories', duration: '7 min', emoji: '🌎', file: 'meditation' },
  // ── Music ──
  { id: 'reset-morning',      title: 'Morning Momentum',             description: 'Set an energetic tone for a busy day ahead.', category: 'Music',   duration: 'Loop',  emoji: '☀️', file: 'focus' },
];

const CATEGORIES = ['All', 'Meditation', 'Affirmations', 'Stories', 'Music'];

export default function MeTimeTab() {
  const { t } = useLanguage();

  // 7 Mama Wellness tips — matches iOS lines 2207-2271
  const TIPS: Tip[] = [
    { emoji: '🧘', title: t('meTime.tipOxygenMaskTitle'),      body: t('meTime.tipOxygenMaskBody') },
    { emoji: '💖', title: t('meTime.tipSelfCompassionTitle'),  body: t('meTime.tipSelfCompassionBody') },
    { emoji: '🌱', title: t('meTime.tipBoundariesTitle'),      body: t('meTime.tipBoundariesBody') },
    { emoji: '🌿', title: t('meTime.tipMicroMomentsTitle'),    body: t('meTime.tipMicroMomentsBody') },
    { emoji: '💤', title: t('meTime.tipSleepTitle'),           body: t('meTime.tipSleepBody') },
    { emoji: '🌸', title: t('meTime.tipMovementTitle'),        body: t('meTime.tipMovementBody') },
    { emoji: '🤝', title: t('meTime.tipSupportTitle'),         body: t('meTime.tipSupportBody') },
  ];

  return (
    <SoundLibrary
      theme="meTime"
      itemType="me_time"
      insightsTitleKey="meTime.mamaWellnessInsights"
      premium={true}
      sounds={SOUNDS}
      categories={CATEGORIES}
      tips={TIPS}
    />
  );
}
