'use client';

// SoundLibrary — shared component for MeTime + SweetDreams tabs.
// Mirrors iOS MeTimeTabView + SweetDreamsTabView (BebaListView.swift) layout EXACTLY:
//
//   1. Now Playing bar (sticky, shown only when an item is playing)
//   2. Control pills row — Preferences + Favourites (with badge count)
//   3. Audio Mixer card (collapsible from Preferences pill — volume + rate sliders)
//   4. Insights card (collapsible, themed tips — "Mama Wellness" or "Expert Sleep")
//   5. Category filter pills (horizontal scroll, themed list)
//   6. Sound cards list — emoji circle + title + truncated desc + category badge + heart + play
//   7. SoundWizardSheet (tap card → full modal with big emoji + Stop/Play/Save 3 round buttons)
//
// Theme prop chooses which translation keys + tip list + Supabase item_type are used.
//
// Premium gate: MeTime is premium (gated). SweetDreams is FREE (no gate).

import { useState, useEffect, useCallback, useRef } from 'react';
import { Heart, Play, Pause, SlidersHorizontal, X, Sparkles, ChevronDown } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRouter } from 'next/navigation';

export interface SoundItem {
  id: string;
  title: string;
  description: string;
  category: string;
  duration: string;
  emoji: string;
  /** Ambient audio file basename (no extension). Maps to /sounds/<folder>/{file}.wav */
  file?: string;
  /** Voice audio file basename (optional). When provided, the wizard exposes an
   *  Ambient ↔ Voice toggle so the user can hear either the ambient bed or the
   *  voiced affirmation/story. */
  voiceFile?: string;
  /** Transcript text shown under the wizard player so deaf/mute users can read
   *  the affirmation. Matches iOS Sweet Dreams "Sleepy Forest Story" pattern. */
  transcript?: string;
}

export interface Tip {
  emoji: string;
  title: string;
  body: string;
}

interface Props {
  // ── Theme config ──
  // 'meTime' → premium-gated, coral accents, Mama Wellness Insights tips
  // 'sweetDreams' → free, blue accents, Expert Sleep Insights tips
  theme: 'meTime' | 'sweetDreams';
  itemType: 'me_time' | 'sweet_dreams';
  insightsTitleKey: string;     // e.g. 'meTime.mamaWellnessInsights'
  premium: boolean;             // true → gate behind isPremium
  sounds: SoundItem[];
  categories: string[];         // first MUST be 'All'
  tips: Tip[];
}

export default function SoundLibrary({ theme, itemType, insightsTitleKey, premium, sounds, categories, tips }: Props) {
  const { user } = useUser();
  const { t } = useLanguage();
  const router = useRouter();

  const isPremiumUser = user?.isPremium || user?.role === 'admin' || user?.role === 'master_admin';
  const isLocked = premium && !isPremiumUser;

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [detailsItem, setDetailsItem] = useState<SoundItem | null>(null);
  const [showMixer, setShowMixer] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [showFavouritesOnly, setShowFavouritesOnly] = useState(false);

  // Audio mixer state — live-applied to the active source.
  // Mirrors iOS Sweet Dreams / Me Time mixer card (BebaListView.swift:1407-1571).
  const [immersion, setImmersion]       = useState(0.5);   // 0..1, blends 0.4..1.0 → volume
  const [volume, setVolume]             = useState(0.8);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [isLooping, setIsLooping]       = useState(true);
  const [sleepRemaining, setSleepRemaining] = useState(0); // seconds left in sleep timer (0 = off)
  const [customTimerText, setCustomTimerText] = useState('');
  // Active audio track when inside the wizard — 'ambient' (default) or 'voice'
  const [activeTrack, setActiveTrack] = useState<'ambient' | 'voice'>('ambient');

  // Sleep timer — auto-pause after N minutes (matches iOS startSleepTimer)
  const sleepTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startSleepTimer = (mins: number) => {
    if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
    setSleepRemaining(mins * 60);
    sleepTimerRef.current = setInterval(() => {
      setSleepRemaining(prev => {
        if (prev <= 1) {
          if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
          // Auto-pause when timer hits zero
          try { sourceRef.current?.stop(); } catch { /* already stopped */ }
          setPlayingId(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };
  const cancelSleepTimer = () => {
    if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
    sleepTimerRef.current = null;
    setSleepRemaining(0);
  };
  // Cleanup on unmount
  useEffect(() => () => { if (sleepTimerRef.current) clearInterval(sleepTimerRef.current); }, []);

  // Web Audio API state — mirrors how the web frontend plays sounds
  // (AudioPlayerSection.tsx: AudioContext → fetch → decodeAudioData → BufferSource).
  // We use this instead of <audio> because iOS Safari WebView has stricter media
  // policies + we get gain/playbackRate control without re-encoding.
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef   = useRef<AudioBufferSourceNode | null>(null);
  const gainRef     = useRef<GainNode | null>(null);

  // Effective volume blends user-set volume with the immersion knob (0.4..1.0).
  // Matches iOS: immersion scales the base volume so subtle/deep is one knob.
  const effectiveVolume = Math.max(0, Math.min(1, volume * (0.4 + immersion * 0.6)));

  useEffect(() => {
    if (gainRef.current && audioCtxRef.current) {
      try { gainRef.current.gain.linearRampToValueAtTime(effectiveVolume, audioCtxRef.current.currentTime + 0.05); } catch { /* node already torn down */ }
    }
    if (sourceRef.current) {
      try { sourceRef.current.playbackRate.value = playbackRate; } catch { /* node already torn down */ }
      try { sourceRef.current.loop = isLooping; } catch { /* node already torn down */ }
    }
  }, [effectiveVolume, playbackRate, isLooping]);

  // ── Favourites — Supabase user_favorites table, item_type discriminator ──
  const loadFavorites = useCallback(async () => {
    if (!user?.id || !user.isRegistered) { setFavoriteIds(new Set()); return; }
    const { data } = await supabase.from('user_favorites')
      .select('item_id')
      .eq('user_id', user.id)
      .eq('item_type', itemType);
    setFavoriteIds(new Set((data || []).map(d => d.item_id)));
  }, [user?.id, user?.isRegistered, itemType]);

  useEffect(() => { loadFavorites(); }, [loadFavorites]);

  const toggleFavorite = async (id: string) => {
    if (!user?.id || !user.isRegistered) { router.push('/login'); return; }
    const isFav = favoriteIds.has(id);
    setFavoriteIds(prev => {
      const next = new Set(prev);
      if (isFav) next.delete(id); else next.add(id);
      return next;
    });
    if (isFav) {
      await supabase.from('user_favorites').delete()
        .eq('user_id', user.id).eq('item_id', id).eq('item_type', itemType);
    } else {
      await supabase.from('user_favorites').insert({ user_id: user.id, item_id: id, item_type: itemType });
    }
  };

  // ── Audio playback — Web Audio API, mirrors iOS AudioManager.swift design.
  // Uses fetch → decodeAudioData → BufferSource → GainNode so we get gain +
  // playbackRate control without re-encoding. Files served from /public/sounds/
  // (same .wav assets used by web + iOS so playback is identical everywhere).
  //
  //   sweetDreams → /sounds/Sweet Dreams Sounds/{file}.wav
  //   meTime      → /sounds/Mama Time Relaxation Sounds/{file}.wav
  //
  // CRITICAL: folder names contain spaces, so the URL MUST be encoded with
  // encodeURI. iOS Safari WebView 16+ rejects bare-space URLs in `fetch`.
  const audioFolder = theme === 'sweetDreams' ? 'Sweet Dreams Sounds' : 'Mama Time Relaxation Sounds';

  const decodedBuffersRef = useRef<Map<string, AudioBuffer>>(new Map());

  const stopAudio = () => {
    try { sourceRef.current?.stop(); } catch { /* already stopped */ }
    try { sourceRef.current?.disconnect(); } catch { /* already disconnected */ }
    try { gainRef.current?.disconnect();   } catch { /* already disconnected */ }
    sourceRef.current = null;
    gainRef.current   = null;
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    setPlayingId(null);
  };

  // iOS Safari unlock: AudioContext stays "suspended" until you play a buffer
  // in the same call stack as the user gesture. A 0.001s silent buffer is the
  // standard trick — once it's played the context is permanently unlocked.
  const ensureAudioContext = async (): Promise<AudioContext | null> => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const W = window as unknown as { webkitAudioContext?: typeof AudioContext };
      const AC = window.AudioContext || W.webkitAudioContext;
      if (!AC) return null;
      audioCtxRef.current = new AC();
      try {
        const silent = audioCtxRef.current.createBuffer(1, 1, 22050);
        const src = audioCtxRef.current.createBufferSource();
        src.buffer = silent;
        src.connect(audioCtxRef.current.destination);
        src.start(0);
      } catch { /* iOS sometimes throws on first start; resume handles it */ }
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      try { await ctx.resume(); } catch { /* ignore */ }
    }
    return ctx;
  };

  const speakFallback = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.volume = volume;
    utter.rate = playbackRate;
    utter.onend = () => setPlayingId(null);
    window.speechSynthesis.speak(utter);
  };

  // `track` (when provided) lets the wizard switch between ambient + voice.
  const togglePlay = async (item: SoundItem, track: 'ambient' | 'voice' = 'ambient') => {
    if (playingId === item.id) { stopAudio(); return; }
    stopAudio();

    // Resolve which file to play
    const fileToPlay = track === 'voice' ? (item.voiceFile || item.file) : item.file;

    // No file mapped → fall back to TTS reading the description (or transcript for voice).
    if (!fileToPlay) {
      speakFallback(track === 'voice' && item.transcript ? item.transcript : item.description);
      setPlayingId(item.id);
      return;
    }

    const ctx = await ensureAudioContext();
    if (!ctx) { speakFallback(item.description); setPlayingId(item.id); return; }

    try {
      let audioBuf = decodedBuffersRef.current.get(fileToPlay);
      if (!audioBuf) {
        const url = encodeURI(`/sounds/${audioFolder}/${fileToPlay}.wav`);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`audio fetch failed (${res.status})`);
        const arrBuf = await res.arrayBuffer();
        audioBuf = await new Promise<AudioBuffer>((resolve, reject) => {
          ctx.decodeAudioData(arrBuf, resolve, reject);
        });
        decodedBuffersRef.current.set(fileToPlay, audioBuf);
      }

      const src  = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = audioBuf;
      // Voice plays once by default (one-shot affirmation); ambient respects loop toggle
      src.loop = track === 'voice' ? false : isLooping;
      src.playbackRate.value = playbackRate;
      gain.gain.value = 0;
      src.connect(gain).connect(ctx.destination);

      sourceRef.current = src;
      gainRef.current   = gain;

      gain.gain.linearRampToValueAtTime(effectiveVolume, ctx.currentTime + 0.5);
      src.start(0);
      setPlayingId(item.id);
    } catch (err) {
      console.warn('Audio playback error', err);
      speakFallback(track === 'voice' && item.transcript ? item.transcript : item.description);
      setPlayingId(item.id);
    }
  };

  useEffect(() => () => stopAudio(), []);

  const filtered = sounds.filter(s => {
    if (showFavouritesOnly && !favoriteIds.has(s.id)) return false;
    if (selectedCategory === 'All') return true;
    return s.category === selectedCategory;
  });

  // ── Premium gate (MeTime only) ──
  if (isLocked) {
    return (
      <div className="flex flex-col items-center py-16 gap-4 px-4">
        <div className="w-16 h-16 rounded-2xl bg-[#F28C82]/10 flex items-center justify-center">
          <Sparkles size={32} color="#F28C82" />
        </div>
        <h3 className="text-base font-bold text-[#4A2C2A]">{t('dashboard.meTime')}</h3>
        <p className="text-sm text-[#4A2C2A]/60 text-center">{t('meTime.premiumDesc')}</p>
        <button type="button" onClick={() => router.push('/premium')}
          className="px-6 py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95 transition-transform">
          {t('common.upgradeToPremium')}
        </button>
      </div>
    );
  }

  const playingItem = sounds.find(s => s.id === playingId);

  return (
    <div className="space-y-4">
      {/* ── 1. Now Playing bar (sticky, shown only when playing) ── */}
      {playingItem && (
        <div className="bg-white rounded-2xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] p-3 flex items-center gap-3 animate-[slideDown_0.25s_ease-out]">
          <span className="text-2xl">{playingItem.emoji}</span>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-[#4A2C2A] truncate">{playingItem.title}</p>
            <p className="text-[11px] text-[#4A2C2A]/55 truncate">{t('soundLib.nowPlaying')}</p>
          </div>
          <button type="button" onClick={stopAudio} aria-label={t('soundLib.stop')}
            className="w-9 h-9 rounded-full bg-[#F28C82] flex items-center justify-center active:scale-95">
            <Pause size={14} color="#FFFFFF" fill="#FFFFFF" />
          </button>
        </div>
      )}

      {/* ── 2. Control pills — Preferences + Favourites (with count badge) ── */}
      <div className="flex items-center gap-2">
        <ControlPill
          icon={<SlidersHorizontal size={13} strokeWidth={2.2} />}
          label={t('sweetDreams.preferences')}
          active={showMixer}
          onClick={() => setShowMixer(v => !v)}
        />
        <div className="relative">
          <ControlPill
            icon={<Heart size={13} strokeWidth={2.2} fill={showFavouritesOnly ? '#F28C82' : 'none'} />}
            label={t('sweetDreams.favourites')}
            active={showFavouritesOnly}
            onClick={() => setShowFavouritesOnly(v => !v)}
          />
          {favoriteIds.size > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F28C82] text-white text-[9px] font-bold flex items-center justify-center">
              {favoriteIds.size}
            </span>
          )}
        </div>
      </div>

      {/* ── 3. Audio Mixer card — full iOS parity (BebaListView.swift:1407-1571) ──
          IMMERSION (teal) · VOLUME (coral) · TEMPO (coral capsule) · DURATION (timer presets) · CYCLE (Once/Loop) */}
      {showMixer && (
        <div className="bg-white rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.06)] p-4 space-y-3 animate-[slideDown_0.25s_ease-out]">
          {/* Header */}
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-bold text-[#4A2C2A]">{t('meTime.audioMixer') || 'Audio Mixer'}</p>
            <button type="button" onClick={() => setShowMixer(false)} aria-label={t('common.close')}>
              <X size={14} color="rgba(74,44,42,0.4)" />
            </button>
          </div>
          <div className="h-px bg-[#F5E5DD]" />

          {/* IMMERSION */}
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-[13px]" aria-hidden="true">🌊</span>
              <span className="flex-1 text-[12px] font-bold text-[#4A2C2A]">{t('meTime.immersion') || 'IMMERSION'}</span>
              <span className="text-[11px] text-[#4A2C2A]/50">{Math.round(immersion * 100)}%</span>
            </div>
            <p className="text-[10px] text-[#4A2C2A]/45 mb-1.5">{t('meTime.immersionDesc') || 'Adjust the depth of the ambient soundscape'}</p>
            <input
              type="range" min={0} max={1} step={0.05} value={immersion}
              onChange={e => setImmersion(parseFloat(e.target.value))}
              aria-label={t('meTime.immersion') || 'Immersion'}
              className="w-full h-1.5 rounded-full appearance-none accent-[#A5C9A4]"
            />
          </div>
          <div className="h-px bg-[#F5E5DD]" />

          {/* VOLUME */}
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-[13px]" aria-hidden="true">🔊</span>
              <span className="flex-1 text-[12px] font-bold text-[#4A2C2A]">{t('meTime.volume') || 'VOLUME'}</span>
              <span className="text-[11px] text-[#4A2C2A]/50">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range" min={0} max={1} step={0.05} value={volume}
              onChange={e => setVolume(parseFloat(e.target.value))}
              aria-label={t('meTime.volume') || 'Volume'}
              className="w-full h-1.5 rounded-full appearance-none accent-[#F28C82]"
            />
          </div>
          <div className="h-px bg-[#F5E5DD]" />

          {/* TEMPO */}
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-[13px]" aria-hidden="true">⏱</span>
              <span className="flex-1 text-[12px] font-bold text-[#4A2C2A]">{t('meTime.tempo') || 'TEMPO'}</span>
              <span className="text-[11px] font-semibold text-[#F28C82] px-2 py-0.5 rounded-full bg-[#F28C82]/15">
                {playbackRate.toFixed(2)}x
              </span>
            </div>
            <input
              type="range" min={0.5} max={2.0} step={0.25} value={playbackRate}
              onChange={e => setPlaybackRate(parseFloat(e.target.value))}
              aria-label={t('meTime.tempo') || 'Tempo'}
              className="w-full h-1.5 rounded-full appearance-none accent-[#F28C82]"
            />
            <div className="flex justify-between text-[9px] text-[#4A2C2A]/35 mt-0.5 px-0.5">
              <span>0.5x</span><span>1x</span><span>1.5x</span><span>2x</span>
            </div>
          </div>
          <div className="h-px bg-[#F5E5DD]" />

          {/* DURATION — preset pills + custom min field + countdown */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <span className="text-[13px]" aria-hidden="true">💤</span>
              <span className="flex-1 text-[12px] font-bold text-[#4A2C2A]">{t('meTime.duration') || 'DURATION'}</span>
              {sleepRemaining > 0 && (
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-[#F28C82]">
                    {`${Math.floor(sleepRemaining / 60)}:${String(sleepRemaining % 60).padStart(2, '0')}`}
                  </span>
                  <button type="button" onClick={cancelSleepTimer} aria-label="Cancel timer">
                    <X size={11} color="rgba(74,44,42,0.4)" />
                  </button>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[15, 30, 45, 60, 90].map(mins => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => startSleepTimer(mins)}
                  className="px-2.5 py-1 rounded-full bg-[#F5E5DD]/60 text-[#4A2C2A] text-[11px] font-medium active:scale-95"
                >
                  {mins}m
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 mt-2">
              <input
                type="number" inputMode="numeric" min={1} max={480}
                value={customTimerText}
                onChange={e => setCustomTimerText(e.target.value.replace(/\D/g, ''))}
                placeholder={t('meTime.customMins') || 'Custom (mins)'}
                aria-label={t('meTime.customMins') || 'Custom timer'}
                className="flex-1 max-w-[130px] bg-[#F5E5DD]/40 rounded-lg px-2.5 py-1.5 text-[12px] text-[#4A2C2A] outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const mins = parseInt(customTimerText, 10);
                  if (Number.isFinite(mins) && mins > 0) {
                    startSleepTimer(mins);
                    setCustomTimerText('');
                  }
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#F28C82] text-white text-[11px] font-semibold active:scale-95"
              >
                {t('meTime.set') || 'Set'}
              </button>
            </div>
          </div>
          <div className="h-px bg-[#F5E5DD]" />

          {/* CYCLE — Once / Loop */}
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="text-[13px]" aria-hidden="true">🔁</span>
              <span className="text-[12px] font-bold text-[#4A2C2A]">{t('meTime.cycleConfiguration') || 'CYCLE'}</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsLooping(false)}
                className={`px-4 py-1.5 rounded-full text-[12px] font-semibold transition-all ${
                  !isLooping ? 'bg-[#F28C82] text-white' : 'bg-[#F5E5DD]/50 text-[#4A2C2A]'
                }`}
              >
                ▶ {t('meTime.once') || 'Once'}
              </button>
              <button
                type="button"
                onClick={() => setIsLooping(true)}
                className={`px-4 py-1.5 rounded-full text-[12px] font-semibold transition-all ${
                  isLooping ? 'bg-[#F28C82] text-white' : 'bg-[#F5E5DD]/50 text-[#4A2C2A]'
                }`}
              >
                🔁 {t('meTime.loop') || 'Loop'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 4. Insights card (collapsible) ── */}
      <InsightsCard
        titleKey={insightsTitleKey}
        tips={tips}
        showInsights={showInsights}
        onToggle={() => setShowInsights(v => !v)}
        t={t}
      />

      {/* ── 5. Category filter pills (horizontal scroll) ── */}
      <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-3 px-3">
        {categories.map(cat => {
          const isActive = selectedCategory === cat;
          // Translation key resolution: cat 'All' → babyNames.all; others → theme.category.<NoSpaces>
          const labelKey = cat === 'All' ? 'babyNames.all' : `${theme}.category.${cat.replace(/\s/g, '')}`;
          const label = t(labelKey);
          // Fallback to literal cat if translation returns the key unchanged
          const displayLabel = label === labelKey ? cat : label;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all ${
                isActive
                  ? 'bg-[#F28C82] text-white'
                  : 'bg-[#F5E5DD]/60 text-[#4A2C2A]'
              }`}
            >
              {displayLabel}
            </button>
          );
        })}
      </div>

      {/* ── 6. Sound cards list ── */}
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-[#4A2C2A]/40">
              {showFavouritesOnly ? t('soundLib.noFavourites') : t('soundLib.noResults')}
            </p>
          </div>
        ) : (
          filtered.map(item => (
            <SoundCard
              key={item.id}
              item={item}
              isFavourite={favoriteIds.has(item.id)}
              isPlaying={playingId === item.id}
              onTap={() => setDetailsItem(item)}
              onFavouriteTap={() => toggleFavorite(item.id)}
              onPlayTap={() => togglePlay(item)}
            />
          ))
        )}
      </div>

      {/* ── 7. SoundWizardSheet — tap card opens full modal player ── */}
      {detailsItem && (
        <PlayerSheet
          item={detailsItem}
          isFavourite={favoriteIds.has(detailsItem.id)}
          isPlaying={playingId === detailsItem.id}
          activeTrack={activeTrack}
          onTrackChange={(track) => {
            setActiveTrack(track);
            // If currently playing, switch to the chosen track immediately
            if (detailsItem && playingId === detailsItem.id) {
              stopAudio();
              setTimeout(() => togglePlay(detailsItem, track), 50);
            }
          }}
          onClose={() => { stopAudio(); setDetailsItem(null); }}
          onPlay={() => togglePlay(detailsItem, activeTrack)}
          onFavouriteTap={() => toggleFavorite(detailsItem.id)}
          // Pass mixer state for the in-wizard collapsible mixer (matches iOS layout)
          mixerProps={{
            immersion, setImmersion,
            volume, setVolume,
            playbackRate, setPlaybackRate,
            isLooping, setIsLooping,
            sleepRemaining, startSleepTimer, cancelSleepTimer,
            customTimerText, setCustomTimerText,
          }}
          t={t}
        />
      )}
    </div>
  );
}

// ── Pill button used for Preferences + Favourites ──
function ControlPill({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-semibold transition-all active:scale-95 ${
        active
          ? 'bg-[#F28C82] text-white shadow-[0_2px_6px_rgba(242,140,130,0.35)]'
          : 'bg-white text-[#4A2C2A] shadow-[0_2px_4px_rgba(0,0,0,0.05)]'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

// ── Slider row in mixer card ──
function SliderRow({ label, value, min, max, step, onChange, suffix }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; suffix: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[12px] text-[#4A2C2A]/70">{label}</span>
        <span className="text-[12px] font-semibold text-[#F28C82]">{suffix}</span>
      </div>
      <input
        type="range"
        min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        aria-label={label}
        className="w-full h-1.5 rounded-full bg-[#F5E5DD] appearance-none accent-[#F28C82]"
      />
    </div>
  );
}

// ── Insights card (collapsible tips list) — iOS lines 2207-2271 pattern ──
function InsightsCard({ titleKey, tips, showInsights, onToggle, t }: {
  titleKey: string; tips: Tip[]; showInsights: boolean; onToggle: () => void; t: (k: string) => string;
}) {
  return (
    <div
      className="rounded-2xl p-3 border border-[#F28C82]/12 shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
      style={{ background: 'linear-gradient(135deg, rgba(242,140,130,0.04), rgba(255,255,255,1))' }}
    >
      <button type="button" onClick={onToggle} className="w-full flex items-center gap-1.5">
        <Heart size={14} color="#F28C82" fill="#F28C82" />
        <span className="text-[15px] font-bold text-[#4A2C2A]">{t(titleKey)}</span>
        <span className="flex-1" />
        <ChevronDown
          size={13}
          color="#4A2C2A"
          strokeWidth={2.2}
          className={`opacity-40 transition-transform duration-200 ${showInsights ? 'rotate-180' : ''}`}
        />
        {!showInsights && (
          <span className="text-[10px] font-medium text-[#F28C82]/70 px-2 py-0.5 rounded-full bg-[#F28C82]/8">
            {t('meTime.tipsCount').replace('{{n}}', String(tips.length))}
          </span>
        )}
      </button>
      {showInsights && (
        <div className="mt-3 pt-3 border-t border-[#F5E5DD] space-y-3 animate-[slideDown_0.25s_ease-out]">
          {tips.map((tip, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <span className="text-[22px] leading-none flex-shrink-0 w-8 text-center">{tip.emoji}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-[#4A2C2A]">{tip.title}</p>
                <p className="text-[12px] text-[#4A2C2A]/65 leading-relaxed">{tip.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Individual sound card row ── matches iOS SweetDreamCard.
// Structure: ONE tappable left region (the dedicated open-wizard button containing
// emoji + title + description) + 2 separate small buttons (heart + play) as
// SIBLINGS, not children. This avoids the invalid "nested interactive controls"
// pattern which made taps unreliable on mobile browsers.
function SoundCard({ item, isFavourite, isPlaying, onTap, onFavouriteTap, onPlayTap }: {
  item: SoundItem; isFavourite: boolean; isPlaying: boolean;
  onTap: () => void; onFavouriteTap: () => void; onPlayTap: () => void;
}) {
  return (
    <div className="w-full bg-white rounded-2xl shadow-[0_3px_8px_rgba(0,0,0,0.05)] p-3 flex items-center gap-3 active:scale-[0.99] transition-transform">
      {/* Open-wizard tappable area — emoji + title + description.
          A real <button> so keyboard/screen-reader users get standard interaction. */}
      <button
        type="button"
        onClick={onTap}
        aria-label={item.title}
        className="flex-1 min-w-0 flex items-center gap-3 text-left active:opacity-80"
      >
        <div className="w-12 h-12 rounded-full bg-[#F28C82]/8 flex items-center justify-center flex-shrink-0">
          <span className="text-[26px] leading-none">{item.emoji}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#4A2C2A] truncate">{item.title}</p>
          <p className="text-[12px] text-[#4A2C2A]/55 truncate">{item.description}</p>
          <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#F28C82]/10 text-[10px] font-semibold text-[#F28C82]">
            {item.category}
          </span>
        </div>
      </button>

      {/* Heart favourite — sibling, not nested */}
      <button
        type="button"
        onClick={onFavouriteTap}
        aria-label={isFavourite ? 'Unfavorite' : 'Favorite'}
        className="p-1.5 active:scale-90 flex-shrink-0"
      >
        <Heart size={18} color={isFavourite ? '#F28C82' : '#4A2C2A'} fill={isFavourite ? '#F28C82' : 'none'} className={isFavourite ? '' : 'opacity-40'} />
      </button>

      {/* Play circle — sibling, not nested */}
      <button
        type="button"
        onClick={onPlayTap}
        aria-label={isPlaying ? 'Stop' : 'Play'}
        className="w-10 h-10 rounded-full bg-[#F28C82]/15 flex items-center justify-center active:scale-90 flex-shrink-0"
      >
        {isPlaying
          ? <Pause size={14} color="#F28C82" fill="#F28C82" />
          : <Play size={14} color="#F28C82" fill="#F28C82" className="ml-0.5" />}
      </button>
    </div>
  );
}

// ── Player sheet — full iOS-parity wizard window ───────────────────────────
// Top: Ambient / Voice toggle (when voiceFile present)
// Big emoji circle + title + category + desc
// 3 round action buttons: Stop · Play/Pause · Saved
// Audio Mixer accordion (IMMERSION/VOLUME/TEMPO/DURATION/CYCLE)
// Transcript card (when transcript provided)
interface MixerProps {
  immersion: number;        setImmersion:        (v: number) => void;
  volume: number;           setVolume:           (v: number) => void;
  playbackRate: number;     setPlaybackRate:     (v: number) => void;
  isLooping: boolean;       setIsLooping:        (v: boolean) => void;
  sleepRemaining: number;   startSleepTimer:     (mins: number) => void; cancelSleepTimer: () => void;
  customTimerText: string;  setCustomTimerText:  (v: string) => void;
}
function PlayerSheet({
  item, isFavourite, isPlaying, activeTrack, onTrackChange,
  onClose, onPlay, onFavouriteTap, mixerProps, t,
}: {
  item: SoundItem;
  isFavourite: boolean;
  isPlaying: boolean;
  activeTrack: 'ambient' | 'voice';
  onTrackChange: (track: 'ambient' | 'voice') => void;
  onClose: () => void;
  onPlay: () => void;
  onFavouriteTap: () => void;
  mixerProps: MixerProps;
  t: (k: string) => string;
}) {
  const [showMixer, setShowMixer] = useState(false);
  const hasVoice = !!item.voiceFile;
  const hasTranscript = !!item.transcript;

  // Lock body scroll while the player sheet is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] bg-black/30 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl relative overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
        onTouchMove={e => e.stopPropagation()}
        // eslint-disable-next-line react/forbid-dom-props -- viewport-driven sizing
        style={{ width: 'min(100vw, 460px)', height: 'min(92dvh, 820px)' }}
      >
        {/* Close button top-right */}
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-[#4A2C2A]/8 flex items-center justify-center active:scale-90"
        >
          <X size={16} color="#4A2C2A" />
        </button>

        <div className="flex-1 overflow-y-auto px-5 pt-5 pb-6 space-y-4">

          {/* ── Ambient ⇄ Voice toggle (only when voiceFile exists) ── */}
          {hasVoice && (
            <div className="flex justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => onTrackChange('ambient')}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-semibold transition-all ${
                  activeTrack === 'ambient' ? 'bg-[#F28C82] text-white' : 'bg-[#F5E5DD]/60 text-[#4A2C2A]'
                }`}
              >
                🎵 {t('soundLib.ambient') || 'Ambient'}
              </button>
              <button
                type="button"
                onClick={() => onTrackChange('voice')}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-semibold transition-all ${
                  activeTrack === 'voice' ? 'bg-[#F28C82] text-white' : 'bg-[#F5E5DD]/60 text-[#4A2C2A]'
                }`}
              >
                🎙️ {t('soundLib.voice') || 'Voice'}
              </button>
            </div>
          )}

          {/* Big emoji circle */}
          <div className="flex flex-col items-center gap-2.5">
            <div className="w-24 h-24 rounded-full bg-[#F28C82]/10 flex items-center justify-center">
              <span className="text-[52px] leading-none">{item.emoji}</span>
            </div>
            <h3 className="text-[19px] font-bold text-[#4A2C2A] text-center">{item.title}</h3>
            <span className="px-3 py-1 rounded-full bg-[#F28C82]/12 text-[10px] font-semibold text-[#F28C82]">
              {item.category}
            </span>
            <p className="text-[13px] text-[#4A2C2A]/65 text-center leading-relaxed px-2">{item.description}</p>
          </div>

          {/* 3 round buttons: Stop · Play · Save (Saved) */}
          <div className="flex items-center justify-center gap-7 mt-2">
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => { if (isPlaying) onPlay(); }}
                aria-label={t('soundLib.stop')}
                className="w-12 h-12 rounded-full bg-[#F28C82]/12 flex items-center justify-center active:scale-95"
              >
                {/* eslint-disable-next-line react/forbid-dom-props -- decorative square stop icon */}
                <div className="w-3 h-3 bg-[#4A2C2A] rounded-sm" />
              </button>
              <span className="text-[10px] text-[#4A2C2A]/65">{t('soundLib.stop')}</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={onPlay}
                aria-label={isPlaying ? t('soundLib.pause') : t('soundLib.play')}
                className="w-[68px] h-[68px] rounded-full bg-[#F28C82] flex items-center justify-center shadow-[0_6px_16px_rgba(242,140,130,0.45)] active:scale-95"
              >
                {isPlaying
                  ? <Pause size={26} color="#FFFFFF" fill="#FFFFFF" />
                  : <Play size={26} color="#FFFFFF" fill="#FFFFFF" className="ml-1" />}
              </button>
              <span className="text-[10px] text-[#4A2C2A]/65">{isPlaying ? t('soundLib.pause') : t('soundLib.play')}</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={onFavouriteTap}
                aria-label={isFavourite ? t('soundLib.unsave') : t('soundLib.save')}
                className="w-12 h-12 rounded-full bg-[#F28C82]/12 flex items-center justify-center active:scale-95"
              >
                <Heart size={18} color={isFavourite ? '#F28C82' : '#4A2C2A'} fill={isFavourite ? '#F28C82' : 'none'} />
              </button>
              <span className="text-[10px] text-[#4A2C2A]/65">
                {isFavourite ? (t('soundLib.saved') || 'Saved') : t('soundLib.save')}
              </span>
            </div>
          </div>

          {/* ── Audio Mixer accordion ──────────────────────────────────── */}
          <button
            type="button"
            onClick={() => setShowMixer(v => !v)}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-2xl bg-[#F5E5DD]/35 text-[#4A2C2A] active:opacity-80"
          >
            <span className="text-[12px]">🎚</span>
            <span className="text-[13px] font-semibold flex-1 text-left">
              🎙️ {t('meTime.audioMixer') || 'Audio Mixer'}
            </span>
            <ChevronDown size={12} className={`transition-transform ${showMixer ? 'rotate-180' : ''}`} />
          </button>
          {showMixer && <EmbeddedMixer {...mixerProps} t={t} />}

          {/* ── Transcript card (when provided) ──────────────────────── */}
          {hasTranscript && (
            <div className="bg-[#F28C82]/6 rounded-2xl p-3 space-y-1.5 border border-[#F28C82]/10">
              <p className="text-[12px] font-bold text-[#4A2C2A] flex items-center gap-1.5">
                <span>📝</span>
                <span>{t('soundLib.transcript') || 'Transcript'}</span>
              </p>
              <p className="text-[13px] text-[#4A2C2A]/80 leading-relaxed italic">
                {item.transcript}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Embedded mixer (used inside PlayerSheet accordion) — same controls as the
// top-of-list mixer, but a compact variant matching iOS wizard layout.
function EmbeddedMixer({
  immersion, setImmersion, volume, setVolume, playbackRate, setPlaybackRate,
  isLooping, setIsLooping, sleepRemaining, startSleepTimer, cancelSleepTimer,
  customTimerText, setCustomTimerText, t,
}: MixerProps & { t: (k: string) => string }) {
  return (
    <div className="bg-white rounded-2xl border border-[#F5E5DD] p-3.5 space-y-2.5">
      {/* IMMERSION */}
      <div>
        <div className="flex items-center gap-1.5 mb-1">
          <span className="text-[12px]" aria-hidden="true">🌊</span>
          <span className="flex-1 text-[11px] font-bold text-[#4A2C2A]">{t('meTime.immersion') || 'IMMERSION'}</span>
          <span className="text-[10px] text-[#4A2C2A]/50">{Math.round(immersion * 100)}%</span>
        </div>
        <input type="range" min={0} max={1} step={0.05} value={immersion}
          onChange={e => setImmersion(parseFloat(e.target.value))}
          aria-label="Immersion"
          className="w-full h-1.5 appearance-none accent-[#A5C9A4]" />
      </div>
      {/* VOLUME */}
      <div>
        <div className="flex items-center gap-1.5 mb-1">
          <span className="text-[12px]" aria-hidden="true">🔊</span>
          <span className="flex-1 text-[11px] font-bold text-[#4A2C2A]">{t('meTime.volume') || 'VOLUME'}</span>
          <span className="text-[10px] text-[#4A2C2A]/50">{Math.round(volume * 100)}%</span>
        </div>
        <input type="range" min={0} max={1} step={0.05} value={volume}
          onChange={e => setVolume(parseFloat(e.target.value))}
          aria-label="Volume"
          className="w-full h-1.5 appearance-none accent-[#F28C82]" />
      </div>
      {/* TEMPO */}
      <div>
        <div className="flex items-center gap-1.5 mb-1">
          <span className="text-[12px]" aria-hidden="true">⏱</span>
          <span className="flex-1 text-[11px] font-bold text-[#4A2C2A]">{t('meTime.tempo') || 'TEMPO'}</span>
          <span className="text-[10px] font-semibold text-[#F28C82] px-1.5 py-0.5 rounded-full bg-[#F28C82]/15">
            {playbackRate.toFixed(2)}x
          </span>
        </div>
        <input type="range" min={0.5} max={2.0} step={0.25} value={playbackRate}
          onChange={e => setPlaybackRate(parseFloat(e.target.value))}
          aria-label="Tempo"
          className="w-full h-1.5 appearance-none accent-[#F28C82]" />
      </div>
      {/* DURATION */}
      <div>
        <div className="flex items-center gap-1.5 mb-1.5">
          <span className="text-[12px]" aria-hidden="true">💤</span>
          <span className="flex-1 text-[11px] font-bold text-[#4A2C2A]">{t('meTime.duration') || 'DURATION'}</span>
          {sleepRemaining > 0 && (
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-semibold text-[#F28C82]">
                {`${Math.floor(sleepRemaining / 60)}:${String(sleepRemaining % 60).padStart(2, '0')}`}
              </span>
              <button type="button" onClick={cancelSleepTimer} aria-label="Cancel timer">
                <X size={10} color="rgba(74,44,42,0.4)" />
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[15, 30, 45, 60, 90].map(mins => (
            <button key={mins} type="button" onClick={() => startSleepTimer(mins)}
              className="px-2.5 py-0.5 rounded-full bg-[#F5E5DD]/60 text-[#4A2C2A] text-[10px] font-medium active:scale-95">
              {mins}m
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 mt-2">
          <input type="number" inputMode="numeric" min={1} max={480}
            value={customTimerText}
            onChange={e => setCustomTimerText(e.target.value.replace(/\D/g, ''))}
            placeholder="Custom (mins)"
            aria-label="Custom timer"
            className="flex-1 max-w-[110px] bg-[#F5E5DD]/40 rounded-lg px-2 py-1 text-[11px] text-[#4A2C2A] outline-none" />
          <button type="button" onClick={() => {
            const mins = parseInt(customTimerText, 10);
            if (Number.isFinite(mins) && mins > 0) { startSleepTimer(mins); setCustomTimerText(''); }
          }}
            className="px-3 py-1 rounded-full bg-[#F28C82] text-white text-[10px] font-semibold active:scale-95">
            {t('meTime.set') || 'Set'}
          </button>
        </div>
      </div>
      {/* CYCLE */}
      <div>
        <div className="flex items-center gap-1.5 mb-1.5">
          <span className="text-[12px]" aria-hidden="true">🔁</span>
          <span className="text-[11px] font-bold text-[#4A2C2A]">{t('meTime.cycleConfiguration') || 'CYCLE'}</span>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setIsLooping(false)}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
              !isLooping ? 'bg-[#F28C82] text-white' : 'bg-[#F5E5DD]/50 text-[#4A2C2A]'
            }`}>
            ▶ {t('meTime.once') || 'Once'}
          </button>
          <button type="button" onClick={() => setIsLooping(true)}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
              isLooping ? 'bg-[#F28C82] text-white' : 'bg-[#F5E5DD]/50 text-[#4A2C2A]'
            }`}>
            🔁 {t('meTime.loop') || 'Loop'}
          </button>
        </div>
      </div>
    </div>
  );
}
