import React, { useState } from 'react';
import { ShoppingBag, Search, MapPin, Hexagon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

const CATEGORY_KEYS = [
  'catOrchids',
  'catPots',
  'catSubstrate',
  'catLighting',
  'catFertilizers',
  'catHumidity',
  'catTools',
  'catCare',
] as const;

const CATEGORY_ICONS: Record<string, string> = {
  catOrchids: '🌸',
  catPots: '🏺',
  catSubstrate: '🪵',
  catLighting: '💡',
  catFertilizers: '🧪',
  catHumidity: '💧',
  catTools: '🧰',
  catCare: '🪴',
};

const SECTION_KEYS = ['secFeatured', 'secPopular', 'secNearYou', 'secNew'] as const;

interface MarketplaceProps {
  /** Optional: navigate to AI Doctor. */
  onAskDoctor?: () => void;
}

/**
 * M17 — Premium Marketplace UX shell.
 * Search, category chips and the section headers (Featured / Popular /
 * Near You / New) are prepared for a future backend, but NO fake listings are
 * rendered. With no data the screen shows a meaningful "coming soon" empty state.
 */
export const Marketplace: React.FC<MarketplaceProps> = ({ onAskDoctor }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
            <ShoppingBag className="w-7 h-7 text-orchia-emerald" />
            {t('marketplace.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">{t('marketplace.subtitle')}</p>
        </div>
        <Badge className="bg-orchia-soft text-orchia-purple border-orchia-lilac/30 text-[10px] px-3 py-1 self-start">
          {t('common.comingSoon')}
        </Badge>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('marketplace.searchPlaceholder')}
          aria-label={t('marketplace.searchPlaceholder')}
          className="orch-input pl-10 rounded-2xl h-11 text-sm"
        />
      </div>

      {/* Categories */}
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('marketplace.categories')}>
        {CATEGORY_KEYS.map((c) => {
          const active = category === c;
          return (
            <button
              key={c}
              onClick={() => setCategory(active ? null : c)}
              aria-pressed={active}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-all ${
                active
                  ? 'orch-nav-active text-white'
                  : 'bg-white/5 text-slate-400 hover:text-slate-100 hover:bg-white/10'
              }`}
            >
              <span className="mr-1.5">{CATEGORY_ICONS[c]}</span>
              {t(`marketplace.${c}`)}
            </button>
          );
        })}
      </div>

      {/* Section headers — rendered only to show the structure (no fake items). */}
      <div className="space-y-6">
        {SECTION_KEYS.map((s) => (
          <div key={s} className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              {s === 'secNearYou' ? (
                <MapPin className="w-4 h-4 text-orchia-turquoise" />
              ) : (
                <Hexagon className="w-4 h-4 text-orchia-pink" />
              )}
              {t(`marketplace.${s}`)}
            </h3>
            <div className="orch-glass rounded-3xl p-7 text-center">
              <p className="text-xs text-slate-400">{t('marketplace.sectionEmpty')}</p>
              {onAskDoctor && (
                <button
                  onClick={onAskDoctor}
                  className="mt-3 text-xs font-bold text-orchia-turquoise hover:text-orchia-pink transition-colors"
                >
                  {t('marketplace.askDoctor')} →
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
