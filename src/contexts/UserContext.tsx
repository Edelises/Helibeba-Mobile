'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

export type UserType = 'non_registered' | 'free' | 'premium';

export interface MobileUser {
  id?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  babyName?: string;
  babyGender?: 'boy' | 'girl' | 'surprise' | string;
  dueDate?: string;
  languageCode?: string;
  phoneNumber?: string;
  country?: string;
  userType: UserType;
  role?: string;
  isRegistered: boolean;
  isPremium: boolean;
  avatarUrl?: string;
  subscriptionStartDate?: string;
  subscriptionEndDate?: string;
  autoRenewal?: boolean;
}

export interface GuestSession {
  token: string;
  ownerId: string;
  ownerData: Partial<MobileUser>;
  relationshipType: 'partner' | 'family' | 'friend';
  canWrite: boolean;
  name: string;
}

// Saved (parked) guest profile shown on Login → Guest tab.
// Mirrors iOS NonRegProfile: minimal info needed to resume a guest session.
export interface SavedGuestProfile {
  id: string;                 // unique local id
  token: string;              // sessionToken
  name: string;               // guest's chosen name
  ownerName: string;          // owner's first name
  ownerBabyName?: string;     // owner's baby name (optional)
  relationshipType: GuestSession['relationshipType'];
  canWrite: boolean;
  ownerData: Partial<MobileUser>;
  savedAt: number;            // epoch ms — for sorting
}

interface UserContextType {
  user: MobileUser | null;
  supabaseUser: SupabaseUser | null;
  guest: GuestSession | null;
  isLoading: boolean;
  setUser: (u: MobileUser | null) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  // Guest session management — mirrors iOS GuestSessionManager
  startGuestSession: (s: GuestSession) => void;
  endGuestSession: () => void;
  // Saved (parked) guest profiles for Login → Guest tab
  savedGuestProfiles: SavedGuestProfile[];
  refreshSavedProfiles: () => void;
  removeSavedProfile: (id: string) => void;
  resumeGuestProfile: (profile: SavedGuestProfile) => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

function buildUserFromProfile(profile: any): MobileUser {
  return {
    id: profile.id,
    email: profile.email,
    firstName: profile.first_name,
    lastName: profile.last_name,
    babyName: profile.baby_name,
    babyGender: profile.baby_gender,
    dueDate: profile.due_date,
    languageCode: profile.language_code || 'en',
    phoneNumber: profile.phone_number,
    country: profile.country,
    userType: profile.user_type,
    role: profile.role,
    isRegistered: true,
    isPremium: profile.user_type === 'premium',
    avatarUrl: profile.avatar_url,
    subscriptionStartDate: profile.subscription_start_date,
    subscriptionEndDate: profile.subscription_end_date,
    autoRenewal: profile.auto_renewal,
  };
}

function loadGuestFromStorage(): GuestSession | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('guestSessionToken');
  const ownerStr = localStorage.getItem('guestOwnerData');
  const relationship = localStorage.getItem('guestRelationshipType') as GuestSession['relationshipType'];
  const canWrite = localStorage.getItem('guestCanWrite') === 'true';
  const name = localStorage.getItem('guestName') || 'Guest';
  if (!token || !ownerStr) return null;
  try {
    const ownerData = JSON.parse(ownerStr);
    return { token, ownerId: ownerData.id, ownerData, relationshipType: relationship || 'friend', canWrite, name };
  } catch {
    return null;
  }
}

function clearGuestStorage() {
  if (typeof window === 'undefined') return;
  ['guestSessionToken','guestOwnerData','guestRelationshipType','guestCanWrite','guestName'].forEach(k =>
    localStorage.removeItem(k)
  );
}

// Saved guest profiles persist locally across guest sessions so users can
// hop between multiple invite links from the Login → Guest tab (matches iOS).
const SAVED_PROFILES_KEY = 'helibeba_saved_guest_profiles';

function loadSavedProfiles(): SavedGuestProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_PROFILES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function persistSavedProfiles(list: SavedGuestProfile[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(list));
}

// Save / upsert a profile by its token (token is the natural key)
function saveProfile(profile: SavedGuestProfile) {
  const list = loadSavedProfiles().filter(p => p.token !== profile.token);
  list.unshift(profile);
  persistSavedProfiles(list);
}

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null);
  const [guest, setGuest] = useState<GuestSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savedGuestProfiles, setSavedGuestProfiles] = useState<SavedGuestProfile[]>([]);
  const router = useRouter();

  const refreshSavedProfiles = () => setSavedGuestProfiles(loadSavedProfiles());

  // Persist the new session to localStorage AND park a SavedGuestProfile so the
  // user can switch back to it later from the Login → Guest tab.
  const startGuestSession = (s: GuestSession) => {
    localStorage.setItem('guestSessionToken', s.token);
    localStorage.setItem('guestOwnerData', JSON.stringify(s.ownerData));
    localStorage.setItem('guestRelationshipType', s.relationshipType);
    localStorage.setItem('guestCanWrite', String(s.canWrite));
    localStorage.setItem('guestName', s.name);

    setGuest(s);
    // Populate user state from owner data so dashboard/UI render correctly
    setUser({
      ...(s.ownerData as MobileUser),
      isRegistered: true,
      isPremium: (s.ownerData as any)?.userType === 'premium',
      userType: (s.ownerData as any)?.userType || 'free',
    });

    // Save profile for later resume
    const profile: SavedGuestProfile = {
      id: `${s.ownerId}-${s.token.slice(0, 8)}`,
      token: s.token,
      name: s.name,
      ownerName: [(s.ownerData as any)?.firstName, (s.ownerData as any)?.lastName].filter(Boolean).join(' ') || 'Someone',
      ownerBabyName: (s.ownerData as any)?.babyName,
      relationshipType: s.relationshipType,
      canWrite: s.canWrite,
      ownerData: s.ownerData,
      savedAt: Date.now(),
    };
    saveProfile(profile);
    refreshSavedProfiles();
  };

  const endGuestSession = () => {
    clearGuestStorage();
    setGuest(null);
    setUser({ userType: 'non_registered', isRegistered: false, isPremium: false });
  };

  const removeSavedProfile = (id: string) => {
    const list = loadSavedProfiles().filter(p => p.id !== id);
    persistSavedProfiles(list);
    refreshSavedProfiles();
  };

  const resumeGuestProfile = (profile: SavedGuestProfile) => {
    const session: GuestSession = {
      token: profile.token,
      ownerId: (profile.ownerData as any)?.id || '',
      ownerData: profile.ownerData,
      relationshipType: profile.relationshipType,
      canWrite: profile.canWrite,
      name: profile.name,
    };
    startGuestSession(session);
  };

  const loadProfile = async (userId: string) => {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();
    if (!error && data) {
      setUser(buildUserFromProfile(data));
      clearGuestStorage(); // clear stale guest tokens when real session is active
    }
  };

  const refreshUser = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id) await loadProfile(session.user.id);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSupabaseUser(null);
    setGuest(null);
    clearGuestStorage();
    router.replace('/');
  };

  useEffect(() => {
    let mounted = true;
    // Failsafe: never stay loading forever
    const failsafe = setTimeout(() => { if (mounted) setIsLoading(false); }, 4000);

    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!mounted) return;

      if (session?.user) {
        setSupabaseUser(session.user);
        await loadProfile(session.user.id);
      } else {
        // No Supabase session — check for guest session
        const guestSession = loadGuestFromStorage();
        if (guestSession) {
          setGuest(guestSession);
          // Populate user state from owner data so UI renders correctly
          setUser({
            ...guestSession.ownerData as MobileUser,
            isRegistered: true,
            isPremium: (guestSession.ownerData as any)?.userType === 'premium',
            userType: (guestSession.ownerData as any)?.userType || 'free',
          });
        } else {
          setUser({ userType: 'non_registered', isRegistered: false, isPremium: false });
        }
      }

      if (mounted) {
        setIsLoading(false);
        clearTimeout(failsafe);
      }
    };

    init();
    // Initial load of saved guest profiles
    refreshSavedProfiles();

    // Listen for auth state changes (login / logout)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_IN' && session?.user) {
        setSupabaseUser(session.user);
        await loadProfile(session.user.id);
      } else if (event === 'SIGNED_OUT') {
        setUser({ userType: 'non_registered', isRegistered: false, isPremium: false });
        setSupabaseUser(null);
        setGuest(null);
      }
    });

    return () => {
      mounted = false;
      clearTimeout(failsafe);
      subscription.unsubscribe();
    };
  }, []);

  return (
    <UserContext.Provider value={{
      user, supabaseUser, guest, isLoading,
      setUser, refreshUser, logout,
      startGuestSession, endGuestSession,
      savedGuestProfiles, refreshSavedProfiles, removeSavedProfile, resumeGuestProfile,
    }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error('useUser must be used within UserProvider');
  return ctx;
}
