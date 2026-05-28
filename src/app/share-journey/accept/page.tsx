'use client';

// GuestInviteAcceptPage — mirrors iOS GuestInviteAcceptView.swift exactly.
// Accepts an invite link OR raw token. Can be opened with ?token=xxx for direct deep-link.
// On success: stores guest session in localStorage and navigates to /dashboard.
import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, Link2, CheckCircle2, Clipboard, AlertCircle } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useUser } from '@/contexts/UserContext';
import { supabase } from '@/lib/supabase';

// Extract a token from a URL, raw paste, or pre-filled value.
// iOS supports: full URL (helibeba.com/share-journey/accept/{token}),
// helibeba:// deep link, or just the raw 32+ char token.
function extractToken(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Already a raw token (32+ alphanumeric)
  if (/^[a-zA-Z0-9_-]{16,}$/.test(trimmed)) return trimmed;

  // Try as URL — last path segment after /accept/ or query ?token=
  try {
    const url = new URL(trimmed.replace(/^helibeba:\/\//, 'https://helibeba.com/'));
    const queryToken = url.searchParams.get('token');
    if (queryToken) return queryToken;
    const parts = url.pathname.split('/').filter(Boolean);
    // /share-journey/accept/{token}
    const idx = parts.indexOf('accept');
    if (idx >= 0 && parts[idx + 1]) return parts[idx + 1];
    // Last segment fallback
    if (parts.length > 0) return parts[parts.length - 1];
  } catch {
    // Not a URL — fall through
  }

  return null;
}

function relationshipEmoji(type: string): string {
  if (type === 'partner') return '💑';
  if (type === 'family')  return '👨‍👩‍👧';
  if (type === 'friend')  return '👥';
  return '💝';
}

function AcceptInviteInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useLanguage();
  const { startGuestSession } = useUser();

  // If opened with ?token=xxx, pre-fill the input
  const initialToken = params.get('token') ?? '';

  const [inviteLinkInput, setInviteLinkInput] = useState<string>(initialToken);
  const [guestName, setGuestName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [inviteInfo, setInviteInfo] = useState<{
    ownerName: string;
    ownerBabyName?: string;
    relationshipType: string;
    suggestedName?: string;
  } | null>(null);
  const [accepted, setAccepted] = useState(false);

  // Auto-load invite info on mount if token provided via URL
  useEffect(() => {
    if (initialToken) {
      loadInviteInfo(initialToken);
    }
    // Clear any stale guest session BEFORE processing a new invite
    if (typeof window !== 'undefined') {
      ['guestSessionToken','guestOwnerData','guestRelationshipType','guestCanWrite','guestName']
        .forEach(k => localStorage.removeItem(k));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Step 1: Look up invite metadata (owner, relationship, suggested guest name)
  const loadInviteInfo = async (rawToken: string) => {
    setError(''); setLoading(true); setInviteInfo(null);
    const token = extractToken(rawToken);
    if (!token) {
      setError(t('guestInvite.invalidLink'));
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/partner-invite/get-info?token=${encodeURIComponent(token)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load invitation');

      const payload = data.data || data;
      const { invite, owner } = payload;
      if (!invite) throw new Error('Invitation not found or has been removed.');

      // If already accepted, jump straight to dashboard with the existing session
      if (invite.accepted_at) {
        const ownerData = {
          id: invite.owner_id,
          firstName: owner?.first_name || '',
          lastName: owner?.last_name || '',
          babyName: owner?.baby_name || null,
          dueDate: owner?.due_date || null,
          userType: owner?.user_type || 'free',
        };
        startGuestSession({
          token,
          ownerId: invite.owner_id,
          ownerData,
          relationshipType: invite.relationship_type,
          canWrite: invite.relationship_type !== 'friend',
          name: invite.name || 'Guest',
        });
        router.replace('/dashboard');
        return;
      }

      setInviteInfo({
        ownerName: owner?.first_name ? `${owner.first_name} ${owner.last_name || ''}`.trim() : 'Someone special',
        ownerBabyName: owner?.baby_name || undefined,
        relationshipType: invite.relationship_type,
        suggestedName: invite.name || '',
      });
      if (invite.name) setGuestName(invite.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load invitation';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Accept invite — POST name & token, receive sessionToken
  const handleAccept = async () => {
    if (!guestName.trim()) {
      setError(t('inviteAccept.pleaseEnterName'));
      return;
    }
    const token = extractToken(inviteLinkInput);
    if (!token) {
      setError(t('guestInvite.invalidLink'));
      return;
    }

    setLoading(true); setError('');
    try {
      // 1. Update name in shared_journey via Supabase (matches frontend)
      await supabase
        .from('shared_journey')
        .update({ name: guestName.trim(), accepted_at: new Date().toISOString() })
        .eq('invite_token', token);

      // 2. Call accept API to issue session token
      const res = await fetch(`/api/partner-invite/accept?token=${encodeURIComponent(token)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to accept invitation');

      const accept = data.data || data;
      if (!accept.sessionToken) throw new Error('No session token received');

      // 3. Start the guest session in our context (which also persists to localStorage)
      startGuestSession({
        token: accept.sessionToken,
        ownerId: accept.ownerData?.id || '',
        ownerData: accept.ownerData,
        relationshipType: accept.relationshipType,
        canWrite: accept.canWrite,
        name: guestName.trim(),
      });

      setAccepted(true);
      setTimeout(() => router.replace('/dashboard'), 1500);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to accept invitation';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Paste-from-clipboard helper
  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setInviteLinkInput(text);
    } catch {
      // Clipboard permission denied — silent fail (user can paste manually)
    }
  };

  // ── Success state ────────────────────────────────────────────────
  if (accepted && inviteInfo) {
    return (
      <div className="splash-bg flex flex-col items-center justify-center h-full px-6 gap-5">
        <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
          <CheckCircle2 size={42} color="#16A34A" />
        </div>
        <h2 className="text-2xl font-bold text-[#4A2C2A] text-center">
          {t('inviteAccept.welcomeGuest').replace('{{name}}', guestName).replace('{name}', guestName)}
        </h2>
        <p className="text-sm text-[#4A2C2A]/60 text-center">
          {t('inviteAccept.connectedToJourney').replace('{{ownerName}}', inviteInfo.ownerName).replace('{ownerName}', inviteInfo.ownerName)}
        </p>
        <div className="text-5xl">🎉</div>
      </div>
    );
  }

  return (
    <div className="splash-bg flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center px-4 py-3 border-b border-[#F5E5DD]">
        <button type="button" onClick={() => router.back()} className="flex items-center gap-1 text-[#F28C82] py-1">
          <ChevronLeft size={20} strokeWidth={2.5} />
          <span className="text-sm font-medium">{t('common.back')}</span>
        </button>
        <h1 className="flex-1 text-center text-base font-bold text-[#4A2C2A] -ml-12">
          {t('guestInvite.joinWithInvite')}
        </h1>
      </div>

      <div className="flex-1 page-scroll px-6 py-8 flex flex-col gap-5">
        {/* Hero icon */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-20 h-20 rounded-full bg-[#F28C82]/12 flex items-center justify-center">
            <Link2 size={36} color="#F28C82" />
          </div>
          <h2 className="text-xl font-bold text-[#4A2C2A] text-center">
            {t('guestInvite.joinJourney')}
          </h2>
          <p className="text-sm text-[#4A2C2A]/60 text-center px-2 leading-relaxed">
            {t('guestInvite.pasteInviteDesc')}
          </p>
        </div>

        {/* Step 1: Token input + paste button (only when no invite loaded yet) */}
        {!inviteInfo && (
          <div className="bg-white rounded-2xl shadow-sm p-4 space-y-3">
            <label className="text-xs font-medium text-[#4A2C2A]/60">
              {t('guestInvite.inviteLinkOrToken')}
            </label>
            <textarea
              value={inviteLinkInput}
              onChange={e => setInviteLinkInput(e.target.value)}
              placeholder={t('guestInvite.pasteLinkPlaceholder')}
              rows={3}
              aria-label={t('guestInvite.inviteLinkAria')}
              className="w-full text-sm text-[#4A2C2A] bg-[#F5E5DD]/40 border border-[#F5E5DD] rounded-xl px-3 py-2 outline-none focus:border-[#F28C82] resize-none"
              autoCapitalize="none"
              autoCorrect="off"
            />
            <button type="button" onClick={handlePaste}
              className="flex items-center gap-1 text-xs font-medium text-[#F28C82] active:opacity-60">
              <Clipboard size={14} />
              {t('guestInvite.pasteFromClipboard')}
            </button>

            {error && (
              <div className="flex items-start gap-2 bg-red-50 rounded-xl p-3">
                <AlertCircle size={16} color="#DC2626" className="flex-shrink-0 mt-0.5" />
                <p className="text-xs text-red-600">{error}</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => loadInviteInfo(inviteLinkInput)}
              disabled={!inviteLinkInput.trim() || loading}
              className="w-full py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm shadow-[0_6px_12px_rgba(242,140,130,0.4)] disabled:opacity-50 active:scale-95 transition-transform"
            >
              {loading ? '...' :t('guestInvite.checkInvite')}
            </button>
          </div>
        )}

        {/* Step 2: Confirmed invite info — owner card + name input + accept button */}
        {inviteInfo && (
          <>
            <div className="bg-white rounded-2xl shadow-sm p-5 flex flex-col items-center gap-3">
              <div className="text-5xl">{relationshipEmoji(inviteInfo.relationshipType)}</div>
              <h3 className="text-lg font-bold text-[#4A2C2A] text-center">
                {t('inviteAccept.youreInvited')}
              </h3>
              <p className="text-sm text-[#4A2C2A]/70 text-center">
                <strong className="text-[#4A2C2A]">{inviteInfo.ownerName}</strong>
                {' '}
                {t('inviteAccept.invitesYouAs')}
                {' '}
                <strong className="text-[#F28C82] capitalize">{inviteInfo.relationshipType}</strong>
                {inviteInfo.ownerBabyName && (
                  <>
                    {' '}—{' '}{inviteInfo.ownerBabyName}{' '}is on the way! 👶
                  </>
                )}
              </p>
            </div>

            <div className="bg-white rounded-2xl shadow-sm p-4 space-y-3">
              <label className="text-xs font-medium text-[#4A2C2A]/60">
                {t('inviteAccept.yourName')}
              </label>
              <input
                type="text"
                value={guestName}
                onChange={e => setGuestName(e.target.value)}
                placeholder={t('inviteAccept.namePlaceholder')}
                aria-label={t('guestInvite.guestNameAria')}
                className="w-full text-sm text-[#4A2C2A] bg-[#F5E5DD]/40 border border-[#F5E5DD] rounded-xl px-3 py-3 outline-none focus:border-[#F28C82]"
              />

              {error && (
                <div className="flex items-start gap-2 bg-red-50 rounded-xl p-3">
                  <AlertCircle size={16} color="#DC2626" className="flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-red-600">{error}</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleAccept}
                disabled={!guestName.trim() || loading}
                className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-base shadow-[0_8px_16px_rgba(242,140,130,0.4)] disabled:opacity-50 active:scale-95 transition-transform"
              >
                {loading
                  ? t('inviteAccept.accepting')
                  : t('guestInvite.acceptInvite')}
              </button>
            </div>
          </>
        )}

        <div className="h-4" />
      </div>
    </div>
  );
}

// Suspense wrapper required by Next.js 16 for useSearchParams
export default function AcceptInvitePage() {
  return (
    <Suspense fallback={
      <div className="splash-bg flex items-center justify-center h-full">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    }>
      <AcceptInviteInner />
    </Suspense>
  );
}
