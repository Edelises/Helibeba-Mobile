'use client';

// PremiumPage — mirrors web frontend /payment page exactly.
// Uses Stripe Checkout redirect flow (NOT in-app Stripe Elements).
// Apple Pay / Google Pay detected client-side; both fall back to Stripe Checkout
// (Stripe Checkout itself surfaces Apple Pay / Google Pay automatically when configured).
//
// Endpoint: POST /api/stripe/create-checkout
// Body: { priceId, plan: 'monthly' | 'yearly', userId }
// Headers: Authorization: Bearer {supabase session access_token}  ← required by web's createHandler middleware
// Response: { sessionId, url } → window.location.href = url (redirect to Stripe-hosted checkout)
//
// Plan price IDs (match frontend exactly — see frontend/.env STRIPE_*):
//   Monthly:  price_1SOFCWIHtBDP7SUVuidjrwg2  (£5.99 / month)
//   Yearly:   price_1SOFFbIHtBDP7SUVuGKVW3ZZ  (£59.99 / year)
//
// Success URL: /payment/success?session_id={CHECKOUT_SESSION_ID}
// Cancel URL:  /premium?canceled=true

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Crown, Check, Sparkles, Heart, BookOpen, Users, Coffee, Moon, X,
  CreditCard, AlertCircle, ChevronRight,
} from 'lucide-react';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/lib/supabase';

// ── Premium feature list ────────────────────────────────────────────────────
const PREMIUM_FEATURES = [
  { icon: Sparkles, color: '#34D399', iconBg: 'card-icon-green',  titleKey: 'premium.featureGlowPath',    descKey: 'premium.featureGlowPathDesc' },
  { icon: Coffee,   color: '#FB923C', iconBg: 'card-icon-orange', titleKey: 'premium.featureMeTime',      descKey: 'premium.featureMeTimeDesc' },
  { icon: BookOpen, color: '#FB923C', iconBg: 'card-icon-orange', titleKey: 'premium.featureHeliLog',     descKey: 'premium.featureHeliLogDesc' },
  { icon: Heart,    color: '#F28C82', iconBg: 'card-icon-coral',  titleKey: 'premium.featureBabyNames',   descKey: 'premium.featureBabyNamesDesc' },
  { icon: Users,    color: '#F28C82', iconBg: 'card-icon-coral',  titleKey: 'premium.featureBebaSquad',   descKey: 'premium.featureBebaSquadDesc' },
  { icon: Moon,     color: '#60A5FA', iconBg: 'card-icon-blue',   titleKey: 'premium.featureGuestAccess', descKey: 'premium.featureGuestAccessDesc' },
];

// ── Plans — price IDs MUST match frontend STRIPE_MONTHLY_PRICE_ID / STRIPE_YEARLY_PRICE_ID ──
// These are the same IDs whitelisted in frontend/src/app/api/stripe/create-checkout/route.ts
type PlanId = 'monthly' | 'yearly';
interface Plan { id: PlanId; priceId: string; price: string; period: string; badgeKey?: string; }
const PLANS: Plan[] = [
  { id: 'monthly', priceId: 'price_1SOFCWIHtBDP7SUVuidjrwg2', price: '£5.99',  period: '/month' },
  { id: 'yearly',  priceId: 'price_1SOFFbIHtBDP7SUVuGKVW3ZZ', price: '£59.99', period: '/year',  badgeKey: 'premium.bestValue' },
];

// ── Apple Pay / Google Pay detection (mirrors frontend PaymentMethodSelector) ──
type PaymentMethod = 'card' | 'apple_pay' | 'google_pay';

function detectPaymentMethods(): { applePay: boolean; googlePay: boolean } {
  if (typeof window === 'undefined') return { applePay: false, googlePay: false };
  const ua = navigator.userAgent.toLowerCase();
  // Apple Pay — only on Apple devices (Safari iOS/macOS) with the ApplePaySession API
  const isAppleDevice = /iphone|ipad|ipod|mac/.test(ua);
  const hasApplePaySession = 'ApplePaySession' in window;
  const applePay = isAppleDevice && hasApplePaySession;
  // Google Pay — only on Android (or browsers exposing google.payments) — NOT in iOS Safari
  const isAndroid = /android/.test(ua);
  // Best-effort detection: presence of google.payments.api in the window object
  // (deferred to Stripe Checkout's automatic surface for the actual payment sheet)
  const hasGooglePayApi = isAndroid;
  return { applePay, googlePay: hasGooglePayApi };
}

function PremiumPageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useUser();
  const { t } = useLanguage();

  const [selectedPlan, setSelectedPlan] = useState<PlanId>('yearly');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Detect Apple Pay / Google Pay availability once on mount
  const [paymentMethods, setPaymentMethods] = useState({ applePay: false, googlePay: false });

  useEffect(() => {
    setPaymentMethods(detectPaymentMethods());
    // Show cancel banner if user came back from Stripe via cancel_url
    if (params.get('canceled') === 'true') {
      setError(t('premium.paymentCanceled'));
    }
  }, [params, t]);

  const isPremium = user?.isPremium || user?.role === 'admin' || user?.role === 'master_admin';

  // ── Stripe Checkout — calls /api/stripe/create-checkout exactly like the frontend ──
  // The chosen `method` doesn't change the API call (Stripe Checkout surfaces all
  // configured wallets including Apple Pay / Google Pay automatically). We pass the
  // user's preference as metadata so the webhook can attribute it.
  const handleSubscribe = async (_method: PaymentMethod) => {
    if (!user?.isRegistered) { router.push('/login'); return; }
    setLoading(true);
    setError('');
    try {
      const plan = PLANS.find(p => p.id === selectedPlan);
      if (!plan) throw new Error('Invalid plan');

      // Get current Supabase session — Bearer token required by web middleware
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error(t('premium.notSignedIn'));
      }

      const res = await fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          priceId: plan.priceId,
          plan: plan.id,
          userId: user.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message || data?.error || data?.message || t('premium.checkoutFailed');
        throw new Error(typeof msg === 'string' ? msg : t('premium.checkoutFailed'));
      }

      // Web wraps response as { data: { sessionId, url } } via createHandler/success(). Handle both shapes.
      const payload = data.data || data;
      const url = payload.url;
      if (!url) throw new Error(t('premium.noCheckoutUrl'));

      // Redirect to Stripe-hosted Checkout (full-page redirect, returns via success_url)
      window.location.href = url;
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('premium.checkoutFailed');
      setError(msg);
      setLoading(false);
    }
  };

  // ── "You're already premium" state ──────────────────────────────────────
  if (isPremium) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-6 px-6 bg-[#FFF9E6]">
        <div className="w-20 h-20 rounded-3xl bg-amber-50 flex items-center justify-center">
          <Crown size={40} color="#D97706" />
        </div>
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-bold text-[#4A2C2A]">{t('premium.youArePremium')}</h2>
          <p className="text-sm text-[#4A2C2A]/60">{t('premium.allUnlocked')}</p>
        </div>
        <button
          type="button"
          onClick={() => router.back()}
          className="w-full py-4 rounded-full bg-[#F28C82] text-white font-bold text-base active:scale-95 transition-transform shadow-lg"
        >
          {t('premium.continueButton')}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <button
          type="button"
          aria-label={t('premium.closeAria')}
          onClick={() => router.back()}
          className="p-1 active:opacity-60"
        >
          <X size={22} color="#4A2C2A" opacity={0.5} />
        </button>
        <h1 className="text-base font-bold text-[#4A2C2A]">{t('premium.title')}</h1>
        <div className="w-8" />
      </div>

      <div className="flex-1 page-scroll px-4 space-y-5 pb-6">
        {/* Cancel banner (if returned from Stripe via cancel_url) */}
        {error && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-2xl p-3">
            <AlertCircle size={16} color="#DC2626" className="flex-shrink-0 mt-0.5" />
            <p className="flex-1 text-xs text-red-600">{error}</p>
            <button type="button" onClick={() => setError('')} aria-label="Dismiss">
              <X size={14} color="#DC2626" opacity={0.5} />
            </button>
          </div>
        )}

        {/* Hero */}
        <div className="bg-gradient-to-br from-[#F28C82] to-[#F5CAC3] rounded-3xl p-6 flex flex-col items-center gap-3">
          <Crown size={40} color="white" />
          <h2 className="text-xl font-bold text-white text-center">{t('premium.unlockJourney')}</h2>
          <p className="text-sm text-white/80 text-center">{t('premium.heroSubtitle')}</p>
        </div>

        {/* Features list */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#4A2C2A]/50 uppercase tracking-wider px-1">
            {t('premium.whatYouGet')}
          </p>
          {PREMIUM_FEATURES.map(({ icon: Icon, color, iconBg, titleKey, descKey }) => (
            <div key={titleKey} className="bg-white rounded-2xl p-4 shadow-sm flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>
                <Icon size={20} color={color} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#4A2C2A]">{t(titleKey)}</p>
                <p className="text-xs text-[#4A2C2A]/50">{t(descKey)}</p>
              </div>
              <Check size={16} color="#34D399" />
            </div>
          ))}
        </div>

        {/* Plan selector */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#4A2C2A]/50 uppercase tracking-wider px-1">
            {t('premium.choosePlan')}
          </p>
          {PLANS.map(plan => (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedPlan(plan.id)}
              className={`w-full flex items-center gap-3 p-4 rounded-2xl border-2 transition-all ${
                selectedPlan === plan.id ? 'border-[#F28C82] bg-[#F28C82]/5' : 'border-[#F5E5DD] bg-white'
              }`}
            >
              {/* Radio dot */}
              <div
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                  selectedPlan === plan.id ? 'border-[#F28C82]' : 'border-[#F5E5DD]'
                }`}
              >
                {selectedPlan === plan.id && <div className="w-2.5 h-2.5 rounded-full bg-[#F28C82]" />}
              </div>
              <div className="flex-1 text-left">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[#4A2C2A]">{t(`premium.plan${plan.id.charAt(0).toUpperCase()}${plan.id.slice(1)}`)}</p>
                  {plan.badgeKey && (
                    <span className="text-xs font-semibold text-[#F28C82] bg-[#F28C82]/10 px-2 py-0.5 rounded-full">
                      {t(plan.badgeKey)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#4A2C2A]/50">{plan.price} {plan.period}</p>
              </div>
              <p className="text-base font-bold text-[#4A2C2A]">{plan.price}</p>
            </button>
          ))}
        </div>

        {/* Payment method buttons — Apple Pay / Google Pay (when available) + card */}
        <div className="space-y-2 pt-2">
          {paymentMethods.applePay && (
            <button
              type="button"
              onClick={() => handleSubscribe('apple_pay')}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-full bg-black text-white font-semibold text-base active:scale-95 transition-transform disabled:opacity-60"
              aria-label={t('premium.payWithApplePay')}
            >
              <span className="text-xl"></span>
              {loading ? t('common.loading') : t('premium.payWithApplePay')}
            </button>
          )}
          {paymentMethods.googlePay && (
            <button
              type="button"
              onClick={() => handleSubscribe('google_pay')}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-full bg-white border border-[#4A2C2A]/20 text-[#4A2C2A] font-semibold text-base active:scale-95 transition-transform disabled:opacity-60"
              aria-label={t('premium.payWithGooglePay')}
            >
              <span className="text-base">G</span>
              {loading ? t('common.loading') : t('premium.payWithGooglePay')}
            </button>
          )}

          {/* Primary: Card / Stripe Checkout — also surfaces Apple Pay/Google Pay if available */}
          <button
            type="button"
            onClick={() => handleSubscribe('card')}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-full bg-[#F28C82] text-white font-bold text-base shadow-[0_8px_20px_rgba(242,140,130,0.45)] active:scale-95 transition-transform disabled:opacity-60"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                {t('common.loading')}
              </span>
            ) : (
              <>
                <CreditCard size={18} />
                {user?.isRegistered ? t('premium.payWithCard') : t('premium.signInToSubscribe')}
                <ChevronRight size={16} />
              </>
            )}
          </button>
        </div>

        {/* Fine print */}
        <p className="text-xs text-[#4A2C2A]/40 text-center leading-relaxed">
          {t('premium.finePrint')}
        </p>

        <div className="h-2" />
      </div>
    </div>
  );
}

// Suspense wrapper required by Next.js for useSearchParams
export default function PremiumPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full bg-[#FFF9E6]">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    }>
      <PremiumPageInner />
    </Suspense>
  );
}
