'use client';

// PaymentSuccessPage — Stripe Checkout success redirect target.
// Mirrors frontend/src/app/payment/success/page.tsx exactly.
//
// Stripe calls this with ?session_id={CHECKOUT_SESSION_ID} after a successful payment.
// We refresh the user (so isPremium flips to true), show a green check + countdown,
// and redirect to /dashboard.
import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Crown } from 'lucide-react';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

function PaymentSuccessInner() {
  const router = useRouter();
  const params = useSearchParams();
  const sessionId = params.get('session_id') || '';
  const { refreshUser } = useUser();
  const { t } = useLanguage();

  const [secondsLeft, setSecondsLeft] = useState(5);

  // Refresh user profile so isPremium reflects the new subscription
  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // 5-second countdown → /dashboard
  useEffect(() => {
    if (secondsLeft <= 0) {
      router.replace('/dashboard');
      return;
    }
    const id = setTimeout(() => setSecondsLeft(s => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft, router]);

  return (
    <div className="flex flex-col items-center justify-center h-full px-6 gap-5 bg-[#FFF9E6]">
      {/* Animated check circle */}
      <div className="relative">
        <div className="w-24 h-24 rounded-full bg-green-100 flex items-center justify-center animate-pulse">
          <CheckCircle2 size={48} color="#16A34A" />
        </div>
        <div className="absolute -bottom-2 -right-2 w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shadow-md">
          <Crown size={20} color="#D97706" />
        </div>
      </div>

      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold text-[#4A2C2A]">
          {t('paymentSuccess.title')}
        </h1>
        <p className="text-sm text-[#4A2C2A]/60 max-w-xs">
          {t('paymentSuccess.subtitle')}
        </p>
      </div>

      {/* Continue button — manual redirect */}
      <button
        type="button"
        onClick={() => router.replace('/dashboard')}
        className="w-full max-w-xs py-4 rounded-full bg-[#F28C82] text-white font-bold text-base active:scale-95 transition-transform shadow-[0_8px_20px_rgba(242,140,130,0.45)]"
      >
        {t('paymentSuccess.continueButton')}
      </button>

      <p className="text-xs text-[#4A2C2A]/40">
        {t('paymentSuccess.autoRedirect').replace('{seconds}', String(secondsLeft))}
      </p>

      {sessionId && (
        <p className="text-[10px] text-[#4A2C2A]/30 font-mono break-all max-w-xs text-center">
          {t('paymentSuccess.sessionId')}: {sessionId.slice(0, 8)}…{sessionId.slice(-6)}
        </p>
      )}
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full bg-[#FFF9E6]">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    }>
      <PaymentSuccessInner />
    </Suspense>
  );
}
