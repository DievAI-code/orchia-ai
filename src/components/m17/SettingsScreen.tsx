import React from 'react';
import { Settings as SettingsIcon, Bell, Globe, Palette, Shield, LifeBuoy, Info } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Button } from '@/components/ui/button';

export interface SettingsProps {
  /** User display name. */
  displayName?: string;
  /** User e-mail. */
  displayEmail?: string;
  /** Open the profile modal. */
  onOpenProfile?: () => void;
}

/**
 * M17 — SYSTEM > Settings.
 * Pure UI shell: appearance/language/local behaviour only. No destructive
 * or external-facing actions are wired (auth/DB untouched).
 */
export const SettingsScreen: React.FC<SettingsProps> = ({ displayName, displayEmail, onOpenProfile }) => {
  const { t } = useTranslation();

  const rows = [
    {
      icon: Globe,
      titleKey: 'settings.language',
      descKey: 'settings.languageDesc',
      control: <LanguageSwitcher /> as React.ReactNode,
    },
    {
      icon: Palette,
      titleKey: 'settings.appearance',
      descKey: 'settings.appearanceDesc',
      control: (
        <span className="inline-flex items-center gap-2 rounded-full bg-white/5 border border-white/10 px-3 py-1.5 text-[11px] text-slate-300">
          {t('settings.darkLabel')}
        </span>
      ) as React.ReactNode,
    },
  ];

  const infoRows = [
    { icon: Bell, titleKey: 'profile.notifications', descKey: 'settings.notificationsDesc' },
    { icon: Shield, titleKey: 'settings.security', descKey: 'settings.securityDesc' },
    { icon: LifeBuoy, titleKey: 'settings.support', descKey: 'settings.supportDesc' },
    { icon: Info, titleKey: 'profile.about', descKey: 'settings.aboutDesc' },
  ];

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
          <SettingsIcon className="w-7 h-7 text-orchia-turquoise" />
          {t('settings.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">{t('settings.subtitle')}</p>
      </div>

      {/* Account summary */}
      <button
        type="button"
        onClick={onOpenProfile}
        className="orch-glass rounded-3xl p-5 w-full flex items-center gap-4 text-left hover:bg-white/[0.06] transition-colors"
        aria-label={t('settings.accountOpen')}
      >
        <div className="w-12 h-12 rounded-full orchia-gradient-violet flex items-center justify-center text-white font-bold border border-white/20">
          {displayName?.slice(0, 2)?.toUpperCase() || 'OA'}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white truncate">{displayName || t('app.name')}</p>
          <p className="text-xs text-slate-400 truncate">{displayEmail}</p>
        </div>
        <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-300">
          {t('settings.freePlan')}
        </span>
      </button>

      {/* Primary settings */}
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('settings.preferences')}</p>
        {rows.map((r) => {
          const Icon = r.icon;
          return (
            <div key={r.titleKey} className="orch-glass rounded-3xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-2xl bg-white/5 text-orchia-turquoise">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{t(r.titleKey)}</p>
                  <p className="text-[11px] text-slate-400 truncate">{t(r.descKey)}</p>
                </div>
              </div>
              <div className="shrink-0">{r.control}</div>
            </div>
          );
        })}
      </div>

      {/* Info / placeholder sections */}
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('settings.general')}</p>
        <div className="orch-glass rounded-3xl divide-y divide-white/5">
          {infoRows.map((r) => {
            const Icon = r.icon;
            return (
              <div key={r.titleKey} className="p-4 flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-white/5 text-slate-400">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{t(r.titleKey)}</p>
                  <p className="text-[11px] text-slate-400">{t(r.descKey)}</p>
                </div>
                <span className="ml-auto text-[10px] text-slate-500">{t('common.comingSoon')}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="text-center">
        <Button variant="ghost" className="text-[11px] text-slate-500 hover:text-slate-300">
          {t('profile.version', { version: '2.0' })}
        </Button>
      </div>
    </div>
  );
};
