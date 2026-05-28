'use client';

// SetupView replica — mirrors iOS SetupView.swift exactly.
// • Calendar + heart icons at 44pt with 12px gap
// • titleLarge title + bodyMedium brown/65 subtitle
// • ALL fields inside a SINGLE white form card (shadow black/0.08 radius 16 y 6)
// • Each field: icon (coral, 14pt) + label (bodySmall, semibold, brown) ABOVE input
// • Inputs: 2px stroke heliBebaBeige on white, 16px corner, 14pt vertical padding
// • Gender buttons: 3 horizontal capsules (boy/girl/surprise), coral when selected
// • Continue button: full-width capsule at bottom with arrow-right icon
// Saves to `users` table (registered) AND localStorage (always)

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, Heart, ChevronDown, ChevronUp, ArrowRight, User as UserIcon, HelpCircle } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useUser } from '@/contexts/UserContext';
import { supabase } from '@/lib/supabase';

type Gender = 'boy' | 'girl' | 'surprise' | '';

export default function SetupPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const { user, refreshUser } = useUser();

  const [dueDate, setDueDate] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [babyName, setBabyName] = useState('');
  const [gender, setGender] = useState<Gender>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Button enabled when at least one of (dueDate, firstName, babyName) is filled — matches iOS exactly
  const canContinue = dueDate !== '' || firstName.trim() !== '' || babyName.trim() !== '';

  const handleContinue = async () => {
    setSaving(true);
    setError('');
    try {
      // Always persist to localStorage so guests retain setup data offline
      const localData = {
        firstName: firstName.trim(),
        babyName: babyName.trim(),
        babyGender: gender,
        dueDate,
        hasVisited: true,
        languageCode: localStorage.getItem('userLanguage') || 'en',
      };
      localStorage.setItem('helibeba_user_data', JSON.stringify(localData));

      // Registered users → mirror to Supabase users table
      if (user?.isRegistered && user.id) {
        await supabase.from('users').update({
          first_name: firstName.trim() || undefined,
          baby_name:  babyName.trim()  || undefined,
          baby_gender: gender          || undefined,
          due_date:   dueDate          || undefined,
        }).eq('id', user.id);
        await refreshUser();
      }

      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.couldNotSave'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="splash-bg flex flex-col h-full">
      <div className="flex-1 page-scroll px-4 pt-safe">
        {/* ── Header — 44pt calendar + heart side-by-side, then title + subtitle ── */}
        <div className="flex flex-col items-center gap-2 pt-6 pb-6">
          <div className="flex items-center gap-3 mb-2">
            <Calendar size={44} color="#F28C82" strokeWidth={1.2} />
            <Heart size={44} color="#F28C82" strokeWidth={1.2} fill="#F28C82" fillOpacity={0.7} />
          </div>
          <h1 className="text-[28px] font-bold text-[#4A2C2A] text-center leading-tight px-4">
            {t('setup.title')}
          </h1>
          <p className="text-[14px] text-[#4A2C2A]/65 text-center px-4 leading-snug">
            {t('setup.subtitle')}
          </p>
        </div>

        {/* ── Single white form card holding ALL 4 fields (iOS pattern) ── */}
        <div className="bg-white rounded-3xl shadow-[0_6px_16px_rgba(0,0,0,0.08)] p-5 space-y-5">

          {/* Due Date */}
          <SetupField label={t('setup.dueDateLabel')} Icon={Calendar}>
            <button
              type="button"
              onClick={() => setShowDatePicker(s => !s)}
              className="w-full flex items-center justify-between bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 active:bg-[#F5E5DD]/20"
            >
              <span className={`text-[14px] ${dueDate ? 'text-[#4A2C2A]' : 'text-[#4A2C2A]/40'}`}>
                {dueDate ? new Date(dueDate).toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' }) : t('setup.dueDateHelper')}
              </span>
              {showDatePicker
                ? <ChevronUp size={13} color="#4A2C2A" opacity={0.4} />
                : <ChevronDown size={13} color="#4A2C2A" opacity={0.4} />}
            </button>
            {showDatePicker && (
              <div className="mt-2 bg-white border border-[#F5E5DD] rounded-2xl p-3 shadow-[0_2px_6px_rgba(0,0,0,0.05)]">
                <input
                  type="date"
                  value={dueDate}
                  onChange={e => { setDueDate(e.target.value); setShowDatePicker(false); }}
                  aria-label={t('setup.dueDateLabel')}
                  title={t('setup.dueDateLabel')}
                  className="w-full text-[14px] text-[#4A2C2A] outline-none bg-transparent"
                />
              </div>
            )}
          </SetupField>

          {/* Mama's Name */}
          <SetupField label={t('setup.mamaNameLabel')} Icon={UserIcon}>
            <input
              type="text"
              value={firstName}
              onChange={e => setFirstName(e.target.value)}
              placeholder={t('setup.mamaNamePlaceholder')}
              aria-label={t('setup.mamaNameLabel')}
              autoCapitalize="words"
              autoCorrect="off"
              className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
            />
          </SetupField>

          {/* Baby's Name */}
          <SetupField label={t('setup.babyNameLabel')} Icon={Heart}>
            <input
              type="text"
              value={babyName}
              onChange={e => setBabyName(e.target.value)}
              placeholder={t('setup.babyNamePlaceholder')}
              aria-label={t('setup.babyNameLabel')}
              autoCapitalize="words"
              autoCorrect="off"
              className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
            />
          </SetupField>

          {/* Baby's Gender — iOS uses 3 horizontal capsules in coral/beige */}
          <SetupField label={t('setup.babyGenderLabel')} Icon={HelpCircle}>
            <div className="flex gap-2">
              {[
                { value: 'boy' as const,      emoji: '👦', label: t('setup.genderBoy') },
                { value: 'girl' as const,     emoji: '👧', label: t('setup.genderGirl') },
                { value: 'surprise' as const, emoji: '🌈', label: t('setup.genderSurprise') },
              ].map(({ value, emoji, label }) => {
                const isSelected = gender === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setGender(isSelected ? '' : value)}
                    className={`flex-1 py-2.5 rounded-2xl text-[11px] font-semibold transition-all ${
                      isSelected
                        ? 'bg-[#F28C82] text-white shadow-[0_2px_6px_rgba(242,140,130,0.4)]'
                        : 'bg-[#F5E5DD]/50 text-[#4A2C2A]'
                    }`}
                  >
                    <span className="text-base mr-1">{emoji}</span>
                    {label}
                  </button>
                );
              })}
            </div>
          </SetupField>
        </div>

        {/* Error banner */}
        {error && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-xs text-red-600">
            {error}
          </div>
        )}

        {/* ── Continue button — full-width capsule with coral shadow ── */}
        <div className="px-2 mt-6 mb-8">
          <button
            type="button"
            disabled={!canContinue || saving}
            onClick={handleContinue}
            className={`w-full py-5 rounded-full font-semibold text-[16px] text-white flex items-center justify-center gap-2 transition-all ${
              canContinue && !saving
                ? 'bg-[#F28C82] shadow-[0_8px_20px_rgba(242,140,130,0.4)] active:scale-95'
                : 'bg-[#F28C82]/40'
            }`}
          >
            {saving ? (
              <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                {t('common.next')}
                <ArrowRight size={16} strokeWidth={2.5} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Field wrapper — icon (14pt coral) + label (semibold brown) ABOVE the input ──
interface SetupFieldProps {
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  children: React.ReactNode;
}
function SetupField({ label, Icon, children }: SetupFieldProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <Icon size={14} color="#F28C82" strokeWidth={2} />
        <span className="text-[13px] font-semibold text-[#4A2C2A]">{label}</span>
      </div>
      {children}
    </div>
  );
}
