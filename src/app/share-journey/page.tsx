'use client';

// Share Journey — mirrors iOS ShareJourneyView.swift EXACTLY.
// Layout:
//   1. Hero — 👨‍👩‍👧 emoji + title + subtitle
//   2. Invite Form Card — guest count pill, name input, 3 relationship pills, Send Invite
//   3. Guests List Card (only if guests exist) — per-guest row with status badge + share/delete
//   4. Access Info Card — 3 rows describing partner/family/friend permissions
//
// Insert flow: a UUID token + a row into BOTH `shared_journey` AND `guest_sessions`
// (matches iOS sendInvite for web ↔ iOS ↔ mobile cross-sync).

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Send, Share2, Trash2, Copy } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

// Mirrors iOS GuestSession columns from guest_sessions table.
interface GuestSessionRow {
  id: string;
  token: string;
  owner_id: string;
  guest_name: string;
  guest_relationship: 'partner' | 'family' | 'friend';
  permissions: string;
  status: string;       // 'pending' | 'accepted' | 'expired'
  expires_at: string;
  created_at: string;
}

type Relationship = 'partner' | 'family' | 'friend';

const MAX_GUESTS = 5;

const REL_META: Record<Relationship, { emoji: string; color: string; bg: string; label: string }> = {
  partner: { emoji: '💑',        color: '#F28C82', bg: '#F28C821F', label: 'Partner' },
  family:  { emoji: '👨‍👩‍👧', color: '#9B72CF', bg: '#9B72CF1F', label: 'Family'  },
  friend:  { emoji: '👥',        color: '#A5C9A4', bg: '#A5C9A41F', label: 'Friend'  },
};

// Permissions derived from relationship type (mirrors iOS permissionsFor()).
function permissionsFor(rel: Relationship): string {
  return rel === 'friend' ? 'read_only' : 'read_write';
}

// 30-day-from-now ISO string for the invite expiration.
function thirtyDaysFromNow(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString();
}

// Placeholder email matching iOS / web format.
function placeholderEmail(name: string): string {
  const clean = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const ts = Math.floor(Date.now() / 1000);
  const rand = Math.floor(Math.random() * 1000);
  return `${clean}-${ts}-${rand}@guest.helibeba.com`;
}

// crypto.randomUUID is available in modern browsers and Node 19+.
function newToken(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export default function ShareJourneyPage() {
  const { user } = useUser();
  const { t } = useLanguage();
  const router = useRouter();

  const isAdmin = user?.role === 'admin' || user?.role === 'master_admin';
  const isPremium = user?.isPremium || isAdmin;

  const [guestName, setGuestName] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('partner');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [guests, setGuests] = useState<GuestSessionRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Invite-link sheet state (shown after a successful insert).
  const [showInviteSheet, setShowInviteSheet] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [invitedName, setInvitedName] = useState('');
  const [copied, setCopied] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<GuestSessionRow | null>(null);

  // ── Load guests — merges guest_sessions (iOS/mobile) + shared_journey (web) ──
  // Mirrors iOS ShareJourneyView.swift loadGuests: read from BOTH tables and dedupe
  // by token so all 3 platforms see the same invites regardless of where they were
  // created. Without this merge, invites created on web are invisible on mobile.
  const loadGuests = useCallback(async () => {
    if (!user?.id) { setLoading(false); return; }
    setLoading(true);

    // Read both tables in parallel
    const [{ data: sessRows }, { data: webRows }] = await Promise.all([
      supabase
        .from('guest_sessions')
        .select('id, token, owner_id, guest_name, guest_relationship, permissions, status, expires_at, created_at')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('shared_journey')
        .select('id, owner_id, name, relationship_type, invite_token, is_active, accepted_at, created_at')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
    ]);

    const sessions = (sessRows as GuestSessionRow[]) || [];
    // Convert shared_journey rows to GuestSessionRow shape so the UI can render uniformly.
    interface WebRow { id: string; owner_id: string; name: string | null; relationship_type: 'partner' | 'family' | 'friend'; invite_token: string; is_active: boolean; accepted_at: string | null; created_at: string | null }
    const webMapped: GuestSessionRow[] = ((webRows as WebRow[]) || []).map(w => ({
      id: w.id,
      token: w.invite_token,
      owner_id: w.owner_id,
      guest_name: w.name || 'Guest',
      guest_relationship: w.relationship_type,
      permissions: w.relationship_type === 'friend' ? 'read_only' : 'read_write',
      // shared_journey uses is_active + accepted_at instead of status
      status: !w.is_active ? 'expired' : w.accepted_at ? 'accepted' : 'pending',
      expires_at: '',
      created_at: w.created_at || '',
    }));

    // Dedupe by token — prefer the guest_sessions row when both exist (it has expiry)
    const seen = new Set<string>();
    const merged: GuestSessionRow[] = [];
    for (const r of sessions) {
      if (!seen.has(r.token)) { seen.add(r.token); merged.push(r); }
    }
    for (const r of webMapped) {
      if (!seen.has(r.token)) { seen.add(r.token); merged.push(r); }
    }
    setGuests(merged);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { loadGuests(); }, [loadGuests]);

  const activeGuestCount = guests.filter(g => g.status !== 'expired').length;

  // ── Send invite ──
  // Mirrors iOS sendInvite (ShareJourneyView.swift:647-720): inserts into BOTH
  // `shared_journey` (web's primary table) AND `guest_sessions` (iOS table) so all
  // three platforms see the same invite. If `shared_journey` insert fails (table may
  // not exist on every environment) we still continue with `guest_sessions`.
  const sendInvite = async () => {
    setErrorMsg('');
    const name = guestName.trim();
    // `nameTooShort` + `maxReached` use the existing translation keys (use {max} placeholder).
    if (name.length < 2) { setErrorMsg(t('shareJourney.nameTooShort')); return; }
    if (activeGuestCount >= MAX_GUESTS) {
      setErrorMsg(t('shareJourney.maxReached').replace('{max}', String(MAX_GUESTS)));
      return;
    }
    if (!user?.id) return;

    setIsSending(true);
    try {
      const token = newToken();
      const expiresAt = thirtyDaysFromNow();
      const permissions = permissionsFor(relationship);
      const email = placeholderEmail(name);

      // A. Web primary table — best-effort (ignore failure).
      try {
        await supabase.from('shared_journey').insert({
          owner_id: user.id,
          email,
          name,
          relationship_type: relationship,
          invite_token: token,
          is_active: true,
        });
      } catch { /* shared_journey may not exist — that's fine */ }

      // B. iOS primary table — REQUIRED for the accept flow.
      const { error } = await supabase.from('guest_sessions').insert({
        token,
        owner_id: user.id,
        guest_name: name,
        guest_relationship: relationship,
        permissions,
        expires_at: expiresAt,
        status: 'pending',
      });
      if (error) { setErrorMsg(error.message); return; }

      // Show invite link sheet
      const base = typeof window !== 'undefined' ? window.location.origin : 'https://helibeba.com';
      setInviteLink(`${base}/share-journey/accept?token=${token}`);
      setInvitedName(name);
      setShowInviteSheet(true);
      setGuestName('');
      // Refresh list
      await loadGuests();
    } finally {
      setIsSending(false);
    }
  };

  // ── Delete guest (revoke access) ──
  const deleteGuest = async (guest: GuestSessionRow) => {
    if (!user?.id) return;
    await supabase.from('guest_sessions').delete().eq('id', guest.id).eq('owner_id', user.id);
    // Best-effort: also remove the matching shared_journey row.
    try { await supabase.from('shared_journey').delete().eq('invite_token', guest.token); } catch { /* noop */ }
    setDeleteTarget(null);
    await loadGuests();
  };

  // ── Copy invite link to clipboard ──
  const copyInvite = async () => {
    if (!navigator.clipboard) return;
    try { await navigator.clipboard.writeText(inviteLink); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* noop */ }
  };

  // ── Native share (web share API where available) ──
  const nativeShare = async () => {
    if (typeof navigator === 'undefined' || !navigator.share) { copyInvite(); return; }
    try {
      await navigator.share({
        title: t('shareJourney.shareInviteTitle'),
        text: t('shareJourney.shareInviteText').replace('{{name}}', invitedName).replace('{name}', invitedName),
        url: inviteLink,
      });
    } catch { /* user cancelled */ }
  };

  // ── Premium gate ──
  if (!isPremium) {
    return (
      <div className="flex flex-col h-full bg-gradient-to-b from-[#FFF9E6]/60 to-white">
        <Header onBack={() => router.back()} title={t('shareJourney.title')} />
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-5">
          <span className="text-[60px]">👨‍👩‍👧</span>
          <h2 className="text-lg font-bold text-[#4A2C2A]">{t('shareJourney.title')}</h2>
          <p className="text-sm text-[#4A2C2A]/60 text-center">{t('shareJourney.upgradeDesc')}</p>
          <button
            type="button"
            onClick={() => router.push('/premium')}
            className="px-6 py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95 transition-transform"
          >
            {t('common.upgradeToPremium')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#FFF9E6]/60 to-white">
      <Header onBack={() => router.back()} title={t('shareJourney.title')} />

      <div className="flex-1 page-scroll px-4 pb-8 space-y-4">
        {/* ── Hero ── */}
        <div className="flex flex-col items-center gap-2 pt-3">
          <span className="text-[52px] leading-none">👨‍👩‍👧</span>
          <h1 className="text-[20px] font-bold text-[#4A2C2A]">{t('shareJourney.title')}</h1>
          <p className="text-[13px] text-[#4A2C2A]/60 text-center px-4 leading-snug">
            {t('shareJourney.heroSubtitle')}
          </p>
        </div>

        {/* ── Invite Form Card ── */}
        <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-bold text-[#4A2C2A]">{t('shareJourney.inviteSomeone')}</p>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                activeGuestCount >= MAX_GUESTS
                  ? 'bg-[#F28C82]/15 text-[#F28C82]'
                  : 'bg-[#A5C9A4]/20 text-[#4CAF7D]'
              }`}
            >
              {activeGuestCount}/{MAX_GUESTS}
            </span>
          </div>

          {/* Their name */}
          <div>
            <label className="text-[11px] text-[#4A2C2A]/55 block mb-1">{t('shareJourney.theirName')}</label>
            <input
              type="text"
              value={guestName}
              onChange={e => setGuestName(e.target.value)}
              placeholder={t('shareJourney.namePlaceholder')}
              aria-label={t('shareJourney.theirName')}
              autoCapitalize="words"
              className="w-full bg-white border border-[#4A2C2A]/15 rounded-xl px-3 py-3 text-[14px] text-[#4A2C2A] outline-none placeholder:text-[#4A2C2A]/30 focus:border-[#F28C82]/50"
            />
          </div>

          {/* Relationship picker — 3 equal-width pills with colored tint when selected */}
          <div>
            <label className="text-[11px] text-[#4A2C2A]/55 block mb-1">{t('shareJourney.relationship')}</label>
            <div className="flex gap-2">
              {(Object.keys(REL_META) as Relationship[]).map(type => {
                const meta = REL_META[type];
                const isActive = relationship === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setRelationship(type)}
                    // eslint-disable-next-line react/forbid-dom-props -- dynamic relationship tint
                    style={{
                      backgroundColor: isActive ? meta.bg : '#F5E5DD66',
                      borderColor: isActive ? meta.color : 'transparent',
                      color: isActive ? meta.color : '#4A2C2A99',
                    }}
                    className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-[12px] font-semibold border-[1.5px] transition-colors"
                  >
                    <span className="text-[14px]">{meta.emoji}</span>
                    <span>{t(`shareJourney.role_${type}`)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && <p className="text-[12px] text-[#F28C82]">{errorMsg}</p>}

          {/* Send Invite button */}
          <button
            type="button"
            onClick={sendInvite}
            disabled={isSending || guestName.trim().length < 2 || activeGuestCount >= MAX_GUESTS}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F28C82] text-white text-[14px] font-bold active:scale-95 transition-transform disabled:bg-[#4A2C2A]/30"
          >
            {isSending ? (
              <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Send size={14} strokeWidth={2.5} />
                <span>{t('shareJourney.sendInvite')}</span>
              </>
            )}
          </button>
        </div>

        {/* ── Guests List Card ── */}
        {!loading && guests.length > 0 && (
          <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] p-4">
            <p className="text-[15px] font-bold text-[#4A2C2A] mb-3">
              {t('shareJourney.yourGuests').replace('{{n}}', String(guests.length)).replace('{n}', String(guests.length))}
            </p>
            <div className="divide-y divide-[#F5E5DD]">
              {guests.map(g => {
                const meta = REL_META[g.guest_relationship] || REL_META.friend;
                return (
                  <div key={g.id} className="flex items-center gap-3 py-3">
                    {/* Avatar */}
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 text-[20px]"
                      // eslint-disable-next-line react/forbid-dom-props -- dynamic tint
                      style={{ backgroundColor: meta.bg }}
                    >
                      {meta.emoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-[#4A2C2A] truncate">{g.guest_name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-[#4A2C2A]/50 capitalize">{g.guest_relationship}</span>
                        <span
                          className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold"
                          // eslint-disable-next-line react/forbid-dom-props -- dynamic status tint
                          style={{
                            backgroundColor: `${meta.color}22`,
                            color: meta.color,
                          }}
                        >
                          {g.status || 'pending'}
                        </span>
                      </div>
                    </div>
                    {/* Re-share */}
                    <button
                      type="button"
                      onClick={() => {
                        const base = typeof window !== 'undefined' ? window.location.origin : 'https://helibeba.com';
                        setInviteLink(`${base}/share-journey/accept?token=${g.token}`);
                        setInvitedName(g.guest_name);
                        setShowInviteSheet(true);
                      }}
                      aria-label={t('shareJourney.reshare')}
                      className="p-2 active:opacity-60"
                    >
                      <Share2 size={14} color="#F28C82" strokeWidth={2.2} />
                    </button>
                    {/* Delete */}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(g)}
                      aria-label={t('shareJourney.remove')}
                      className="p-2 active:opacity-60"
                    >
                      <Trash2 size={14} color="#4A2C2A" className="opacity-40" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Access Info Card ── */}
        <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.06)] p-4">
          <p className="text-[15px] font-bold text-[#4A2C2A] mb-3">{t('shareJourney.accessLevels')}</p>
          <div className="space-y-3">
            {(Object.keys(REL_META) as Relationship[]).map(type => {
              const meta = REL_META[type];
              return (
                <div key={type} className="flex items-start gap-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-[18px]"
                    // eslint-disable-next-line react/forbid-dom-props -- dynamic tint
                    style={{ backgroundColor: meta.bg }}
                  >
                    {meta.emoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-semibold text-[#4A2C2A]">{t(`shareJourney.role_${type}`)}</p>
                    <p className="text-[12px] text-[#4A2C2A]/60 leading-snug mt-0.5">
                      {t(`shareJourney.access_${type}`)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Invite Link Sheet — shown after successful send ── */}
      {showInviteSheet && (
        <div
          className="fixed inset-0 z-50 modal-overlay flex items-end sm:items-center justify-center px-4"
          onClick={() => setShowInviteSheet(false)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md p-6 space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <p className="text-[15px] font-bold text-[#4A2C2A] text-center">
              {t('shareJourney.inviteCreated').replace('{{name}}', invitedName).replace('{name}', invitedName)}
            </p>
            <p className="text-[12px] text-[#4A2C2A]/55 text-center">{t('shareJourney.inviteCreatedSub')}</p>
            <div className="bg-[#F5E5DD]/50 rounded-xl px-3 py-2 break-all text-[12px] text-[#4A2C2A]">
              {inviteLink}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={copyInvite}
                className="flex items-center justify-center gap-1.5 py-3 rounded-full bg-[#F5E5DD] text-[#4A2C2A] text-[13px] font-semibold active:scale-95"
              >
                <Copy size={14} strokeWidth={2.2} />
                <span>{copied ? t('common.copied') : t('common.copy')}</span>
              </button>
              <button
                type="button"
                onClick={nativeShare}
                className="flex items-center justify-center gap-1.5 py-3 rounded-full bg-[#F28C82] text-white text-[13px] font-semibold active:scale-95"
              >
                <Share2 size={14} strokeWidth={2.2} />
                <span>{t('shareJourney.share')}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowInviteSheet(false)}
              className="w-full py-2 text-[13px] text-[#4A2C2A]/55 active:opacity-70"
            >
              {t('common.done')}
            </button>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 modal-overlay flex items-center justify-center px-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <p className="text-[15px] font-bold text-[#4A2C2A]">
              {t('shareJourney.removeGuestTitle').replace('{{name}}', deleteTarget.guest_name).replace('{name}', deleteTarget.guest_name)}
            </p>
            <p className="text-[13px] text-[#4A2C2A]/60">
              {t('shareJourney.willLoseAccess').replace('{{name}}', deleteTarget.guest_name).replace('{name}', deleteTarget.guest_name)}
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-full bg-[#F5E5DD] text-[#4A2C2A] text-[13px] font-semibold active:scale-95"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => deleteGuest(deleteTarget)}
                className="flex-1 py-2.5 rounded-full bg-[#F28C82] text-white text-[13px] font-semibold active:scale-95"
              >
                {t('shareJourney.remove')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Header bar ──
function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2 px-3 pt-safe py-2">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="p-2 active:opacity-60"
      >
        <ArrowLeft size={20} color="#4A2C2A" strokeWidth={2.2} />
      </button>
      <h1 className="flex-1 text-[16px] font-bold text-[#4A2C2A] text-center pr-9">{title}</h1>
    </div>
  );
}
