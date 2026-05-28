'use client';

// AnalyticsPage — mirrors AnalyticsView.swift (admin only)
// 6 sub-tabs: Overview, Payments, Users, Content, Marketing, Moderation
import { useState, useEffect, useCallback } from 'react';
import { BarChart2, CreditCard, Users, FileText, Megaphone, Shield, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/contexts/LanguageContext';

type AnalyticsTab = 'overview' | 'payments' | 'users' | 'content' | 'marketing' | 'moderation';

interface OverviewStats {
  totalUsers: number;
  premiumUsers: number;
  activeToday: number;
  totalPosts: number;
  totalContractions: number;
  totalLogEntries: number;
}

export default function AnalyticsPage() {
  const { user } = useUser();
  const router = useRouter();
  const { t } = useLanguage();

  const isAdmin = user?.role === 'admin' || user?.role === 'master_admin';
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    if (!isAdmin) { setLoading(false); return; }
    const [usersRes, premiumRes, postsRes, contrRes, logRes] = await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase.from('users').select('id', { count: 'exact', head: true }).in('user_type', ['premium']),
      supabase.from('beba_squad_posts').select('id', { count: 'exact', head: true }),
      supabase.from('contractions').select('id', { count: 'exact', head: true }),
      supabase.from('helibeba_log').select('id', { count: 'exact', head: true }),
    ]);
    setStats({
      totalUsers: usersRes.count || 0,
      premiumUsers: premiumRes.count || 0,
      activeToday: 0,
      totalPosts: postsRes.count || 0,
      totalContractions: contrRes.count || 0,
      totalLogEntries: logRes.count || 0,
    });
    setLoading(false);
  }, [isAdmin]);

  useEffect(() => { loadOverview(); }, [loadOverview]);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-5 px-6">
        <div className="w-16 h-16 rounded-2xl bg-[#A78BFA]/10 flex items-center justify-center">
          <Lock size={32} color="#A78BFA" />
        </div>
        <h2 className="text-lg font-bold text-[#4A2C2A]">{t('analytics.adminOnly')}</h2>
        <p className="text-sm text-[#4A2C2A]/60 text-center">{t('analytics.adminOnlyDesc')}</p>
        <button type="button" onClick={() => router.push('/dashboard')}
          className="px-6 py-3 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95">
          {t('accessGuard.backToDashboard')}
        </button>
      </div>
    );
  }

  const TABS: { id: AnalyticsTab; icon: React.ElementType; label: string; color: string; activeClass: string }[] = [
    { id: 'overview',    icon: BarChart2,  label: 'Overview',    color: '#F28C82', activeClass: 'tab-active-coral'  },
    { id: 'payments',    icon: CreditCard, label: 'Payments',    color: '#34D399', activeClass: 'tab-active-green'  },
    { id: 'users',       icon: Users,      label: 'Users',       color: '#60A5FA', activeClass: 'tab-active-blue'   },
    { id: 'content',     icon: FileText,   label: 'Content',     color: '#A78BFA', activeClass: 'tab-active-purple' },
    { id: 'marketing',   icon: Megaphone,  label: 'Marketing',   color: '#FB923C', activeClass: 'tab-active-orange' },
    { id: 'moderation',  icon: Shield,     label: 'Moderation',  color: '#9CA3AF', activeClass: 'tab-active-gray'   },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      <div className="px-4 py-3">
        <h1 className="text-base font-bold text-[#4A2C2A]">{t('analytics.title')}</h1>
        <p className="text-xs text-[#4A2C2A]/50">{t('analytics.adminDashboard')}</p>
      </div>

      {/* Scrollable tab bar */}
      <div className="flex gap-2 px-4 pb-3 overflow-x-auto flex-shrink-0">
        {TABS.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id} type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-label={tab.label}
              className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all active:scale-95 ${
                isActive ? `text-white shadow-sm ${tab.activeClass}` : 'bg-white text-[#4A2C2A]/60 shadow-sm'
              }`}>
              <Icon size={14} color={isActive ? 'white' : tab.color} />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 page-scroll px-4 space-y-3 pb-4">
        {/* Overview tab */}
        {activeTab === 'overview' && (
          loading ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
            </div>
          ) : stats && (
            <>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Total Users',        value: stats.totalUsers,       cls: 'text-[#F28C82]' },
                  { label: 'Premium Users',       value: stats.premiumUsers,     cls: 'text-[#34D399]' },
                  { label: 'Total Posts',         value: stats.totalPosts,       cls: 'text-[#A78BFA]' },
                  { label: 'Contractions Logged', value: stats.totalContractions,cls: 'text-[#A78BFA]' },
                  { label: 'Log Entries',         value: stats.totalLogEntries,  cls: 'text-[#FB923C]' },
                  { label: 'Conversion Rate',     value: stats.totalUsers > 0 ? `${Math.round((stats.premiumUsers / stats.totalUsers) * 100)}%` : '0%', cls: 'text-[#34D399]' },
                ].map(({ label, value, cls }) => (
                  <div key={label} className="bg-white rounded-2xl p-4 shadow-sm">
                    <p className="text-xs text-[#4A2C2A]/50">{label}</p>
                    <p className={`text-2xl font-bold mt-1 ${cls}`}>{value}</p>
                  </div>
                ))}
              </div>

              {/* Premium ratio bar */}
              <div className="bg-white rounded-2xl p-4 shadow-sm">
                <div className="flex justify-between text-xs text-[#4A2C2A]/50 mb-2">
                  <span>{t('analytics.freeVsPremium')}</span>
                  <span>{stats.premiumUsers} / {stats.totalUsers}</span>
                </div>
                <div className="w-full h-3 bg-[#F5E5DD] rounded-full overflow-hidden">
                  {/* eslint-disable-next-line react/forbid-dom-props -- dynamic percentage cannot be a static class */}
                  <div className="h-full bg-[#34D399] rounded-full transition-all duration-700"
                    style={{ width: stats.totalUsers ? `${(stats.premiumUsers / stats.totalUsers) * 100}%` : '0%' }} />
                </div>
              </div>
            </>
          )
        )}

        {/* Payments tab */}
        {activeTab === 'payments' && <PaymentsTab />}

        {/* Users tab */}
        {activeTab === 'users' && <UsersTab />}

        {/* Content tab */}
        {activeTab === 'content' && (
          <div className="space-y-3">
            <StatCard label="Total Squad Posts" query="beba_squad_posts" colorCls="text-[#A78BFA]" />
            <StatCard label="Total Comments" query="beba_squad_comments" colorCls="text-[#A78BFA]" />
            <StatCard label="Baby Names Saved" query="user_favorite_baby_names" colorCls="text-[#F28C82]" />
            <StatCard label="Log Entries" query="helibeba_log" colorCls="text-[#FB923C]" />
          </div>
        )}

        {/* Marketing tab */}
        {activeTab === 'marketing' && (
          <div className="bg-white rounded-2xl p-6 shadow-sm flex flex-col items-center gap-3">
            <Megaphone size={40} color="#FB923C" opacity={0.5} />
            <p className="text-sm font-semibold text-[#4A2C2A]">{t('analytics.marketingAnalytics')}</p>
            <p className="text-xs text-[#4A2C2A]/40 text-center">{t('analytics.marketingDesc')}</p>
          </div>
        )}

        {/* Moderation tab */}
        {activeTab === 'moderation' && <ModerationTab />}

        <div className="h-2" />
      </div>
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function StatCard({ label, query, colorCls }: { label: string; query: string; colorCls: string }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    supabase.from(query).select('id', { count: 'exact', head: true }).then(({ count: c }) => setCount(c || 0));
  }, [query]);
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm flex items-center justify-between">
      <p className="text-sm font-semibold text-[#4A2C2A]">{label}</p>
      {count === null
        ? <div className="w-5 h-5 border-2 border-[#F5E5DD] border-t-[#F28C82] rounded-full animate-spin" />
        : <p className={`text-xl font-bold ${colorCls}`}>{count.toLocaleString()}</p>
      }
    </div>
  );
}

function PaymentsTab() {
  const { t } = useLanguage();
  const [subs, setSubs] = useState<{ id: string; user_id: string; status: string; created_at: string }[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase.from('subscriptions').select('id, user_id, status, created_at')
      .order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => { setSubs(data || []); setLoading(false); });
  }, []);
  if (loading) return <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-[#34D399]/30 border-t-[#34D399] rounded-full animate-spin" /></div>;
  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <p className="px-4 pt-3 pb-2 text-xs font-semibold text-[#4A2C2A]/50 uppercase tracking-wider">{t('analytics.recentSubs')} ({subs.length})</p>
      {subs.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-[#4A2C2A]/40">{t('analytics.noSubscriptions')}</p>
      ) : subs.map((s, i) => (
        <div key={s.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5E5DD]' : ''}`}>
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${s.status === 'active' ? 'bg-[#34D399]' : 'bg-[#9CA3AF]'}`} />
          <p className="flex-1 text-xs text-[#4A2C2A]/70 truncate">{s.user_id}</p>
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${s.status === 'active' ? 'bg-[#34D399]/10 text-[#34D399]' : 'bg-[#9CA3AF]/10 text-[#9CA3AF]'}`}>{s.status}</span>
        </div>
      ))}
    </div>
  );
}

function UsersTab() {
  const { t } = useLanguage();
  const [users, setUsers] = useState<{ id: string; email: string; user_type: string; created_at: string }[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase.from('users').select('id, email, user_type, created_at')
      .order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => { setUsers(data || []); setLoading(false); });
  }, []);
  if (loading) return <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-[#60A5FA]/30 border-t-[#60A5FA] rounded-full animate-spin" /></div>;
  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <p className="px-4 pt-3 pb-2 text-xs font-semibold text-[#4A2C2A]/50 uppercase tracking-wider">{t('analytics.recentUsers')} ({users.length})</p>
      {users.map((u, i) => (
        <div key={u.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5E5DD]' : ''}`}>
          <div className="w-8 h-8 rounded-full bg-[#F28C82]/10 flex items-center justify-center flex-shrink-0">
            <span className="text-xs font-bold text-[#F28C82]">{(u.email || 'U')[0].toUpperCase()}</span>
          </div>
          <p className="flex-1 text-xs text-[#4A2C2A]/70 truncate">{u.email}</p>
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
            u.user_type === 'premium' ? 'bg-[#34D399]/10 text-[#34D399]' : 'bg-[#F5E5DD] text-[#4A2C2A]/50'
          }`}>{u.user_type || 'free'}</span>
        </div>
      ))}
    </div>
  );
}

function ModerationTab() {
  const { t } = useLanguage();
  const [reports, setReports] = useState<{ id: string; reporter_id: string; description: string; status: string; created_at: string }[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase.from('abuse_reports').select('id, reporter_id, description, status, created_at')
      .order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => { setReports(data || []); setLoading(false); });
  }, []);
  if (loading) return <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-[#9CA3AF]/30 border-t-[#9CA3AF] rounded-full animate-spin" /></div>;
  return (
    <div className="space-y-3">
      <div className="bg-white rounded-2xl p-4 shadow-sm flex items-center justify-between">
        <p className="text-sm font-semibold text-[#4A2C2A]">{t('analytics.openReports')}</p>
        <p className="text-xl font-bold text-red-500">{reports.filter(r => r.status === 'pending').length}</p>
      </div>
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        {reports.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#4A2C2A]/40 text-center">{t('analytics.noReports')}</p>
        ) : reports.map((r, i) => (
          <div key={r.id} className={`px-4 py-3 ${i > 0 ? 'border-t border-[#F5E5DD]' : ''}`}>
            <div className="flex items-center justify-between mb-1">
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                r.status === 'pending' ? 'bg-red-50 text-red-500' : 'bg-[#34D399]/10 text-[#34D399]'
              }`}>{r.status}</span>
              <span className="text-xs text-[#4A2C2A]/40">{new Date(r.created_at).toLocaleDateString()}</span>
            </div>
            <p className="text-xs text-[#4A2C2A]/60 line-clamp-2">{r.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
