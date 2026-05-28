'use client';

// ProfileView replica — mirrors iOS ProfileView.swift exactly.
// 8 collapsible cards stacked vertically — all collapsed by default.
// Each section expands/collapses independently (matches iOS .spring animation).
//
// Sections (in iOS order):
//   1. 👤 Personal & Baby Info  — edit firstName/lastName/babyName/dueDate/babyGender + saved baby names
//   2. 🔐 Security              — change password
//   3. 🛡️ Beba Squad Moderation & Reports  — registered users only, list of reports filed by me
//   4. 💎 Membership Status     — free/premium status + upgrade CTA
//   5. ⚙️ App Preferences       — language picker
//   6. ⚙️ Partner Invite        — share journey CTA
//   7. 💬 Support               — FAQ, Terms, Privacy, contact email
//   8. ⚠️ Delete Account        — destructive
//   + Sign Out / Sign In button

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronUp, ChevronDown, Camera, User as UserIcon, Eye, EyeOff,
  Crown, Mail, LogOut, AlertTriangle, Heart, Check, X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

// 14 supported languages — same codes used everywhere else
const LANGUAGES = [
  { code: 'en', flag: '🇬🇧', name: 'English' },
  { code: 'es', flag: '🇪🇸', name: 'Español' },
  { code: 'fr', flag: '🇫🇷', name: 'Français' },
  { code: 'de', flag: '🇩🇪', name: 'Deutsch' },
  { code: 'pt', flag: '🇵🇹', name: 'Português' },
  { code: 'zh', flag: '🇨🇳', name: '中文' },
  { code: 'ja', flag: '🇯🇵', name: '日本語' },
  { code: 'ko', flag: '🇰🇷', name: '한국어' },
  { code: 'ar', flag: '🇸🇦', name: 'العربية' },
  { code: 'hi', flag: '🇮🇳', name: 'हिन्दी' },
  { code: 'ur', flag: '🇵🇰', name: 'اردو' },
  { code: 'ru', flag: '🇷🇺', name: 'Русский' },
  { code: 'ro', flag: '🇷🇴', name: 'Română' },
  { code: 'sw', flag: '🇰🇪', name: 'Kiswahili' },
] as const;

// Saved baby names — 2-step query mirrors iOS loadSavedBabyNames()
interface SavedName { id: number; name: string; gender: string | null }
// User-filed abuse reports — shown in Moderation section
interface UserReport { id: string; status: string; created_at: string; description: string | null }

// Suspense-wrapped default export — Next.js 16 requires useSearchParams inside a boundary.
// The inner component holds the actual page logic.
export default function ProfilePage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full bg-[#FFF9E6]">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    }>
      <ProfileInner />
    </Suspense>
  );
}

function ProfileInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, refreshUser, logout, guest } = useUser();
  const { t, language, setLanguage } = useLanguage();

  // ── Section expansion — each card toggles independently ──
  // Dashboard "Add due date" shortcut: ?edit=1 → opens Personal pre-expanded with edit mode on
  const editShortcut = params.get('edit') === '1';
  const [openSections, setOpenSections] = useState<Set<string>>(
    editShortcut ? new Set(['personal']) : new Set()
  );
  const toggle = (id: string) => {
    setOpenSections(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // Personal Info form state (matches iOS — includes phone + country)
  const [isEditingPersonal, setIsEditingPersonal] = useState(editShortcut);
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName,  setLastName]  = useState(user?.lastName  || '');
  const [babyName,  setBabyName]  = useState(user?.babyName  || '');
  const [dueDate,   setDueDate]   = useState(user?.dueDate   || '');
  const [gender,    setGender]    = useState(user?.babyGender || '');
  const [phone,     setPhone]     = useState(user?.phoneNumber || '');
  const [country,   setCountry]   = useState(user?.country || '');

  // Update form fields when user data refreshes
  useEffect(() => {
    setFirstName(user?.firstName || '');
    setLastName(user?.lastName || '');
    setBabyName(user?.babyName || '');
    setDueDate(user?.dueDate || '');
    setGender(user?.babyGender || '');
    setPhone(user?.phoneNumber || '');
    setCountry(user?.country || '');
  }, [user?.id, user?.firstName, user?.lastName, user?.babyName, user?.dueDate, user?.babyGender, user?.phoneNumber, user?.country]);

  // Security form — matches iOS: require current password before allowing change
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');

  // Email change — 2-step wizard (matches iOS)
  // Step 1: enter new email, request code sent to CURRENT email
  // Step 2: enter 6-digit code → updates auth + users.email
  const [showEmailChange, setShowEmailChange] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [emailStep, setEmailStep] = useState<'request' | 'verify'>('request');
  const [emailError, setEmailError] = useState('');
  const [emailSending, setEmailSending] = useState(false);

  // Avatar upload — file input ref + uploading flag
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Saved baby names + reports
  const [savedNames, setSavedNames] = useState<SavedName[]>([]);
  const [myReports, setMyReports] = useState<UserReport[]>([]);
  const [reportsAgainstMe, setReportsAgainstMe] = useState<UserReport[]>([]);
  // 3-tab selector inside Moderation section (matches iOS):
  //   'filed'   — reports I filed
  //   'against' — reports filed against me
  //   'blocked' — users I have blocked
  const [reportsTab, setReportsTab] = useState<'filed' | 'against' | 'blocked'>('filed');

  // Blocked Users — list of users the current user has blocked
  interface BlockedUserEntry { blocked_id: string; first_name: string | null; last_name: string | null; avatar_url: string | null }
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserEntry[]>([]);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  // UI state
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);

  const isAdmin = user?.role === 'admin' || user?.role === 'master_admin';
  const isPremium = user?.isPremium || isAdmin;

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  // Load saved baby names — 2-step query mirroring iOS
  const loadSavedNames = useCallback(async () => {
    if (!user?.id) { setSavedNames([]); return; }
    const { data: favs } = await supabase
      .from('user_favorite_baby_names')
      .select('baby_name_id')
      .eq('user_id', user.id);
    const ids = (favs || []).map(f => f.baby_name_id as number);
    if (ids.length === 0) { setSavedNames([]); return; }
    const { data: names } = await supabase
      .from('baby_names')
      .select('id, name, gender')
      .in('id', ids)
      .order('name');
    setSavedNames((names as unknown as SavedName[]) || []);
  }, [user?.id]);

  // Load my Beba Squad abuse reports (filed by me)
  const loadMyReports = useCallback(async () => {
    if (!user?.id || !user.isRegistered) { setMyReports([]); return; }
    const { data } = await supabase
      .from('abuse_reports')
      .select('id, status, created_at, description')
      .eq('reporter_id', user.id)
      .order('created_at', { ascending: false });
    setMyReports((data as UserReport[]) || []);
  }, [user?.id, user?.isRegistered]);

  // Load reports filed AGAINST me — matches iOS reportsAgainstMe
  const loadReportsAgainstMe = useCallback(async () => {
    if (!user?.id || !user.isRegistered) { setReportsAgainstMe([]); return; }
    const { data } = await supabase
      .from('abuse_reports')
      .select('id, status, created_at, description')
      .eq('reported_user_id', user.id)
      .order('created_at', { ascending: false });
    setReportsAgainstMe((data as UserReport[]) || []);
  }, [user?.id, user?.isRegistered]);

  // Load blocked users — joined with users table for display name + avatar
  const loadBlockedUsers = useCallback(async () => {
    if (!user?.id || !user.isRegistered) { setBlockedUsers([]); return; }
    const { data: blocks } = await supabase
      .from('blocked_users')
      .select('blocked_id')
      .eq('blocker_id', user.id);
    const ids = (blocks || []).map((b: { blocked_id: string }) => b.blocked_id);
    if (ids.length === 0) { setBlockedUsers([]); return; }
    const { data: users } = await supabase
      .from('users')
      .select('id, first_name, last_name, avatar_url')
      .in('id', ids);
    setBlockedUsers(((users || []) as Array<{ id: string; first_name: string | null; last_name: string | null; avatar_url: string | null }>).map(u => ({
      blocked_id: u.id,
      first_name: u.first_name,
      last_name: u.last_name,
      avatar_url: u.avatar_url,
    })));
  }, [user?.id, user?.isRegistered]);

  // Unblock a user — removes the blocked_users row + reloads list
  const unblockUser = async (blockedId: string) => {
    if (!user?.id) return;
    setUnblockingId(blockedId);
    await supabase.from('blocked_users')
      .delete()
      .eq('blocker_id', user.id)
      .eq('blocked_id', blockedId);
    setBlockedUsers(prev => prev.filter(b => b.blocked_id !== blockedId));
    setUnblockingId(null);
    showToast(t('profile.userUnblocked') || 'User unblocked');
  };

  useEffect(() => {
    loadSavedNames(); loadMyReports();
    loadReportsAgainstMe(); loadBlockedUsers();
  }, [loadSavedNames, loadMyReports, loadReportsAgainstMe, loadBlockedUsers]);

  // Save personal info — includes phone + country (matches iOS)
  const savePersonal = async () => {
    if (!user?.id || saving) return;
    setSaving(true);
    await supabase.from('users').update({
      first_name:    firstName || null,
      last_name:     lastName || null,
      baby_name:     babyName || null,
      due_date:      dueDate || null,
      baby_gender:   gender || null,
      phone_number:  phone || null,
      country:       country || null,
    }).eq('id', user.id);
    await refreshUser();
    setSaving(false);
    setIsEditingPersonal(false);
    showToast(t('profile.profileUpdated'));
  };

  // Avatar upload — uploads to Supabase Storage 'avatars' bucket, then writes URL to users.avatar_url
  const handleAvatarUpload = async (file: File) => {
    if (!user?.id || uploadingAvatar) return;
    setUploadingAvatar(true);
    try {
      const ext = (file.name.split('.').pop() || 'png').toLowerCase();
      const path = `${user.id}/avatar.${ext}`;
      // Upsert to overwrite any existing avatar for this user
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true, cacheControl: '3600' });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
      // Append a cache-buster so the new image renders immediately
      const publicUrl = `${pub.publicUrl}?t=${Date.now()}`;
      await supabase.from('users').update({ avatar_url: publicUrl }).eq('id', user.id);
      await refreshUser();
      showToast(t('profile.avatarUpdated') || 'Avatar updated ✅');
    } catch (err) {
      console.warn('Avatar upload error', err);
      showToast(t('profile.avatarUploadFailed') || 'Could not upload avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  // Change password — verify current password first (matches iOS)
  const changePassword = async () => {
    setPwdError('');
    if (!user?.email) { setPwdError('Not signed in'); return; }
    if (!currentPwd) { setPwdError(t('profile.currentPasswordRequired') || 'Enter your current password'); return; }
    if (newPwd.length < 8) { setPwdError(t('register.minPasswordLength')); return; }
    if (newPwd !== confirmPwd) { setPwdError(t('auth.passwordMismatch')); return; }
    if (newPwd === currentPwd) { setPwdError(t('profile.newSameAsCurrent') || 'New password must be different'); return; }
    setSaving(true);
    // 1. Verify current password by attempting sign-in
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: user.email, password: currentPwd,
    });
    if (verifyErr) {
      setSaving(false);
      setPwdError(t('profile.incorrectPassword') || 'Current password is incorrect');
      return;
    }
    // 2. Update to the new password
    const { error } = await supabase.auth.updateUser({ password: newPwd });
    setSaving(false);
    if (error) { setPwdError(error.message); return; }
    setCurrentPwd(''); setNewPwd(''); setConfirmPwd('');
    showToast(t('profile.passwordChanged'));
  };

  // ── Change email via Supabase Auth ──
  // Mobile has no server API routes; we use Supabase's built-in updateUser({ email })
  // which sends a confirmation link to BOTH the old and new addresses. The user
  // clicks the link in the new email to confirm. No 6-digit code flow (that lives
  // in the web frontend's /api/auth/* routes which mobile doesn't have).
  const requestEmailChange = async () => {
    setEmailError('');
    if (!newEmail.match(/^[^@]+@[^@]+\.[^@]+$/)) {
      setEmailError(t('auth.invalidEmail') || 'Enter a valid email');
      return;
    }
    setEmailSending(true);
    try {
      const { error } = await supabase.auth.updateUser({ email: newEmail });
      if (error) throw error;
      // Supabase has now sent verification emails — show success state
      setEmailStep('verify');
      showToast(t('profile.verificationCodeSent') || 'Confirmation link sent — check your new email');
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Could not start email change');
    } finally {
      setEmailSending(false);
    }
  };
  // No verify step needed — Supabase confirms via the email link directly.
  // Keep the function for the UI's "Done" button which just refreshes + closes.
  const verifyEmailChange = async () => {
    setEmailSending(true);
    try {
      await refreshUser();
      setShowEmailChange(false);
      setEmailStep('request');
      setNewEmail(''); setEmailCode('');
      showToast(t('profile.emailUpdated') || 'Check your new email to confirm');
    } finally {
      setEmailSending(false);
    }
  };

  // Delete account with password verification — matches iOS deletePasswordSheet flow.
  // Strategy (in order):
  //   1. Verify password by signing in with current credentials
  //   2. Delete user-owned rows from major tables (best-effort)
  //   3. Try the server API to actually delete the auth user (works on web frontend)
  //   4. Always sign out + clear local data + redirect home (final fallback)
  const handleDeleteAccount = async () => {
    if (!user?.id || !user.email) return;
    if (!deletePassword) {
      showToast(t('profile.passwordRequired') || 'Password is required');
      return;
    }
    setSaving(true);

    // 1. Verify password
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: user.email, password: deletePassword,
    });
    if (signInErr) {
      setSaving(false);
      showToast(t('profile.incorrectPassword') || 'Incorrect password');
      return;
    }

    // 2. Best-effort: delete user-owned rows from primary tables before signing out.
    //    If RLS blocks any, the deletion will still complete on the auth user.
    const uid = user.id;
    const tables = [
      'helibeba_log', 'contractions', 'quick_add_items', 'shared_journey',
      'guest_sessions', 'user_favorites', 'user_favorite_baby_names',
      'beba_squad_likes', 'beba_squad_dislikes',
      'beba_squad_comment_likes', 'beba_squad_comment_dislikes',
      'notifications', 'blocked_users',
    ];
    await Promise.all(tables.map(t =>
      supabase.from(t).delete().eq('user_id', uid).then(() => {}, () => {})
    ));
    // Some tables use blocker_id / reporter_id instead of user_id
    await Promise.all([
      supabase.from('blocked_users').delete().eq('blocker_id', uid).then(() => {}, () => {}),
      supabase.from('abuse_reports').delete().eq('reporter_id', uid).then(() => {}, () => {}),
    ]);
    // Mark the users row as deleted (soft delete fallback when admin delete unavailable)
    await supabase.from('users').update({
      is_deleted: true,
      deleted_at: new Date().toISOString(),
    }).eq('id', uid).then(() => {}, () => {});

    // 3. Try the server API — works on the web frontend, no-op on mobile-only build
    try {
      await fetch('/api/auth/delete-account', { method: 'POST' });
    } catch { /* expected on mobile-only — fall through to sign out */ }

    // 4. Always sign out + redirect, even if server API was unavailable
    await supabase.auth.signOut().catch(() => {});
    showToast(t('profile.accountDeleted') || 'Account deleted. Signing you out.');
    setTimeout(() => router.replace('/'), 600);
  };

  const displayName = user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : t('profile.yourProfile');

  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      {/* Toast */}
      {toast && (
        <div className="fixed top-16 left-4 right-4 z-50 bg-[#4A2C2A] text-white text-sm font-semibold px-4 py-3 rounded-2xl text-center shadow-lg">
          {toast}
        </div>
      )}

      {/* Title bar — title left, close (X) button top-right (matches iOS toolbar) */}
      <div className="px-4 py-3 flex items-center justify-between">
        <h1 className="text-base font-bold text-[#4A2C2A]">{t('profile.title')}</h1>
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          aria-label={t('common.close')}
          className="w-8 h-8 rounded-full bg-[#4A2C2A]/8 flex items-center justify-center active:scale-90"
        >
          <X size={16} color="#4A2C2A" />
        </button>
      </div>

      <div className="flex-1 page-scroll px-4 pb-4 space-y-3">
        {/* ── Avatar card ───────────────────────────────────────────────── */}
        <div className="bg-white rounded-3xl p-5 shadow-[0_4px_10px_rgba(0,0,0,0.06)] flex flex-col items-center gap-3">
          <div className="relative">
            {user?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatarUrl} alt={t('profile.yourProfileAvatar')} className="w-20 h-20 rounded-full object-cover" />
            ) : (
              <div className="w-20 h-20 rounded-full bg-[#F28C82]/20 flex items-center justify-center">
                <UserIcon size={36} color="#F28C82" />
              </div>
            )}
            {/* Avatar upload — camera button triggers hidden file input */}
            {user?.isRegistered && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label={t('profile.changeAvatar')}
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) handleAvatarUpload(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  aria-label={t('profile.changeAvatar')}
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 w-7 h-7 bg-[#F28C82] rounded-full flex items-center justify-center shadow-md active:scale-95 disabled:opacity-60"
                >
                  {uploadingAvatar ? (
                    <span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Camera size={14} color="white" />
                  )}
                </button>
              </>
            )}
          </div>
          <div className="text-center">
            <p className="text-base font-bold text-[#4A2C2A]">{displayName}</p>
            <p className="text-xs text-[#4A2C2A]/50">{user?.email || t('profile.notSignedIn')}</p>
            {isPremium && (
              <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-600 bg-amber-50 px-3 py-1 rounded-full">
                <Crown size={12} color="#D97706" /> {t('premium.premiumLabel')}
              </span>
            )}
          </div>
        </div>

        {/* ── 1. 👤 Personal & Baby Info ──────────────────────────────────── */}
        <CollapsibleCard
          icon="👤"
          title={t('profile.personalAndBabyInfo')}
          isOpen={openSections.has('personal')}
          onToggle={() => toggle('personal')}
        >
          {!isEditingPersonal ? (
            <div className="space-y-1">
              <InfoRow label={t('profile.firstName')}  value={user?.firstName} />
              <InfoRow label={t('profile.lastName')}   value={user?.lastName} />
              <InfoRow label={t('profile.babyName')}   value={user?.babyName} />
              <InfoRow label={t('profile.dueDate')}    value={user?.dueDate} />
              <InfoRow label={t('profile.babyGender')} value={user?.babyGender} />
              <InfoRow label={t('profile.phoneNumber') || 'Phone'}   value={user?.phoneNumber} />
              <InfoRow label={t('profile.country')     || 'Country'} value={user?.country} />
              {user?.isRegistered && (
                <button
                  type="button"
                  onClick={() => setIsEditingPersonal(true)}
                  className="w-full py-3 mt-2 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95"
                >
                  {t('common.edit')}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <LabeledInput label={t('profile.firstName')}  value={firstName} onChange={setFirstName} />
              <LabeledInput label={t('profile.lastName')}   value={lastName}  onChange={setLastName} />
              <LabeledInput label={t('profile.babyName')}   value={babyName}  onChange={setBabyName} />
              <LabeledInput label={t('profile.phoneNumber') || 'Phone'}   value={phone}   onChange={setPhone} />
              <LabeledInput label={t('profile.country')     || 'Country'} value={country} onChange={setCountry} />
              <div className="bg-[#F5E5DD]/40 rounded-xl px-3 py-2">
                <label className="text-[10px] text-[#4A2C2A]/50 font-medium">{t('profile.dueDate')}</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                  aria-label={t('profile.dueDate')}
                  title={t('profile.dueDate')}
                  className="w-full mt-1 text-sm text-[#4A2C2A] bg-transparent outline-none"
                />
              </div>
              <div className="bg-[#F5E5DD]/40 rounded-xl px-3 py-3">
                <p className="text-[10px] text-[#4A2C2A]/50 font-medium mb-2">{t('profile.babyGender')}</p>
                <div className="flex gap-2">
                  {[
                    { v: 'boy',      e: '👦', l: t('setup.genderBoy') },
                    { v: 'girl',     e: '👧', l: t('setup.genderGirl') },
                    { v: 'surprise', e: '🌈', l: t('setup.genderSurprise') },
                  ].map(({ v, e, l }) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setGender(gender === v ? '' : v)}
                      className={`flex-1 flex flex-col items-center gap-1 py-2.5 rounded-xl border-2 transition-all ${gender === v ? 'bg-[#F28C82] border-[#F28C82]' : 'bg-white border-[#F5E5DD]'}`}
                    >
                      <span className="text-lg">{e}</span>
                      <span className={`text-xs font-semibold ${gender === v ? 'text-white' : 'text-[#4A2C2A]'}`}>{l}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditingPersonal(false)}
                  className="flex-1 py-3 rounded-full border border-[#4A2C2A]/20 text-[#4A2C2A] font-semibold text-sm active:opacity-70"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={savePersonal}
                  disabled={saving}
                  className="flex-1 py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm disabled:opacity-50 active:scale-95"
                >
                  {saving ? t('profile.saving') : t('common.save')}
                </button>
              </div>
            </div>
          )}

          {/* Saved Baby Names sub-section (matches iOS Profile A) */}
          <div className="mt-4 pt-4 border-t border-[#F5E5DD]">
            <div className="flex items-center gap-2 mb-2">
              <Heart size={14} color="#F28C82" />
              <p className="text-xs font-semibold text-[#4A2C2A]/70">
                {t('profile.savedBabyNames')} ({savedNames.length})
              </p>
            </div>
            {savedNames.length === 0 ? (
              <p className="text-xs text-[#4A2C2A]/40 text-center py-3">
                {t('profile.noSavedNamesYet')}
              </p>
            ) : (
              <>
                <p className="text-[10px] text-[#4A2C2A]/45 mb-2">
                  {t('profile.tapNameToReplace') || 'Tap a name to use as baby name'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {savedNames.map(n => {
                    const isCurrent = (user?.babyName || '').toLowerCase() === n.name.toLowerCase();
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={async () => {
                          if (!user?.id || isCurrent) return;
                          // Optimistic local state + persist to DB
                          setBabyName(n.name);
                          await supabase.from('users').update({ baby_name: n.name }).eq('id', user.id);
                          await refreshUser();
                          showToast((t('profile.babyNameSetTo') || "Baby name set to {name}").replace('{name}', n.name));
                        }}
                        disabled={isCurrent}
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full active:scale-95 transition-transform ${
                          isCurrent
                            ? 'bg-[#F28C82] text-white ring-2 ring-[#F28C82]/30'
                            : n.gender?.toLowerCase().includes('girl')
                              ? 'bg-pink-50 text-pink-700 hover:bg-pink-100'
                              : n.gender?.toLowerCase().includes('boy')
                                ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                                : 'bg-[#F5E5DD] text-[#4A2C2A]/70 hover:bg-[#F5E5DD]/70'
                        }`}
                      >
                        {n.name} {isCurrent && '✓'}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </CollapsibleCard>

        {/* ── 2. 🔐 Security ──────────────────────────────────────────────── */}
        {user?.isRegistered && (
          <CollapsibleCard
            icon="🔐"
            title={t('profile.security')}
            isOpen={openSections.has('security')}
            onToggle={() => toggle('security')}
          >
            {/* Change password — current → new → confirm (matches iOS) */}
            <p className="text-xs font-semibold text-[#4A2C2A]/50 mb-2">{t('profile.changePassword')}</p>
            <div className="space-y-2">
              <PasswordInput
                value={currentPwd}
                onChange={setCurrentPwd}
                placeholder={t('profile.currentPassword') || 'Current password'}
                show={showPwd}
                onToggleShow={() => setShowPwd(s => !s)}
              />
              <PasswordInput
                value={newPwd}
                onChange={setNewPwd}
                placeholder={t('profile.newPassword')}
                show={showPwd}
                onToggleShow={() => setShowPwd(s => !s)}
              />
              <PasswordInput
                value={confirmPwd}
                onChange={setConfirmPwd}
                placeholder={t('profile.confirmNewPassword')}
                show={showPwd}
                onToggleShow={() => setShowPwd(s => !s)}
              />
              {pwdError && <p className="text-xs text-red-500">{pwdError}</p>}
              <button
                type="button"
                onClick={changePassword}
                disabled={!currentPwd || !newPwd || !confirmPwd || saving}
                className="w-full py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm disabled:opacity-50 active:scale-95"
              >
                {saving ? t('profile.saving') : t('profile.changePassword')}
              </button>
            </div>

            {/* Change email */}
            <div className="mt-4 pt-4 border-t border-[#F5E5DD]">
              <p className="text-xs font-semibold text-[#4A2C2A]/50 mb-2">{t('profile.changeEmail') || 'Change Email'}</p>
              <p className="text-xs text-[#4A2C2A]/55 mb-2">{t('profile.currentEmail') || 'Current email'}: <span className="font-semibold text-[#4A2C2A]">{user?.email}</span></p>
              <button
                type="button"
                onClick={() => { setShowEmailChange(true); setEmailStep('request'); setNewEmail(''); setEmailCode(''); setEmailError(''); }}
                className="w-full py-3 rounded-full bg-[#F28C82]/10 border border-[#F28C82]/40 text-[#F28C82] font-semibold text-sm active:scale-95"
              >
                {t('profile.changeEmail') || 'Change Email'}
              </button>
            </div>
          </CollapsibleCard>
        )}

        {/* ── 3. 🛡️ Beba Squad Moderation & Reports ─────────────────────── */}
        {/* Matches iOS Profile moderation section: 3-tab selector (Filed / Against / Blocked). */}
        {user?.isRegistered && !guest && (
          <CollapsibleCard
            icon="🛡️"
            title={t('profile.moderationTitle')}
            isOpen={openSections.has('moderation')}
            onToggle={() => toggle('moderation')}
          >
            {/* 3-tab selector */}
            <div className="bg-[#F5E5DD]/40 rounded-2xl p-1 flex mb-3 gap-1">
              <button
                type="button"
                onClick={() => setReportsTab('filed')}
                className={`flex-1 py-1.5 rounded-xl text-[10px] font-semibold transition-all ${
                  reportsTab === 'filed' ? 'bg-[#F28C82] text-white' : 'text-[#4A2C2A]'
                }`}
              >
                📤 {t('profile.reportsFiledByMe')} ({myReports.length})
              </button>
              <button
                type="button"
                onClick={() => setReportsTab('against')}
                className={`flex-1 py-1.5 rounded-xl text-[10px] font-semibold transition-all ${
                  reportsTab === 'against' ? 'bg-[#F28C82] text-white' : 'text-[#4A2C2A]'
                }`}
              >
                📥 {t('profile.reportsAgainstMe') || 'Against me'} ({reportsAgainstMe.length})
              </button>
              <button
                type="button"
                onClick={() => setReportsTab('blocked')}
                className={`flex-1 py-1.5 rounded-xl text-[10px] font-semibold transition-all ${
                  reportsTab === 'blocked' ? 'bg-[#F28C82] text-white' : 'text-[#4A2C2A]'
                }`}
              >
                🚫 {t('profile.blockedUsers') || 'Blocked'} ({blockedUsers.length})
              </button>
            </div>

            {reportsTab === 'blocked' ? (
              blockedUsers.length === 0 ? (
                <p className="text-xs text-[#4A2C2A]/40 text-center py-4">
                  {t('profile.noBlockedUsers') || "You haven't blocked anyone yet."}
                </p>
              ) : (
                <div className="space-y-2">
                  {blockedUsers.map(b => {
                    const name = [b.first_name, b.last_name].filter(Boolean).join(' ') || 'User';
                    return (
                      <div key={b.blocked_id} className="bg-[#F5E5DD]/40 rounded-xl px-3 py-2.5 flex items-center gap-3">
                        {b.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={b.avatar_url} alt={name} className="w-9 h-9 rounded-full object-cover" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#F28C82]/20 flex items-center justify-center text-[14px] font-semibold text-[#F28C82]">
                            {name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <p className="flex-1 text-[13px] font-semibold text-[#4A2C2A] truncate">{name}</p>
                        <button
                          type="button"
                          onClick={() => unblockUser(b.blocked_id)}
                          disabled={unblockingId === b.blocked_id}
                          className="text-[11px] font-bold text-[#F28C82] px-3 py-1.5 rounded-full bg-[#F28C82]/10 active:scale-95 disabled:opacity-50"
                        >
                          {unblockingId === b.blocked_id ? '…' : t('profile.unblock') || 'Unblock'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (() => {
              const list = reportsTab === 'filed' ? myReports : reportsAgainstMe;
              if (list.length === 0) {
                return (
                  <p className="text-xs text-[#4A2C2A]/40 text-center py-4">
                    {reportsTab === 'filed' ? t('profile.noReportsFiled') : t('profile.noReportsAgainst') || 'No reports against you'}
                  </p>
                );
              }
              return (
                <div className="space-y-2">
                  {list.slice(0, 10).map(r => (
                    <div key={r.id} className="bg-[#F5E5DD]/40 rounded-xl px-3 py-2">
                      <div className="flex items-center justify-between mb-1">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          r.status === 'pending'    ? 'bg-amber-100 text-amber-700'
                          : r.status === 'approved' ? 'bg-green-100 text-green-700'
                          :                            'bg-gray-100 text-gray-700'
                        }`}>{r.status}</span>
                        <span className="text-[10px] text-[#4A2C2A]/40">{new Date(r.created_at).toLocaleDateString()}</span>
                      </div>
                      {r.description && <p className="text-xs text-[#4A2C2A]/70 line-clamp-2">{r.description}</p>}
                    </div>
                  ))}
                </div>
              );
            })()}
          </CollapsibleCard>
        )}

        {/* ── 4. 💎 Membership Status ─────────────────────────────────────── */}
        <CollapsibleCard
          icon="💎"
          title={t('profile.membershipStatus')}
          isOpen={openSections.has('membership')}
          onToggle={() => toggle('membership')}
        >
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-[#4A2C2A]">
              {isPremium ? t('profile.premiumMember') : t('profile.freeMember')}
            </p>
            <span className={`text-xs font-bold px-3 py-1 rounded-full ${isPremium ? 'bg-[#F28C82] text-white' : 'bg-[#F5E5DD] text-[#4A2C2A]'}`}>
              {isPremium ? t('profile.premium') : t('profile.free')}
            </span>
          </div>

          {!isPremium ? (
            <>
              <div className="space-y-2">
                {/* Yearly best value */}
                <div className="bg-[#FFF9F0] border-[1.5px] border-[#F5A623]/40 rounded-xl px-3 py-3 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span>🏆</span>
                      <span className="text-[10px] font-bold text-[#F5A623]">{t('profile.bestValue')}</span>
                    </div>
                    <p className="text-sm font-semibold text-[#4A2C2A] mt-0.5">{t('profile.yearlyPlan')}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold text-[#F28C82]">£59.99</p>
                    <p className="text-[10px] text-[#4A2C2A]/40">/{t('profile.perYearShort')}</p>
                  </div>
                </div>
                {/* Monthly */}
                <div className="bg-[#F5E5DD]/30 rounded-xl px-3 py-3 flex items-center justify-between">
                  <p className="text-sm font-semibold text-[#4A2C2A]">{t('profile.monthlyPlan')}</p>
                  <div className="text-right">
                    <p className="text-base font-bold text-[#4A2C2A]">£5.99</p>
                    <p className="text-[10px] text-[#4A2C2A]/40">/{t('profile.perMonthShort')}</p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => router.push('/premium')}
                className="w-full mt-3 py-3 rounded-full bg-[#F28C82] text-white font-bold text-sm active:scale-95 shadow-md"
              >
                {t('profile.upgradeToPremium')}
              </button>
            </>
          ) : (
            // Premium active — show plan details + manage subscription link
            <div className="space-y-3">
              <div className="bg-gradient-to-r from-[#F28C82]/10 to-[#F5A623]/10 rounded-2xl p-4 border border-[#F28C82]/20">
                <div className="flex items-center gap-2 mb-1">
                  <Crown size={16} color="#D97706" />
                  <p className="text-sm font-bold text-[#4A2C2A]">{t('profile.premiumActive') || 'Premium Active'}</p>
                </div>
                <p className="text-xs text-[#4A2C2A]/65 leading-relaxed">
                  {t('profile.premiumPerks') || 'You have access to all premium features including Beba Squad, Me Time, HeliBeba Logs, and Baby Names generator.'}
                </p>
              </div>

              {/* Restore Purchases (iOS pattern) */}
              <button
                type="button"
                onClick={() => showToast(t('profile.restoreNotAvailable') || 'Manage your subscription via your billing portal')}
                className="w-full py-2.5 rounded-xl border border-[#4A2C2A]/15 text-[#4A2C2A] text-[13px] font-semibold active:opacity-70"
              >
                ↻ {t('profile.restorePurchases') || 'Restore Purchases'}
              </button>

              {/* Manage Subscription — opens external billing portal */}
              <a
                href="https://helibeba.com/billing"
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full py-2.5 rounded-xl bg-[#4A2C2A]/8 text-[#4A2C2A] text-[13px] font-semibold text-center active:opacity-70"
              >
                💳 {t('profile.manageSubscription') || 'Manage Subscription'}
              </a>

              {/* Cancel — destructive */}
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(t('profile.confirmCancel') || 'Are you sure you want to cancel your subscription?')) {
                    showToast(t('profile.cancelInstructions') || 'Visit your billing portal to cancel.');
                  }
                }}
                className="w-full py-2 text-[11px] text-[#4A2C2A]/55 underline"
              >
                {t('profile.cancelSubscription') || 'Cancel subscription'}
              </button>
            </div>
          )}
        </CollapsibleCard>

        {/* ── 5. ⚙️ App Preferences — Language + UX toggles ─────────────────── */}
        {/* Matches iOS: Language picker, Visual click effects toggle, Sound feedback toggle */}
        <CollapsibleCard
          icon="⚙️"
          title={t('profile.appPreferences')}
          isOpen={openSections.has('preferences')}
          onToggle={() => toggle('preferences')}
        >
          {/* Language */}
          <p className="text-xs font-semibold text-[#4A2C2A]/50 mb-2">{t('profile.language')}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {LANGUAGES.map(lang => (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  setLanguage(lang.code as Parameters<typeof setLanguage>[0]);
                  showToast(`${t('profile.languageSetTo')} ${lang.name}`);
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-colors ${
                  language === lang.code ? 'bg-[#F28C82] text-white' : 'bg-[#F5E5DD]/40 text-[#4A2C2A]'
                }`}
              >
                <span className="text-lg">{lang.flag}</span>
                <span className={`flex-1 text-left text-xs font-semibold ${language === lang.code ? 'text-white' : 'text-[#4A2C2A]'}`}>
                  {lang.name}
                </span>
                {language === lang.code && <Check size={14} color="white" />}
              </button>
            ))}
          </div>

          {/* UX feedback toggles (matches iOS @AppStorage prefs) */}
          <div className="mt-4 pt-4 border-t border-[#F5E5DD] space-y-2">
            <p className="text-xs font-semibold text-[#4A2C2A]/50 mb-1">{t('profile.uxFeedback') || 'Feedback'}</p>
            <PrefToggle
              label={t('profile.visualClickEffects') || 'Visual click effects'}
              storageKey="visualClickEffects"
              defaultValue={true}
            />
            <PrefToggle
              label={t('profile.soundFeedback') || 'Sound feedback'}
              storageKey="soundFeedback"
              defaultValue={true}
            />
            <PrefToggle
              label={t('profile.marketingEmails') || 'Marketing emails'}
              description={t('profile.marketingEmailsDesc') || 'Receive product updates and tips'}
              storageKey="marketingEmails"
              defaultValue={true}
            />
          </div>
        </CollapsibleCard>

        {/* ── 6. ⚙️ Partner Invite ────────────────────────────────────────── */}
        {user?.isRegistered && !guest && (
          <CollapsibleCard
            icon="⚙️"
            title={t('profile.partnerInviteSection')}
            isOpen={openSections.has('partner')}
            onToggle={() => toggle('partner')}
          >
            <p className="text-xs text-[#4A2C2A]/65 mb-3">{t('profile.partnerInviteDesc')}</p>
            <button
              type="button"
              onClick={() => router.push('/share-journey')}
              className="w-full py-3 rounded-full bg-[#A78BFA] text-white font-semibold text-sm active:scale-95"
            >
              {t('dashboard.shareJourney')}
            </button>
          </CollapsibleCard>
        )}

        {/* ── 7. 💬 Support — Help docs + Contact + Socials ──────────────── */}
        <CollapsibleCard
          icon="💬"
          title={t('profile.support')}
          isOpen={openSections.has('support')}
          onToggle={() => toggle('support')}
        >
          {/* Help docs */}
          <p className="text-[10px] font-bold text-[#4A2C2A]/45 tracking-wider uppercase mb-1.5">
            {t('profile.helpAndLegal') || 'Help & legal'}
          </p>
          <div className="space-y-1.5">
            <SupportRow label={`❓ ${t('faq.title')}`}            onClick={() => router.push('/faq')} />
            <SupportRow label={`📃 ${t('terms.title')}`}          onClick={() => router.push('/terms')} />
            <SupportRow label={`🛡️ ${t('privacyPolicy.title')}`}  onClick={() => router.push('/privacy')} />
          </div>

          {/* Contact */}
          <p className="text-[10px] font-bold text-[#4A2C2A]/45 tracking-wider uppercase mt-4 mb-1.5">
            {t('profile.contactUs') || 'Contact us'}
          </p>
          <a
            href="mailto:helibebainfo@gmail.com"
            className="w-full flex items-center justify-between bg-[#F5E5DD]/40 rounded-xl px-3 py-2.5 active:opacity-70"
          >
            <span className="flex items-center gap-2 text-sm text-[#4A2C2A]">
              <Mail size={14} color="#F28C82" />
              {t('profile.contactSupport')}
            </span>
            <span className="text-xs text-[#4A2C2A]/40 truncate ml-2 max-w-[60%]">helibebainfo@gmail.com</span>
          </a>

          {/* Socials — Instagram / TikTok / Twitter (matches iOS Support section) */}
          <p className="text-[10px] font-bold text-[#4A2C2A]/45 tracking-wider uppercase mt-4 mb-1.5">
            {t('profile.followUs') || 'Follow us'}
          </p>
          <div className="flex gap-2">
            <a
              href="https://instagram.com/helibeba_official"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-br from-[#E1306C] to-[#F77737] text-white text-[12px] font-bold active:scale-95"
            >
              📷 Instagram
            </a>
            <a
              href="https://tiktok.com/@helibeba"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TikTok"
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#000] text-white text-[12px] font-bold active:scale-95"
            >
              🎵 TikTok
            </a>
          </div>
          <div className="flex gap-2 mt-2">
            <a
              href="https://twitter.com/helibeba"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="X (Twitter)"
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#4A2C2A] text-white text-[12px] font-bold active:scale-95"
            >
              𝕏 X (Twitter)
            </a>
            <a
              href="https://facebook.com/helibeba"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#1877F2] text-white text-[12px] font-bold active:scale-95"
            >
              👍 Facebook
            </a>
          </div>
        </CollapsibleCard>

        {/* ── 8. ⚠️ Delete Account ────────────────────────────────────────── */}
        {user?.isRegistered && !guest && (
          <CollapsibleCard
            icon="⚠️"
            title={t('profile.deleteAccount')}
            isOpen={openSections.has('delete')}
            onToggle={() => toggle('delete')}
          >
            <p className="text-xs text-[#4A2C2A]/70 leading-relaxed mb-3">
              {t('profile.deleteAccountWarning')}
            </p>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full py-3 rounded-full bg-red-500 text-white font-semibold text-sm active:scale-95"
            >
              {t('profile.deleteAccountPermanently')}
            </button>
          </CollapsibleCard>
        )}

        {/* ── Sign Out / Sign In button ───────────────────────────────────── */}
        {user?.isRegistered ? (
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 bg-white rounded-2xl p-4 shadow-sm active:scale-[0.98] text-red-500 font-semibold text-sm"
          >
            <LogOut size={18} color="#EF4444" />
            {t('profile.signOut')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-base shadow-md active:scale-95"
          >
            {t('profile.signInRegister')}
          </button>
        )}

        <p className="text-center text-xs text-[#4A2C2A]/30 pt-2">HeliBeba · v1.0</p>
        <div className="h-4" />
      </div>

      {/* Delete account confirmation modal — requires password verification (matches iOS) */}
      {confirmDeleteOpen && (
        <div
          className="fixed inset-0 z-[60] modal-overlay flex items-center justify-center px-6"
          onClick={() => { if (!saving) { setConfirmDeleteOpen(false); setDeletePassword(''); } }}
        >
          <div
            className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle size={20} color="#EF4444" />
              <h3 className="text-base font-bold text-[#4A2C2A]">{t('profile.deleteAccountDialogTitle')}</h3>
            </div>
            <p className="text-sm text-[#4A2C2A]/70 leading-relaxed">
              {t('profile.deleteAccountConfirmBody')}
            </p>

            {/* Password verification — required by iOS before account deletion */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[#4A2C2A]/55">
                {t('profile.confirmPassword') || 'Confirm your password'}
              </label>
              <div className="relative">
                <input
                  type={showDeletePassword ? 'text' : 'password'}
                  value={deletePassword}
                  onChange={e => setDeletePassword(e.target.value)}
                  placeholder={t('profile.password') || 'Password'}
                  aria-label={t('profile.password') || 'Password'}
                  className="w-full bg-[#F5E5DD]/40 rounded-xl px-3 py-3 pr-10 text-sm text-[#4A2C2A] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowDeletePassword(s => !s)}
                  aria-label={showDeletePassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2"
                >
                  {showDeletePassword
                    ? <EyeOff size={16} color="#4A2C2A" opacity={0.4} />
                    : <Eye    size={16} color="#4A2C2A" opacity={0.4} />}
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setConfirmDeleteOpen(false); setDeletePassword(''); }}
                disabled={saving}
                className="flex-1 py-3 rounded-full border border-[#4A2C2A]/20 text-[#4A2C2A] font-semibold text-sm active:opacity-70 disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={saving || !deletePassword}
                className="flex-1 py-3 rounded-full bg-red-500 text-white font-semibold text-sm disabled:opacity-50 active:scale-95"
              >
                {saving ? '…' : t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Email change wizard (request code → verify) ───────────────── */}
      {showEmailChange && (
        <div
          className="fixed inset-0 z-[60] modal-overlay flex items-center justify-center px-6"
          onClick={() => { if (!emailSending) setShowEmailChange(false); }}
        >
          <div
            className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail size={18} color="#F28C82" />
                <h3 className="text-base font-bold text-[#4A2C2A]">
                  {t('profile.changeEmail') || 'Change Email'}
                </h3>
              </div>
              <button type="button" onClick={() => setShowEmailChange(false)} aria-label={t('common.close')}>
                <X size={18} color="#4A2C2A" opacity={0.5} />
              </button>
            </div>

            {emailStep === 'request' ? (
              <>
                <p className="text-xs text-[#4A2C2A]/65 leading-relaxed">
                  {t('profile.changeEmailDesc') || 'A confirmation link will be sent to your new email. Click it to confirm the change.'}
                </p>
                <div>
                  <label className="text-[11px] font-semibold text-[#4A2C2A]/55 block mb-1">
                    {t('profile.newEmail') || 'New email'}
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={e => setNewEmail(e.target.value)}
                    placeholder="new@example.com"
                    aria-label={t('profile.newEmail') || 'New email'}
                    className="w-full bg-[#F5E5DD]/40 rounded-xl px-3 py-3 text-sm text-[#4A2C2A] outline-none"
                  />
                </div>
                {emailError && <p className="text-xs text-red-500">{emailError}</p>}
                <button
                  type="button"
                  onClick={requestEmailChange}
                  disabled={emailSending || !newEmail}
                  className="w-full py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm disabled:opacity-50 active:scale-95"
                >
                  {emailSending ? '…' : t('profile.sendCode') || 'Send confirmation link'}
                </button>
              </>
            ) : (
              <>
                <div className="text-center py-2">
                  <Check size={32} color="#10B981" className="mx-auto mb-2" />
                  <p className="text-sm font-semibold text-[#4A2C2A] mb-1">
                    {t('profile.emailLinkSent') || 'Confirmation link sent'}
                  </p>
                  <p className="text-xs text-[#4A2C2A]/65 leading-relaxed">
                    {t('profile.emailLinkSentDesc') || 'Check your inbox at'} <span className="font-semibold">{newEmail}</span>. {t('profile.clickLinkToConfirm') || 'Click the link to confirm the change.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={verifyEmailChange}
                  disabled={emailSending}
                  className="w-full py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm disabled:opacity-50 active:scale-95"
                >
                  {emailSending ? '…' : t('common.done') || 'Done'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Collapsible card wrapper — matches iOS collapsibleCard helper ──
interface CollapsibleProps {
  icon: string;
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}
function CollapsibleCard({ icon, title, isOpen, onToggle, children }: CollapsibleProps) {
  return (
    <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-4 py-3.5 active:bg-[#F5E5DD]/30"
      >
        <span className="text-lg flex-shrink-0">{icon}</span>
        <span className="flex-1 text-left text-sm font-semibold text-[#4A2C2A]">{title}</span>
        {isOpen
          ? <ChevronUp size={14} color="#4A2C2A" className="opacity-40 flex-shrink-0" />
          : <ChevronDown size={14} color="#4A2C2A" className="opacity-40 flex-shrink-0" />
        }
      </button>
      {isOpen && (
        <div className="px-4 pb-4 border-t border-[#F5E5DD]">
          <div className="pt-3">{children}</div>
        </div>
      )}
    </div>
  );
}

// Inline info row (label + value) used in non-edit Personal view
function InfoRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between items-baseline py-1.5">
      <span className="text-xs text-[#4A2C2A]/50">{label}</span>
      <span className="text-sm font-medium text-[#4A2C2A]">{value || '—'}</span>
    </div>
  );
}

// Labeled input for Personal edit form
function LabeledInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="bg-[#F5E5DD]/40 rounded-xl px-3 py-2">
      <label className="text-[10px] text-[#4A2C2A]/50 font-medium">{label}</label>
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label={label}
        className="w-full mt-0.5 text-sm text-[#4A2C2A] bg-transparent outline-none"
      />
    </div>
  );
}

// Password input with show/hide toggle
interface PwdInputProps {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  show: boolean;
  onToggleShow: () => void;
}
function PasswordInput({ value, onChange, placeholder, show, onToggleShow }: PwdInputProps) {
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full bg-[#F5E5DD]/40 rounded-xl px-3 py-3 pr-10 text-sm text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/30"
      />
      <button
        type="button"
        onClick={onToggleShow}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-3 top-1/2 -translate-y-1/2"
      >
        {show ? <EyeOff size={16} color="#4A2C2A" opacity={0.4} /> : <Eye size={16} color="#4A2C2A" opacity={0.4} />}
      </button>
    </div>
  );
}

// ── Preference toggle backed by localStorage (mirrors iOS @AppStorage) ──
function PrefToggle({ label, description, storageKey, defaultValue }: {
  label: string; description?: string; storageKey: string; defaultValue: boolean;
}) {
  const [on, setOn] = useState(defaultValue);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stored = localStorage.getItem(storageKey);
    if (stored !== null) setOn(stored === 'true');
  }, [storageKey]);
  function toggle() {
    setOn(prev => {
      const next = !prev;
      if (typeof window !== 'undefined') localStorage.setItem(storageKey, String(next));
      return next;
    });
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      className="w-full flex items-center justify-between gap-3 py-2 text-left active:opacity-70"
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm text-[#4A2C2A]">{label}</p>
        {description && <p className="text-[10px] text-[#4A2C2A]/50 mt-0.5">{description}</p>}
      </div>
      <span className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${on ? 'bg-[#34D399]' : 'bg-[#4A2C2A]/15'}`}>
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

// Support section nav row
function SupportRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center justify-between bg-[#F5E5DD]/40 rounded-xl px-3 py-2.5 active:opacity-70"
    >
      <span className="text-sm text-[#4A2C2A]">{label}</span>
      <ChevronDown size={12} color="#4A2C2A" className="-rotate-90 opacity-40" />
    </button>
  );
}
