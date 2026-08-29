import React from 'react';
import { useTranslation } from '@/i18n';
import { X, User, Globe, Bell, Palette, ShieldCheck, Info, LogOut, ChevronRight } from 'lucide-react';

interface ProfileModalProps {
  name: string;
  email: string;
  plansWidth: number;
  onLogout: () => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ name, email, plansWidth, onLogout, onClose }) => {
  const { t } = useTranslation();

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('profile.title')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="orch-glass rounded-t-3xl sm:rounded-3xl w-full max-w-md sm:max-h-[92vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2 text-white">
            <User className="w-5 h-5 text-orchia-purple" />
            <span className="font-bold">{t('nav.profile')}</span>
          </div>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 overflow-y-auto">
          {/* Account header */}
          <div className="flex items-center gap-4 pb-5 border-b border-white/10">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orchia-purple to-emerald-400 flex items-center justify-center text-white text-xl font-bold shadow-lg">
              {(name || 'O').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-white truncate">{name}</h3>
              <p className="text-xs text-slate-400 truncate">{email}</p>
            </div>
          </div>

          {/* Personal */}
          <SectionTitle>{t('profile.personalInfo')}</SectionTitle>
          <Row icon={User} label={t('profile.name')} value={name} />
          <Row icon={Globe} label={t('profile.language')} hint={t('common.continue') + ' >'} />
          <Row icon={Globe} label={t('auth.confirmPassword')} hint="EN / RU" />

          {/* Preferences */}
          <SectionTitle>{t('profile.preferences')}</SectionTitle>
          <Row icon={Bell} label={t('profile.notifications')} chevron />
          <Row icon={Palette} label={t('profile.appearance')} chevron />

          {/* Security */}
          <SectionTitle>{t('profile.security')}</SectionTitle>
          <Row icon={ShieldCheck} label={t('profile.password')} chevron />

          {/* About */}
          <SectionTitle>{t('profile.about')}</SectionTitle>
          <Row icon={Info} label={t('profile.section.about')} chevron />
          <Row icon={Info} label={t('profile.version', { version: '2.0' })} value="Premium" />
          <div className="text-[11px] text-slate-500 px-1 pt-1">{t('profile.founderInfo')} · © 2026</div>

          {/* Account */}
          <SectionTitle>{t('profile.account')}</SectionTitle>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 rounded-2xl px-3 py-3 text-sm font-semibold text-rose-300 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            {t('profile.logout')}
          </button>
        </div>
      </div>
    </div>
  );
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-5 pb-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">{children}</div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
  hint,
  chevron,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string;
  hint?: string;
  chevron?: boolean;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl px-3 py-3 text-sm text-slate-200 hover:bg-white/5 transition-colors">
      <div className="flex items-center gap-3">
        <Icon className="w-4 h-4 text-slate-400" />
        <span>{label}</span>
      </div>
      {value && <span className="text-xs text-orchia-purple font-semibold">{value}</span>}
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
      {chevron && <ChevronRight className="w-4 h-4 text-slate-500" />}
    </div>
  );
}