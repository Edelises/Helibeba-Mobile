'use client';

// SweetDreamsTab — wraps the shared SoundLibrary with SweetDreams theme.
// • FREE feature (NOT premium-gated, matches iOS BebaListView.swift)
// • Categories: All / Nature / White Noise / Lullaby / Ambient / Stories
// • Expert Sleep Insights tips
// • user_favorites.item_type = 'sweet_dreams'
//
// CRITICAL: sound IDs + audio file names MUST match iOS (BebaListView.swift:1084-1151)
// EXACTLY, otherwise favourites set on iOS won't appear as favourited on mobile.

import SoundLibrary, { SoundItem, Tip } from '@/components/shared/SoundLibrary';
import { useLanguage } from '@/contexts/LanguageContext';

const SOUNDS: SoundItem[] = [
  // ── Nature ──
  { id: 'rain-roof',   title: 'Rain on Roof',     description: 'Patters of rain on a cozy rooftop.',                             category: 'Nature',      duration: 'Loop',   emoji: '🏠', file: 'rain' },
  { id: 'ocean',       title: 'Distant Ocean',    description: 'Deep, resonant wave patterns that mask disruptive noises.',     category: 'Nature',      duration: 'Loop',   emoji: '🌊', file: 'ocean' },
  { id: 'stream',      title: 'Mountain Stream',  description: 'Crisp, flowing water over smooth river stones.',                 category: 'Nature',      duration: 'Loop',   emoji: '🏔️', file: 'ocean' },
  { id: 'meadow',      title: 'Sleepy Meadow',    description: 'Tranquil summer field with gentle wind rustles.',                category: 'Nature',      duration: 'Loop',   emoji: '🌾', file: 'focus' },
  { id: 'summer-rain', title: 'Summer Rain',      description: 'Light, refreshing rain with distant soft thunder.',              category: 'Nature',      duration: 'Loop',   emoji: '🌦️', file: 'rain' },
  { id: 'whale',       title: 'Whale Songs',      description: 'Majestic, deep-sea calls from the ocean depths.',                category: 'Nature',      duration: 'Loop',   emoji: '🐋', file: 'ocean' },
  { id: 'night-owl',   title: 'Night Owl',        description: 'A comforting soundscape of a quiet nocturnal forest.',           category: 'Nature',      duration: 'Loop',   emoji: '🦉', file: 'white_noise' },
  // ── White Noise ──
  { id: 'shush',       title: 'Gentle Shushing',  description: 'Rhythmic white noise that mimics the comforting pulse of the womb.', category: 'White Noise', duration: 'Loop', emoji: '🤫', file: 'shush' },
  { id: 'cosmic',      title: 'Cosmic Hum',       description: 'Infinite, space-age ambient blanket.',                            category: 'White Noise', duration: 'Loop',   emoji: '🪐', file: 'white_noise' },
  { id: 'static',      title: 'Static Cloud',     description: 'Pure white noise refined for sensitive ears.',                    category: 'White Noise', duration: 'Loop',   emoji: '☁️', file: 'lullaby' },
  { id: 'soft-fan',    title: 'Soft Fan',         description: 'A consistent, low-frequency hum for focus and sleep.',            category: 'White Noise', duration: 'Loop',   emoji: '💨', file: 'shush' },
  // ── Lullaby ──
  { id: 'lullaby',     title: 'Humming Lullaby',  description: 'Soft, wordless melodies that promote emotional bonding.',        category: 'Lullaby',     duration: 'Loop',   emoji: '🎵', file: 'lullaby' },
  { id: 'chimes',      title: 'Wind Chimes',      description: 'Delicate, ethereal metallic tones in a soft breeze.',             category: 'Lullaby',     duration: 'Loop',   emoji: '🎐', file: 'meditation' },
  // ── Ambient ──
  { id: 'campfire',    title: 'Campfire Crackle', description: 'Warm, snapping wood embers in a quiet night.',                    category: 'Ambient',     duration: 'Loop',   emoji: '🔥', file: 'rain' },
  { id: 'heartland',   title: 'Heartland Beats',  description: 'Synchronized pulses for deep relaxation.',                        category: 'Ambient',     duration: 'Loop',   emoji: '🥁', file: 'ocean' },
  { id: 'cat',         title: 'Purring Cat',      description: 'The soothing vibration of a happy feline.',                       category: 'Ambient',     duration: 'Loop',   emoji: '🐱', file: 'rain' },
  { id: 'womb',        title: 'Womb Pulse',       description: 'The steady, comforting heartbeat from the inside.',               category: 'Ambient',     duration: 'Loop',   emoji: '❤️', file: 'shush' },
  { id: 'train',       title: 'Train Journey',    description: 'Rhythmic chuffs of a distant vintage train.',                     category: 'Ambient',     duration: 'Loop',   emoji: '🚂', file: 'focus' },
  { id: 'zen-bells',   title: 'Zen Bells',        description: 'Occasional, resonant bell tones for peace.',                      category: 'Ambient',     duration: 'Loop',   emoji: '🔔', file: 'meditation' },
  // ── Stories ──
  { id: 'story',       title: 'Sleepy Forest Story', description: 'A soothing, whispered narrative for deep sleep.',              category: 'Stories',     duration: '5 min',  emoji: '🐰', file: 'focus',
    transcript: 'Once upon a time, in a forest of soft clouds and silver leaves, a little bunny began to yawn. The stars sparkled like diamonds through the trees, whispering a quiet song of sleep. Close your eyes, little one, and drift away into the gentle night. You are safe, you are warm, and you are loved.' },
];

const CATEGORIES = ['All', 'Nature', 'White Noise', 'Lullaby', 'Ambient', 'Stories'];

export default function SweetDreamsTab() {
  const { t } = useLanguage();

  // 7 Expert Sleep Insights tips
  const TIPS: Tip[] = [
    { emoji: '🌙', title: t('sweetDreams.tipBedtimeTitle'),    body: t('sweetDreams.tipBedtimeBody') },
    { emoji: '🛏️', title: t('sweetDreams.tipEnvironmentTitle'), body: t('sweetDreams.tipEnvironmentBody') },
    { emoji: '🥱', title: t('sweetDreams.tipDrowsyTitle'),     body: t('sweetDreams.tipDrowsyBody') },
    { emoji: '🌅', title: t('sweetDreams.tipNapsTitle'),       body: t('sweetDreams.tipNapsBody') },
    { emoji: '🎵', title: t('sweetDreams.tipWhiteNoiseTitle'), body: t('sweetDreams.tipWhiteNoiseBody') },
    { emoji: '👶', title: t('sweetDreams.tipSwaddleTitle'),    body: t('sweetDreams.tipSwaddleBody') },
    { emoji: '💤', title: t('sweetDreams.tipRegressionTitle'), body: t('sweetDreams.tipRegressionBody') },
  ];

  return (
    <SoundLibrary
      theme="sweetDreams"
      itemType="sweet_dreams"
      insightsTitleKey="sweetDreams.expertSleepInsights"
      premium={false}
      sounds={SOUNDS}
      categories={CATEGORIES}
      tips={TIPS}
    />
  );
}
