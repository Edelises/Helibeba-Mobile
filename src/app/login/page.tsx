'use client';

// LoginView replica — mirrors iOS LoginView.swift exactly.
// Two tabs: Registered (email/password + forgot pwd + magic link) | Guest (saved profiles).
// Forgot password: 3-step flow — email → 6-digit code → new password.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ChevronLeft, Trash2, ChevronRight } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useUser } from '@/contexts/UserContext';
import { supabase } from '@/lib/supabase';

type LoginTab = 'registered' | 'guest';
type ForgotStep = 'email' | 'code' | 'password' | 'success' | null;

// Relationship emoji helper — matches iOS guestProfileCard
function relEmoji(type: string): string {
  if (type === 'partner') return '💑';
  if (type === 'family')  return '👨‍👩‍👧';
  if (type === 'friend')  return '👥';
  return '💝';
}

export default function LoginPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const { savedGuestProfiles, resumeGuestProfile, removeSavedProfile } = useUser();

  const [tab, setTab] = useState<LoginTab>('registered');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Sign-in fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Forgot password flow
  const [forgotStep, setForgotStep] = useState<ForgotStep>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');

  // Magic link flow
  const [showMagic, setShowMagic] = useState(false);
  const [magicEmail, setMagicEmail] = useState('');
  const [magicSent, setMagicSent] = useState(false);
  const [magicLoading, setMagicLoading] = useState(false);

  // Sign in with email/password
  const handleSignIn = async () => {
    if (!email || !password) return;
    setLoading(true);
    setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) { setError(err.message); setLoading(false); return; }
    router.replace('/dashboard');
  };

  // Send password reset code
  const handleSendResetCode = async () => {
    setForgotLoading(true); setForgotError('');
    const res = await fetch('/api/auth/send-password-reset-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: resetEmail }),
    });
    setForgotLoading(false);
    if (!res.ok) { const d = await res.json(); setForgotError(d.error || 'Failed'); return; }
    setForgotStep('code');
  };

  // Verify reset code
  const handleVerifyCode = async () => {
    setForgotLoading(true); setForgotError('');
    const res = await fetch('/api/auth/verify-reset-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: resetEmail, code: resetCode }),
    });
    const data = await res.json();
    setForgotLoading(false);
    if (!res.ok) { setForgotError(data.error || 'Invalid code'); return; }
    setResetToken(data.token);
    setForgotStep('password');
  };

  // Change password
  const handleChangePassword = async () => {
    if (newPwd !== confirmPwd) { setForgotError(t('auth.passwordMismatch')); return; }
    setForgotLoading(true); setForgotError('');
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: resetEmail, newPassword: newPwd, resetToken }),
    });
    setForgotLoading(false);
    if (!res.ok) { const d = await res.json(); setForgotError(d.error || 'Failed'); return; }
    setForgotStep('success');
  };

  // Send magic link
  const handleSendMagicLink = async () => {
    setMagicLoading(true);
    await fetch('/api/auth/send-magic-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: magicEmail }),
    });
    setMagicLoading(false);
    setMagicSent(true);
  };

  // ── Forgot password overlay ──────────────────────────────────────
  if (forgotStep) {
    return (
      <div className="splash-bg flex flex-col h-full px-6 pt-safe">
        <button type="button" onClick={() => { setForgotStep(null); setForgotError(''); }}
          className="flex items-center gap-1 text-[#F28C82] py-4">
          <ChevronLeft size={20} /> <span className="text-sm font-medium">{t('signIn.backToSignIn')}</span>
        </button>

        {forgotStep === 'email' && (
          <div className="flex flex-col gap-4 mt-4">
            <h2 className="text-2xl font-bold text-[#4A2C2A]">{t('signIn.forgotPasswordTitle')}</h2>
            <p className="text-sm text-[#4A2C2A]/65">{t('signIn.forgotPasswordDesc')}</p>
            <input
              type="email" value={resetEmail} onChange={e => setResetEmail(e.target.value)}
              placeholder={t('signIn.emailPlaceholder')}
              aria-label={t('signIn.emailAddress')}
              className="w-full border-2 border-[#F5E5DD] rounded-2xl px-4 py-3 text-sm text-[#4A2C2A] bg-white outline-none focus:border-[#F28C82]"
            />
            {forgotError && <p className="text-red-500 text-sm">{forgotError}</p>}
            <button type="button" onClick={handleSendResetCode} disabled={!resetEmail || forgotLoading}
              className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-base disabled:opacity-50">
              {forgotLoading ? t('signIn.sending') : t('signIn.sendResetCode')}
            </button>
          </div>
        )}

        {forgotStep === 'code' && (
          <div className="flex flex-col gap-4 mt-4">
            <h2 className="text-2xl font-bold text-[#4A2C2A]">{t('signIn.resetPasswordTitle')}</h2>
            <p className="text-sm text-[#4A2C2A]/65">{t('signIn.resetCodeSent')} <strong>{resetEmail}</strong></p>
            <input
              type="number" value={resetCode} onChange={e => setResetCode(e.target.value)}
              placeholder="000000" maxLength={6}
              aria-label={t('signIn.verificationCode')}
              className="w-full border-2 border-[#F5E5DD] rounded-2xl px-4 py-3 text-sm text-[#4A2C2A] bg-white outline-none focus:border-[#F28C82] text-center tracking-[0.5em] text-xl font-bold"
            />
            {forgotError && <p className="text-red-500 text-sm">{forgotError}</p>}
            <button type="button" onClick={handleVerifyCode} disabled={resetCode.length < 6 || forgotLoading}
              className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-base disabled:opacity-50">
              {forgotLoading ? '...' : t('signIn.continue')}
            </button>
            <button type="button" onClick={handleSendResetCode}
              className="text-sm text-[#F28C82] underline text-center">{t('signIn.resendCode')}</button>
          </div>
        )}

        {forgotStep === 'password' && (
          <div className="flex flex-col gap-4 mt-4">
            <h2 className="text-2xl font-bold text-[#4A2C2A]">{t('signIn.resetPasswordButton')}</h2>
            <div className="relative">
              <input
                type={showNewPwd ? 'text' : 'password'} value={newPwd} onChange={e => setNewPwd(e.target.value)}
                placeholder={t('signIn.newPasswordPlaceholder')}
                aria-label={t('signIn.newPassword')}
                className="w-full border-2 border-[#F5E5DD] rounded-2xl px-4 py-3 pr-12 text-sm text-[#4A2C2A] bg-white outline-none focus:border-[#F28C82]"
              />
              <button type="button" onClick={() => setShowNewPwd(!showNewPwd)}
                className="absolute right-4 top-1/2 -translate-y-1/2">
                {showNewPwd ? <EyeOff size={18} color="#4A2C2A" /> : <Eye size={18} color="#4A2C2A" />}
              </button>
            </div>
            <input
              type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)}
              placeholder={t('signIn.confirmNewPasswordPlaceholder')}
              aria-label={t('signIn.confirmNewPassword')}
              className="w-full border-2 border-[#F5E5DD] rounded-2xl px-4 py-3 text-sm text-[#4A2C2A] bg-white outline-none focus:border-[#F28C82]"
            />
            {forgotError && <p className="text-red-500 text-sm">{forgotError}</p>}
            <button type="button" onClick={handleChangePassword} disabled={!newPwd || !confirmPwd || forgotLoading}
              className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-base disabled:opacity-50">
              {forgotLoading ? t('signIn.resetting') : t('signIn.resetPasswordButton')}
            </button>
          </div>
        )}

        {forgotStep === 'success' && (
          <div className="flex flex-col items-center gap-4 mt-8">
            <span className="text-6xl">✅</span>
            <h2 className="text-2xl font-bold text-[#4A2C2A]">{t('signIn.success')}</h2>
            <button type="button" onClick={() => setForgotStep(null)}
              className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-base">
              {t('signIn.gotIt')}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── Magic link overlay ────────────────────────────────────────────
  if (showMagic) {
    return (
      <div className="splash-bg flex flex-col h-full px-6 pt-safe">
        <button type="button" onClick={() => { setShowMagic(false); setMagicSent(false); }}
          className="flex items-center gap-1 text-[#F28C82] py-4">
          <ChevronLeft size={20} /> <span className="text-sm font-medium">{t('signIn.backToSignIn')}</span>
        </button>
        {!magicSent ? (
          <div className="flex flex-col gap-4 mt-4">
            <h2 className="text-2xl font-bold text-[#4A2C2A]">{t('signIn.magicLinkTitle')}</h2>
            <p className="text-sm text-[#4A2C2A]/65">{t('signIn.magicLinkDesc')}</p>
            <input
              type="email" value={magicEmail} onChange={e => setMagicEmail(e.target.value)}
              placeholder={t('signIn.emailPlaceholder')}
              aria-label={t('signIn.emailAddress')}
              className="w-full border-2 border-[#F5E5DD] rounded-2xl px-4 py-3 text-sm text-[#4A2C2A] bg-white outline-none focus:border-[#F28C82]"
            />
            <button type="button" onClick={handleSendMagicLink} disabled={!magicEmail || magicLoading}
              className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-base disabled:opacity-50">
              {magicLoading ? '...' : t('signIn.sendMagicLink')}
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 mt-8">
            <span className="text-5xl">📧</span>
            <h2 className="text-xl font-bold text-[#4A2C2A] text-center">{t('signIn.magicLinkSentTitle')}</h2>
            <p className="text-sm text-[#4A2C2A]/65 text-center">{t('signIn.magicLinkSentDesc')}</p>
          </div>
        )}
      </div>
    );
  }

  // ── Main login screen ─────────────────────────────────────────────
  return (
    <div className="splash-bg flex flex-col h-full">
      {/* Back button — iOS brown semibold (matches iOS toolbar) */}
      <div className="flex items-center px-3 pt-safe pb-2">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-[#4A2C2A] font-semibold py-2 active:opacity-60"
        >
          <ChevronLeft size={14} strokeWidth={2.5} />
          <span className="text-[14px]">{t('common.back')}</span>
        </button>
      </div>

      {/* Header — iOS titleLarge (28pt) + bodyMedium (15pt) brown/65, centered */}
      <div className="flex flex-col items-center gap-2 px-6 pb-4">
        <h1 className="text-[28px] font-bold text-[#4A2C2A] text-center">{t('signIn.title')}</h1>
        <p className="text-[15px] text-[#4A2C2A]/65 text-center">{t('signIn.subtitle')}</p>
      </div>

      {/* Tab switcher — pill style with white/60 background, coral fill when active */}
      <div className="mx-6 mb-4 p-1 bg-white/60 rounded-full flex shadow-sm">
        {(['registered', 'guest'] as LoginTab[]).map(tb => (
          <button
            key={tb}
            type="button"
            onClick={() => setTab(tb)}
            className={[
              'flex-1 py-2.5 rounded-full text-[14px] font-semibold transition-all',
              tab === tb ? 'bg-[#F28C82] text-white' : 'text-[#4A2C2A]',
            ].join(' ')}
          >
            {tb === 'registered'
              ? t('signIn.registered')
              : `${t('signIn.guest')} (${savedGuestProfiles.length})`
            }
          </button>
        ))}
      </div>

      <div className="flex-1 page-scroll px-4 pb-4">
        {tab === 'registered' && (
          <div className="space-y-4">
            {/* iOS form card — single white card with strong shadow black/0.08 radius 24 y 8 */}
            <div className="bg-white rounded-3xl shadow-[0_8px_24px_rgba(0,0,0,0.08)] p-5 space-y-4">
              {/* Error banner */}
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-600">
                  {error}
                </div>
              )}

              {/* Email — title above input */}
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#4A2C2A] block">
                  {t('signIn.emailAddress')}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder={t('signIn.emailPlaceholder')}
                  aria-label={t('signIn.emailAddress')}
                  autoCapitalize="none"
                  autoComplete="email"
                  className="w-full bg-white border-2 border-[#F5E5DD] rounded-2xl px-4 py-3.5 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/40 focus:border-[#F28C82]/50"
                />
              </div>

              {/* Password — with show/hide eye */}
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#4A2C2A] block">
                  {t('signIn.password')}
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder={t('signIn.passwordPlaceholder')}
                    aria-label={t('signIn.password')}
                    autoComplete="current-password"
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
              </div>

              {/* Forgot password — right-aligned (matches iOS) */}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => { setResetEmail(email); setForgotStep('email'); }}
                  className="text-[13px] text-[#F28C82] font-semibold active:opacity-60"
                >
                  {t('signIn.forgotPassword')}
                </button>
              </div>

              {/* Sign in button — iOS Primary AuthPrimaryButton (capsule, coral, shadow) */}
              <button
                type="button"
                onClick={handleSignIn}
                disabled={!email || !password || loading}
                className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-[15px] shadow-[0_8px_16px_rgba(242,140,130,0.4)] disabled:opacity-40 active:scale-95 transition-transform"
              >
                {loading ? t('signIn.signingIn') : t('signIn.continue')}
              </button>

              {/* Cancel button — gray/0.15 capsule */}
              <button
                type="button"
                onClick={() => router.back()}
                className="w-full py-4 rounded-full bg-[#4A2C2A]/10 text-[#4A2C2A] font-semibold text-[15px] active:opacity-70"
              >
                {t('common.cancel')}
              </button>
            </div>

            {/* Below-card links: magic link, invite, register */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-[#F5E5DD]" />
              <span className="text-[11px] text-[#4A2C2A]/40">{t('signIn.or')}</span>
              <div className="flex-1 h-px bg-[#F5E5DD]" />
            </div>

            <button
              type="button"
              onClick={() => setShowMagic(true)}
              className="w-full py-3 rounded-full border-2 border-[#F28C82] text-[#F28C82] font-semibold text-[14px] active:scale-95 transition-transform"
            >
              ✨ {t('signIn.magicLinkButton')}
            </button>

            {/* Join with Invite Link — matches iOS LoginView (teal colour) */}
            <button
              type="button"
              onClick={() => router.push('/share-journey/accept')}
              className="w-full flex items-center justify-center gap-1.5 py-2 text-[13px] font-semibold text-[#A5C9A4] active:opacity-60"
            >
              🔗 {t('signIn.joinWithInviteLink')}
            </button>

            {/* Register link */}
            <p className="text-center text-[14px] text-[#4A2C2A]/65 pt-2">
              {t('signIn.noAccount')}{' '}
              <button
                type="button"
                onClick={() => router.push('/register')}
                className="text-[#F28C82] font-semibold"
              >
                {t('signIn.registerNow')}
              </button>
            </p>
          </div>
        )}

        {tab === 'guest' && (
          <div className="flex flex-col gap-4">
            {savedGuestProfiles.length === 0 ? (
              // ── Empty state (no parked guest profiles yet) ──
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <span className="text-5xl">👻</span>
                <p className="text-base font-semibold text-[#4A2C2A]">{t('signIn.noGuestProfiles')}</p>
                <p className="text-sm text-[#4A2C2A]/65">{t('signIn.noGuestProfilesDesc')}</p>
              </div>
            ) : (
              // ── Saved profile cards — tap to resume, trash to delete ──
              <div className="flex flex-col gap-2">
                {savedGuestProfiles.map(profile => (
                  <div key={profile.id} className="bg-white rounded-2xl shadow-sm p-3 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#F28C82]/10 flex items-center justify-center flex-shrink-0 text-2xl">
                      {relEmoji(profile.relationshipType)}
                    </div>
                    <button
                      type="button"
                      onClick={() => resumeGuestProfile(profile)}
                      className="flex-1 text-left active:opacity-70"
                    >
                      <p className="text-sm font-semibold text-[#4A2C2A]">{profile.name}</p>
                      <p className="text-xs text-[#4A2C2A]/60">
                        {t('guestProfile.connectedTo')} {profile.ownerName}
                        {profile.ownerBabyName && ` (${profile.ownerBabyName})`}
                      </p>
                      <p className="text-[10px] text-[#F28C82] font-semibold uppercase tracking-wider mt-0.5">
                        {profile.relationshipType}
                      </p>
                    </button>
                    {confirmDeleteId === profile.id ? (
                      <div className="flex flex-col gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => { removeSavedProfile(profile.id); setConfirmDeleteId(null); }}
                          aria-label={t('login.confirmDelete')}
                          className="px-2 py-1 rounded-md bg-red-500 text-white text-[10px] font-bold active:scale-95"
                        >
                          {t('login.confirmDelete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          aria-label={t('login.cancelDelete')}
                          className="px-2 py-1 rounded-md bg-[#F5E5DD] text-[#4A2C2A] text-[10px] font-bold active:scale-95"
                        >
                          {t('login.cancelDelete')}
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(profile.id)}
                          aria-label={t('login.deleteProfile')}
                          className="p-2 rounded-lg bg-red-50 flex-shrink-0 active:scale-95"
                        >
                          <Trash2 size={14} color="#EF4444" />
                        </button>
                        <ChevronRight
                          size={16}
                          color="#4A2C2A"
                          className="opacity-30 flex-shrink-0"
                          onClick={() => resumeGuestProfile(profile)}
                        />
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="h-4" />
      </div>
    </div>
  );
}
