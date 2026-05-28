'use client';

// NotificationsPage — mirrors NotificationsView.swift
// Tabs: All, Unread, Security — real data from notifications table
import { useState, useEffect, useCallback } from 'react';
import { Bell, Shield, Mail, Check, CheckCheck, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

type NotifTab = 'all' | 'unread' | 'security' | 'settings';

// Preference toggles persisted to localStorage — match iOS UserDefaults keys
// in NotificationsView.swift @AppStorage declarations (lines 95-103).
const PREF_KEYS = {
  partnerMamaList:    'notif_partner_mamaList',
  partnerDailyTasks:  'notif_partner_dailyTasks',
  partnerActivityLog: 'notif_partner_activityLog',
  familyMamaList:     'notif_family_mamaList',
  familyDailyTasks:   'notif_family_dailyTasks',
  familyActivityLog:  'notif_family_activityLog',
  todoReminders:      'notif_todo_reminders',
  milestoneNotifs:    'notif_milestone_notifs',
  taskReminders:      'notif_task_reminders',
} as const;

// Localised relative timestamp — uses notifications.* translation keys to keep
// "Just now / m ago / h ago / d ago" responsive to the selected language.
function relativeTime(iso: string, t: (k: string) => string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60)    return t('notifications.justNow');
  if (diff < 3600)  return `${Math.floor(diff / 60)}${t('notifications.minutesAgo')}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}${t('notifications.hoursAgo')}`;
  return `${Math.floor(diff / 86400)}${t('notifications.daysAgo')}`;
}

function notifIcon(type: string) {
  if (type?.includes('security') || type?.includes('password') || type?.includes('email_change')) {
    return <Shield size={18} color="#A78BFA" />;
  }
  if (type?.includes('confirmation') || type?.includes('verification')) {
    return <Mail size={18} color="#60A5FA" />;
  }
  return <Bell size={18} color="#F28C82" />;
}

function notifIconBg(type: string): string {
  if (type?.includes('security') || type?.includes('password') || type?.includes('email_change')) {
    return 'card-icon-purple';
  }
  if (type?.includes('confirmation') || type?.includes('verification')) {
    return 'card-icon-blue';
  }
  return 'card-icon-coral';
}

export default function NotificationsPage() {
  const { user } = useUser();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<NotifTab>('all');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user?.id || !user.isRegistered) { setLoading(false); return; }
    const { data } = await supabase.from('notifications')
      .select('id, title, message, type, is_read, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);
    setNotifications(data || []);
    setLoading(false);
  }, [user?.id, user?.isRegistered]);

  useEffect(() => { load(); }, [load]);

  const markRead = async (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    await supabase.from('notifications').update({ is_read: true }).eq('id', id).eq('user_id', user!.id);
  };

  const markAllRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', user!.id).eq('is_read', false);
  };

  const deleteNotif = async (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
    await supabase.from('notifications').delete().eq('id', id).eq('user_id', user!.id);
  };

  const filtered = notifications.filter(n => {
    if (activeTab === 'unread') return !n.is_read;
    if (activeTab === 'security') return n.type?.includes('security') || n.type?.includes('password') || n.type?.includes('email');
    return true;
  });

  const unreadCount = notifications.filter(n => !n.is_read).length;

  const tabs: { id: NotifTab; label: string }[] = [
    { id: 'all',      label: t('notifications.tabAll') },
    { id: 'unread',   label: `${t('notifications.tabUnread')}${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
    { id: 'security', label: t('notifications.tabSecurity') },
    { id: 'settings', label: t('notifications.tabSettings') },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <h1 className="text-base font-bold text-[#4A2C2A]">{t('notifications.title')}</h1>
        {unreadCount > 0 && (
          <button type="button" onClick={markAllRead}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#F28C82]">
            <CheckCheck size={14} />
            {t('notifications.markAllRead')}
          </button>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex gap-2 px-4 pb-3">
        {tabs.map(tab => (
          <button key={tab.id} type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 py-2 rounded-full text-xs font-semibold transition-colors ${
              activeTab === tab.id ? 'bg-[#F28C82] text-white' : 'bg-white text-[#4A2C2A]/60'
            }`}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* List / Settings */}
      <div className="flex-1 page-scroll px-4 pb-4 space-y-2">
        {activeTab === 'settings' ? (
          <NotificationSettings />
        ) : loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
          </div>
        ) : !user?.isRegistered ? (
          <div className="flex flex-col items-center py-16 gap-3">
            <Bell size={40} color="#4A2C2A" opacity={0.2} />
            <p className="text-sm text-[#4A2C2A]/40">{t('notifications.signInToSee')}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-16 gap-3">
            <Bell size={40} color="#4A2C2A" opacity={0.2} />
            <p className="text-sm text-[#4A2C2A]/40">
              {activeTab === 'unread' ? t('notifications.allCaughtUp') : t('notifications.noNotifications')}
            </p>
          </div>
        ) : (
          filtered.map(notif => (
            <div key={notif.id}
              className={`bg-white rounded-2xl p-4 shadow-sm flex items-start gap-3 ${!notif.is_read ? 'border-l-4 border-[#F28C82]' : ''}`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${notifIconBg(notif.type)}`}>
                {notifIcon(notif.type)}
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-semibold text-[#4A2C2A] ${!notif.is_read ? '' : 'opacity-70'}`}>
                  {notif.title}
                </p>
                <p className="text-xs text-[#4A2C2A]/60 mt-0.5 leading-relaxed">{notif.message}</p>
                <p className="text-xs text-[#4A2C2A]/40 mt-1">{relativeTime(notif.created_at, t)}</p>
              </div>
              <div className="flex flex-col gap-1 flex-shrink-0">
                {!notif.is_read && (
                  <button type="button" onClick={() => markRead(notif.id)}
                    aria-label={t('notifications.markAsRead')}
                    className="p-1.5 rounded-lg bg-[#F28C82]/10 active:scale-95">
                    <Check size={13} color="#F28C82" />
                  </button>
                )}
                <button type="button" onClick={() => deleteNotif(notif.id)}
                  aria-label={t('notifications.deleteNotification')}
                  className="p-1.5 rounded-lg bg-red-50 active:scale-95">
                  <Trash2 size={13} color="#EF4444" />
                </button>
              </div>
            </div>
          ))
        )}
        <div className="h-2" />
      </div>
    </div>
  );
}

// ── NotificationSettings — 4th tab content with preference toggles ──
// Mirrors iOS NotificationsView.swift Settings tab. Each toggle persists to
// localStorage so guests can adjust preferences without a backend round-trip.
function NotificationSettings() {
  const { t } = useLanguage();

  // Helper to read a boolean preference from localStorage (defaults to true)
  const readPref = (key: string): boolean => {
    if (typeof window === 'undefined') return true;
    const stored = localStorage.getItem(key);
    return stored === null ? true : stored === 'true';
  };

  // Initialise from localStorage on mount.
  // Defaults match iOS @AppStorage defaults: partner=all true, family=mamaList+dailyTasks true
  // / activityLog false, todo/milestone true, taskReminders false.
  const [prefs, setPrefs] = useState({
    partnerMamaList:    true,
    partnerDailyTasks:  true,
    partnerActivityLog: true,
    familyMamaList:     true,
    familyDailyTasks:   true,
    familyActivityLog:  false,
    todoReminders:      true,
    milestoneNotifs:    true,
    taskReminders:      false,
  });

  useEffect(() => {
    const readWithDefault = (key: string, def: boolean): boolean => {
      if (typeof window === 'undefined') return def;
      const stored = localStorage.getItem(key);
      return stored === null ? def : stored === 'true';
    };
    setPrefs({
      partnerMamaList:    readWithDefault(PREF_KEYS.partnerMamaList,    true),
      partnerDailyTasks:  readWithDefault(PREF_KEYS.partnerDailyTasks,  true),
      partnerActivityLog: readWithDefault(PREF_KEYS.partnerActivityLog, true),
      familyMamaList:     readWithDefault(PREF_KEYS.familyMamaList,     true),
      familyDailyTasks:   readWithDefault(PREF_KEYS.familyDailyTasks,   true),
      familyActivityLog:  readWithDefault(PREF_KEYS.familyActivityLog,  false),
      todoReminders:      readWithDefault(PREF_KEYS.todoReminders,      true),
      milestoneNotifs:    readWithDefault(PREF_KEYS.milestoneNotifs,    true),
      taskReminders:      readWithDefault(PREF_KEYS.taskReminders,      false),
    });
  }, []);

  // Persist + update local state
  const toggle = (key: keyof typeof prefs) => {
    setPrefs(prev => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(PREF_KEYS[key], String(next[key]));
      return next;
    });
  };

  // Three sections — matches iOS NotificationsView.swift notificationSettingsPanel:
  //   💑 Partner Activities, 👨‍👩‍👧‍👦 Family Activities, 🔔 Personal Reminders
  return (
    <div className="space-y-4 py-2">
      <SettingsSection
        title={`💑  ${t('notifications.partnerActivities')}`}
        subtitle={t('notifications.partnerSubtitle')}
      >
        <Toggle label={t('footer.mamaList')}             checked={prefs.partnerMamaList}    onChange={() => toggle('partnerMamaList')} />
        <Toggle label={t('notifications.dailyTasks')}    checked={prefs.partnerDailyTasks}  onChange={() => toggle('partnerDailyTasks')} />
        <Toggle label={t('notifications.activityLogs')}  checked={prefs.partnerActivityLog} onChange={() => toggle('partnerActivityLog')} />
      </SettingsSection>

      <SettingsSection
        title={`👨‍👩‍👧‍👦  ${t('notifications.familyActivities')}`}
        subtitle={t('notifications.familySubtitle')}
      >
        <Toggle label={t('footer.mamaList')}             checked={prefs.familyMamaList}    onChange={() => toggle('familyMamaList')} />
        <Toggle label={t('notifications.dailyTasks')}    checked={prefs.familyDailyTasks}  onChange={() => toggle('familyDailyTasks')} />
        <Toggle label={t('notifications.activityLogs')}  checked={prefs.familyActivityLog} onChange={() => toggle('familyActivityLog')} />
      </SettingsSection>

      <SettingsSection
        title={`🔔  ${t('notifications.personalReminders')}`}
        subtitle={t('notifications.personalSubtitle')}
      >
        <Toggle label={t('notifications.todoReminders')}          checked={prefs.todoReminders}   onChange={() => toggle('todoReminders')} />
        <Toggle label={t('notifications.milestoneNotifications')} checked={prefs.milestoneNotifs} onChange={() => toggle('milestoneNotifs')} />
        <Toggle label={t('notifications.taskReminders')}          checked={prefs.taskReminders}   onChange={() => toggle('taskReminders')} />
      </SettingsSection>
    </div>
  );
}

// Section wrapper used inside NotificationSettings — mirrors iOS settingsGroup:
// emoji + title header + subtitle, then card with toggle rows.
function SettingsSection({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-1 pb-2">
        <p className="text-[14px] font-semibold text-[#4A2C2A]">{title}</p>
        {subtitle && <p className="text-[11px] text-[#4A2C2A]/55 mt-0.5">{subtitle}</p>}
      </div>
      <div className="bg-white rounded-2xl shadow-[0_2px_6px_rgba(0,0,0,0.05)] overflow-hidden divide-y divide-[#F5E5DD]">
        {children}
      </div>
    </div>
  );
}

// Switch-style toggle row
interface ToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: () => void;
}
function Toggle({ label, description, checked, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      onClick={onChange}
      aria-label={label}
      // Native switch a11y via hidden checkbox inside the button
      className="w-full flex items-center justify-between gap-3 px-4 py-3 active:bg-[#F5E5DD]/30 text-left"
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm text-[#4A2C2A]">{label}</p>
        {description && <p className="text-[10px] text-[#4A2C2A]/50 mt-0.5">{description}</p>}
      </div>
      {/* iOS-style switch track */}
      <span
        className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
          checked ? 'bg-[#34D399]' : 'bg-[#4A2C2A]/15'
        }`}
      >
        <span
          className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-all ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}
