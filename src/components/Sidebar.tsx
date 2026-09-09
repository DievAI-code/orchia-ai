import React from 'react';
import {
  Home,
  Flower2,
  Stethoscope,
  Sparkles,
  Calendar,
  BookOpen,
  Users,
  Store,
  MessageSquare,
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
    { id: 'chat', label: t('nav.community'), icon: Users },
    { id: 'care', label: t('nav.marketplace'), icon: Store },
    { id: 'journal', label: t('nav.messages'), icon: MessageSquare },
  ];

  return (
    <aside className="hidden lg:flex flex-col fixed inset-y-0 left-0 w-60 xl:w-64 orch-sidebar herb-archive-sidebar z-30 shrink-0">
      <div className="flex flex-col flex-1 min-h-0 p-4">
        {/* Brand */}
        <div className="flex items-center justify-between px-1.5 pt-0.5">
          <OrchiaLogo size="md" animate="rest" />
          <LanguageSwitcher />
        </div>

        {/* Navigation — Living Herbarium specimen nav */}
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
                  className={`herb-nav-item ${isActive ? 'herb-nav-item-active' : ''}`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[var(--orchia-orchid)]' : ''}`} />
                  <span className="truncate">{item.label}</span>
                  {item.primary && isActive && <span className="orch-nav-dot" />}
                </button>
              );
            })}
          </nav>

          <div className="pt-1 border-t border-white/5">
            <div className="herb-specimen-meta px-2.5 pb-1.5 pt-2">
              {t('language') === 'ru' ? 'Настройки' : 'Settings'}
            </div>
            <nav className="space-y-0.5">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className={`herb-nav-item ${active === 'profile' ? 'herb-nav-item-active' : ''}`}
              >
                <User className={`w-4 h-4 ${active === 'profile' ? 'text-[var(--orchia-orchid)]' : ''}`} />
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
            <Leaf className="w-3.5 h-3.5 text-[var(--orchia-moss)]" />
            <span className="truncate">ОРХИДЕЙКА · Living Herbarium</span>
          </div>
        </div>
      </div>
    </aside>
  );
};