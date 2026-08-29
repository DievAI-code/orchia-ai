import React from 'react';
import {
  Settings as SettingsIcon,
  Globe,
  Bell,
  Shield,
  Palette,
  Database,
  ChevronRight,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

/**
 * M17 — Settings (SYSTEM). Premium settings shell.
 * Language, appearance, notifications, privacy and subscription placement.
 * Pure UI: language switching is live; everything else is staged (no side effects).
 */
export const Settings: React.FC = () => {
  const { t } = useTranslation();

  const rows = [
    { icon: Globe, label: t('settings.language'), desc: t('settings.languageDesc'), control: <LanguageSwitcher /> },
    { icon: Palette, label: t('settings.appearance'), desc: t('settings.appearanceDesc'), control: null },
    { icon: Bell, label: t('settings.notifications'), desc: t('settings.notificationsDesc'), control: null },
    { icon: Shield, label: t('settings.privacy'), desc: t('settings.privacyDesc'), control: null },
    { icon: Database, label: t('settings.data'), desc: t('settings.dataDesc'), control: null },
  ];

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300 max-w-2xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
          <SettingsIcon className="w-7 h-7 text-orchia-turquoise" />
          {t('settings.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">{t('settings.subtitle')}</p>
      </div>

      <div className="orch-glass rounded-3xl divide-y divide-white/10 overflow-hidden">
        {rows.map((r) => {
          const Icon = r.icon;
          return (
            <div
              key={r.label}
              className="flex items-center justify-between gap-4 p-4 hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="p-2.5 rounded-2xl bg-white/5 text-orchia-turquoise shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{r.label}</p>
                  <p className="text-xs text-slate-400">{r.desc}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {r.control}
                {!r.control && <ChevronRight className="w-4 h-4 text-slate-500" />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
