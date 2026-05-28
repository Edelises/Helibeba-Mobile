'use client';

// RegisterView replica — mirrors iOS RegisterView.swift exactly.
// • Background: vertical gradient yellow → beige (different from splash diagonal)
// • Header: titleLarge title + bodyMedium brown/65 subtitle
// • ONE white form card holding ALL fields + checkboxes + buttons
// • Card: bg-white, shadow black/0.08 radius 24 y 8, 24px padding, 12px horizontal margin
// • Required: firstName, lastName, email, password, confirmPassword
// • Optional: mobileNumber, country (collapsible section)
// • Terms checkbox + Age confirmation checkbox
// • Register button (coral capsule, shadow) + Cancel button (gray/15 capsule)

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ChevronDown, ChevronUp } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/lib/supabase';

export default function RegisterPage() {
  const router = useRouter();
  const { t } = useLanguage();

  // Required fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Optional fields (collapsible "More info" section)
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('');
  const [showOptional, setShowOptional] = useState(false);

  // Required checkboxes — terms + age confirmation
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [emailSent, setEmailSent] = useState(false);

  // Validation
  const emailValid = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email);
  const pwdMatch = password === confirmPwd;
  const pwdLong = password.length >= 8;
  const canRegister = firstName && lastName && email && emailValid && password && pwdLong && pwdMatch
    && termsAccepted && ageConfirmed;

  const handleRegister = async () => {
    if (!canRegister) return;
    setLoading(true); setError('');
    const { error: err } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { first_name: firstName, last_name: lastName, phone_number: phone, country },
      },
    });
    setLoading(false);
    if (err) { setError(err.message); return; }
    setEmailSent(true);
  };

  // ── Post-signup success screen — prevents user from accidentally going back ──
  if (emailSent) {
    return (
      <div className="bg-gradient-to-b from-[#FFF9E6] to-[#F5E5DD] flex flex-col items-center justify-center h-full px-6 gap-6">
        <span className="text-6xl">📧</span>
        <h2 className="text-[28px] font-bold text-[#4A2C2A] text-center">{t('signIn.checkYourEmail')}</h2>
        <p className="text-[15px] text-[#4A2C2A]/70 text-center">
          {t('register.confirmationSentTo')} <strong>{email}</strong>
        </p>
        <p className="text-[14px] text-[#4A2C2A]/60 text-center px-4">
          {t('register.tapLinkActivate')}
        </p>
        <button
          type="button"
          onClick={() => router.push('/login')}
          className="w-full max-w-sm py-4 rounded-full bg-[#F28C82] text-white font-semibold text-[16px] shadow-[0_8px_20px_rgba(242,140,130,0.45)] active:scale-95 transition-transform"
        >
          {t('register.goToSignIn')}
        </button>
        <button
          type="button"
          onClick={() => setEmailSent(false)}
          className="text-[13px] text-[#F28C82] font-semibold active:opacity-60"
        >
          {t('register.useDifferentEmail')}
        </button>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-b from-[#FFF9E6] to-[#F5E5DD] flex flex-col h-full">
      <div className="flex-1 page-scroll px-3 pt-safe">

        {/* ── Header (titleLarge + bodyMedium subtitle) ── */}
        <div className="flex flex-col items-center gap-2 pt-8 pb-6">
          <h1 className="text-[28px] font-bold text-[#4A2C2A] text-center">
            {t('register.title')}
          </h1>
          <p className="text-[15px] text-[#4A2C2A]/65 text-center px-6">
            {t('register.subtitle')}
          </p>
        </div>

        {/* ── Single white form card — iOS RoundedRectangle(xl) bg white shadow black/0.08 radius 24 y 8 ── */}
        <div className="bg-white rounded-3xl shadow-[0_8px_24px_rgba(0,0,0,0.08)] p-5 mb-4 space-y-4">

          {/* Error banner */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-600">
              {error}
            </div>
          )}

          {/* First name + Last name */}
          <AuthField label={`${t('register.firstName')} *`}>
            <input
              type="text"
              value={firstName}
              onChange={e => setFirstName(e.target.value)}
              placeholder={t('register.firstNamePlaceholder')}
              aria-label={t('register.firstName')}
              autoCapitalize="words"
              autoCorrect="off"
              className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
            />
          </AuthField>

          <AuthField label={`${t('register.lastName')} *`}>
            <input
              type="text"
              value={lastName}
              onChange={e => setLastName(e.target.value)}
              placeholder={t('register.lastNamePlaceholder')}
              aria-label={t('register.lastName')}
              autoCapitalize="words"
              autoCorrect="off"
              className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
            />
          </AuthField>

          {/* Email */}
          <AuthField label={t('register.email')}>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder={t('register.emailPlaceholder')}
              aria-label={t('register.email')}
              autoCapitalize="none"
              autoComplete="email"
              className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
            />
          </AuthField>

          {/* Password */}
          <AuthField label={t('register.password')}>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t('register.passwordPlaceholder')}
                aria-label={t('register.password')}
                autoComplete="new-password"
                className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 pr-12 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
              />
              <button
                type="button"
                onClick={() => setShowPwd(!showPwd)}
                aria-label={showPwd ? t('profile.hidePassword') : t('profile.showPassword')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1"
              >
                {showPwd ? <EyeOff size={18} color="#4A2C2A" opacity={0.5} /> : <Eye size={18} color="#4A2C2A" opacity={0.5} />}
              </button>
            </div>
            {password && !pwdLong && (
              <p className="text-[11px] text-red-500 mt-1">{t('register.minPasswordLength')}</p>
            )}
          </AuthField>

          {/* Confirm password */}
          <AuthField label={t('register.confirmPassword')}>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                value={confirmPwd}
                onChange={e => setConfirmPwd(e.target.value)}
                placeholder={t('register.confirmPasswordPlaceholder')}
                aria-label={t('register.confirmPassword')}
                autoComplete="new-password"
                className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 pr-12 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                aria-label={showConfirm ? t('profile.hidePassword') : t('profile.showPassword')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1"
              >
                {showConfirm ? <EyeOff size={18} color="#4A2C2A" opacity={0.5} /> : <Eye size={18} color="#4A2C2A" opacity={0.5} />}
              </button>
            </div>
            {confirmPwd && !pwdMatch && (
              <p className="text-[11px] text-red-500 mt-1">{t('auth.passwordMismatch')}</p>
            )}
          </AuthField>

          {/* Optional info — collapsible section with header + explanation */}
          <button
            type="button"
            onClick={() => setShowOptional(!showOptional)}
            className="w-full flex items-center justify-between pt-2 active:opacity-70"
          >
            <div className="text-left">
              <p className="text-[11px] font-bold text-[#4A2C2A]/45 uppercase tracking-wider">
                {t('register.optionalInfoHeader')}
              </p>
              <p className="text-[11px] text-[#4A2C2A]/40 mt-0.5">{t('register.optionalInfo')}</p>
            </div>
            {showOptional
              ? <ChevronUp size={14} color="#F28C82" />
              : <ChevronDown size={14} color="#4A2C2A" opacity={0.5} />}
          </button>

          {showOptional && (
            <>
              <AuthField label={t('register.mobileNumber')}>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder={t('register.mobileNumberPlaceholder')}
                  aria-label={t('register.mobileNumber')}
                  className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
                />
              </AuthField>
              <AuthField label={t('register.country')}>
                <input
                  type="text"
                  value={country}
                  onChange={e => setCountry(e.target.value)}
                  placeholder={t('register.countryPlaceholder')}
                  aria-label={t('register.country')}
                  autoCapitalize="words"
                  className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
                />
              </AuthField>
            </>
          )}

          {/* Required checkboxes — Terms + Age */}
          <CheckboxRow checked={termsAccepted} onChange={() => setTermsAccepted(!termsAccepted)} label={t('register.acceptTerms')} />
          <CheckboxRow checked={ageConfirmed} onChange={() => setAgeConfirmed(!ageConfirmed)} label={t('register.ageConfirmation')} />

          {/* Register + Cancel buttons */}
          <div className="space-y-2 pt-2">
            <button
              type="button"
              onClick={handleRegister}
              disabled={!canRegister || loading}
              className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-[15px] shadow-[0_8px_16px_rgba(242,140,130,0.4)] disabled:opacity-40 active:scale-95 transition-transform"
            >
              {loading ? t('register.registering') : t('register.registerButton')}
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="w-full py-4 rounded-full bg-[#4A2C2A]/10 text-[#4A2C2A] font-semibold text-[15px] active:opacity-70"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>

        {/* Already have account link below the card */}
        <p className="text-center text-[14px] text-[#4A2C2A]/65 pb-8">
          {t('register.alreadyHaveAccount')}{' '}
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="text-[#F28C82] font-semibold"
          >
            {t('register.signIn')}
          </button>
        </p>
      </div>
    </div>
  );
}

// ── Field wrapper — label (semibold brown 13pt) above input ──
function AuthField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-[13px] font-semibold text-[#4A2C2A] block">{label}</label>
      {children}
    </div>
  );
}

// ── Checkbox row — iOS-style 24px box, coral when checked, label to the right ──
function CheckboxRow({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onChange}
      className="w-full flex items-start gap-3 active:opacity-70 text-left"
    >
      <span
        className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 border-2 transition-colors ${
          checked ? 'bg-[#F28C82] border-[#F28C82]' : 'bg-white border-[#F5E5DD]'
        }`}
      >
        {checked && <span className="text-white text-xs font-bold">✓</span>}
      </span>
      <span className="text-[13px] text-[#4A2C2A] leading-relaxed">{label}</span>
    </button>
  );
}
