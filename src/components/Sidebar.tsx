import React from 'react';
import {
  Home,
  Flower2,
  Stethoscope,
  Sparkles,
  Calendar,
  BookOpen,
  User,
  Crown,
  Leaf,
} from 'lucide-react';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useTranslation } from '@/i18n';

export type OrchTabId =
  | 'home'
  | 'collection'
  | 'doctor'
  | 'chat'
  | 'care'
  | 'journal'
  | 'profile';

interface SidebarProps {
  active: OrchTabId;
  onNavigate: (tab: OrchTabId) => void;
  isFounder: boolean;
  onOpenFounder: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ active, onNavigate, isFounder, onOpenFounder }) => {
  const { t } = useTranslation();

  const main: { id: OrchTabId; label: string; icon: React.ComponentType<{ className?: string }>; primary?: boolean }[] = [
    { id: 'home', label: t('nav.home'), icon: Home },
    { id: 'collection', label: t('nav.collection'), icon: Flower2, primary: true },
    { id: 'doctor', label: t('nav.doctor'), icon: Stethoscope, primary: true },
    { id: 'chat', label: t('nav.chat'), icon: Sparkles },
    { id: 'care', label: t('nav.care'), icon: Calendar },
    { id: 'journal', label: t('nav.journal'), icon: BookOpen },
  ];

  return (
    <aside className="hidden lg:flex flex-col fixed inset-y-0 left-0 w-60 xl:w-64 orch-sidebar z-30 shrink-0">
      <div className="flex flex-col flex-1 min-h-0 p-4">
        {/* Brand */}
        <div className="flex items-center justify-between px-1.5 pt-0.5">
          <OrchiaLogo size="md" />
          <LanguageSwitcher />
        </div>

        {/* Navigation */}
        <div className="flex-1 min-h-0 overflow-y-auto orch-scroll-thin space-y-4 mt-4">
          <nav className="space-y-0.5" aria-label="Main">
            {main.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`orch-nav-item ${isActive ? 'orch-nav-item-active' : ''} ${item.primary && !isActive ? 'orch-nav-primary' : ''}`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'orch-nav-icon' : ''}`} />
                  <span className="truncate">{item.label}</span>
                  {item.primary && (
                    <span className="ml-auto orch-nav-dot" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pt-1 border-t border-white/5">
            <div className="orch-nav-group-label px-2.5 pb-1.5 pt-2">
              {t('language') === 'ru' ? 'Настройки' : 'Settings'}
            </div>
            <nav className="space-y-0.5">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className={`orch-nav-item ${active === 'profile' ? 'orch-nav-item-active' : ''}`}
              >
                <User className="w-4 h-4" />
                <span>{t('profile.title')}</span>
              </button>
            </nav>
          </div>
        </div>

        {/* Bottom footer */}
        <div className="pt-4 mt-2 space-y-3 border-t border-white/10">
          {isFounder && (
            <button
              type="button"
              onClick={onOpenFounder}
              className="orch-btn-ghost w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold"
            >
              <Crown className="w-4 h-4 text-[#d4af37]" />
              <span>Founder Console</span>
            </button>
          )}
          <div className="flex items-center gap-2 px-3 text-[11px] text-slate-500">
            <Leaf className="w-3.5 h-3.5 text-emerald-400" />
            <span className="truncate">ORCHIA AI</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
