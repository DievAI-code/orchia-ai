import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellOff, BellRing, Check } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { socialService, SocialNotification } from '@/services/socialService';
import { supabase } from '@/integrations/supabase/client';

/**
 * M17 — Notifications UX shell.
 * No fake notifications are shown. A meaningful empty state explains that
 * notifications will appear as soon as real events (care reminders, scan
 * results, community replies) are produced by the backend.
 */
export const NotificationsScreen: React.FC = () => {
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const [items, setItems] = useState<SocialNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const load = async () => { try { setItems(await socialService.listNotifications()); } catch { setError(true); } finally { setLoading(false); } };
  useEffect(() => {
    void load();
    const channel = supabase.channel('user-notifications-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => { void load(); })
      .subscribe();
    window.addEventListener('focus', load);
    return () => { window.removeEventListener('focus', load); void supabase.removeChannel(channel); };
  }, []);
  const unread = items.filter((n) => !n.read_at).length;
  const mark = async (id: string) => { await socialService.markNotificationRead(id); setItems((xs) => xs.map((n) => n.id === id ? { ...n, read_at: new Date().toISOString() } : n)); };
  const label = (n: SocialNotification) => n.type === 'friend_request' ? (language === 'ru' ? 'Новый запрос на добавление в друзья' : 'New friend request') : t(`notif.type.${n.type}`);

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300 max-w-2xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
          <BellRing className="w-7 h-7 text-orchia-turquoise" />
          {t('notif.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">{t('notif.subtitle')}</p>
      </div>

      <div className="flex items-center justify-between"><span className="text-xs text-slate-400">{t('notif.unread', { count: unread })}</span>{unread > 0 && <Button variant="outline" onClick={async () => { await socialService.markAllNotificationsRead(); await load(); }} className="rounded-2xl text-xs"><Check className="w-3 h-3 mr-1" />{t('notif.markAll')}</Button>}</div>
      {error || loading || items.length === 0 ? <div className="orch-glass rounded-3xl p-10 text-center space-y-4">
        <div className="p-5 bg-white/5 text-orchia-turquoise rounded-3xl w-20 h-20 mx-auto flex items-center justify-center">
          {loading ? <BellRing className="w-9 h-9 animate-pulse" /> : <BellOff className="w-9 h-9" />}
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-lg font-bold text-white">{error ? t('notif.error') : t('notif.emptyTitle')}</h3>
          <p className="text-xs text-slate-400 leading-relaxed">{error ? t('error.generic') : t('notif.emptyDesc')}</p>
        </div>
        <Badge className="bg-orchia-soft text-orchia-purple border-orchia-lilac/30 text-[10px] px-3 py-1">
          {t('notif.emptyTitle')}
        </Badge>
      </div> : <div className="space-y-2">{items.map((n) => <button key={n.id} onClick={async () => { if (!n.read_at) await mark(n.id); if (n.type === 'friend_request') navigate('/people'); }} className={`w-full text-left orch-glass rounded-2xl p-4 text-sm ${n.read_at ? 'opacity-60' : ''}`}><span className="flex items-start justify-between gap-3"><span>{label(n)}</span>{!n.read_at && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-orchia-turquoise" />}</span><span className="block text-[11px] text-slate-500 mt-1">{new Date(n.created_at).toLocaleString()}</span></button>)}</div>}
    </div>
  );
};