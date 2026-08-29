import React from 'react';
import { BellOff, BellRing } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Badge } from '@/components/ui/badge';

/**
 * M17 — Notifications UX shell.
 * No fake notifications are shown. A meaningful empty state explains that
 * notifications will appear as soon as real events (care reminders, scan
 * results, community replies) are produced by the backend.
 */
export const NotificationsScreen: React.FC = () => {
  const { t } = useTranslation();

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

      {/* Empty state — no fake notifications */}
      <div className="orch-glass rounded-3xl p-10 text-center space-y-4">
        <div className="p-5 bg-white/5 text-orchia-turquoise rounded-3xl w-20 h-20 mx-auto flex items-center justify-center">
          <BellOff className="w-9 h-9" />
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-lg font-bold text-white">{t('notif.emptyTitle')}</h3>
          <p className="text-xs text-slate-400 leading-relaxed">{t('notif.emptyDesc')}</p>
        </div>
        <Badge className="bg-orchia-soft text-orchia-purple border-orchia-lilac/30 text-[10px] px-3 py-1">
          {t('common.comingSoon')}
        </Badge>
      </div>
    </div>
  );
};