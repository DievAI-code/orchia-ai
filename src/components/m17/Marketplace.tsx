import React, { useState } from 'react';
import { ShoppingBag, Search, Sparkles, Store } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Input } from '@/components/ui/input';

const CATEGORY_KEYS = [
  'catOrchids',
  'catPlants',
  'catPots',
  'catSubstrate',
  'catLighting',
  'catFertilizers',
  'catHumidity',
  'catTools',
  'catAccessories',
] as const;

const CATEGORY_ICONS: Record<string, string> = {
  catOrchids: '🌸',
  catPlants: '🪴',
  catPots: '🏺',
  catSubstrate: '🪵',
  catLighting: '💡',
  catFertilizers: '🧪',
  catHumidity: '💧',
  catTools: '🧰',
  catAccessories: '📦',
};

const ACTIONS = [
  { key: 'actionBuy', sub: 'actionBuyDesc', icon: '🛒' },
  { key: 'actionSell', sub: 'actionSellDesc', icon: '✨' },
  { key: 'actionTrade', sub: 'actionTradeDesc', icon: '🤝' },
  { key: 'actionGive', sub: 'actionGiveDesc', icon: '🎁' },
] as const;

interface MarketplaceProps {
  /** Optional: navigate to AI Doctor. */
  onAskDoctor?: () => void;
}

/**
 * M19 — ORCHIA Market (premium marketplace UX shell).
 * Buy · Sell · Trade · Give. UX is prepared for a future backend, but NO fake
 * listings, sellers or products are rendered. With no data the screen shows a
 * meaningful premium "ready to open" empty state.
 */
export const Marketplace: React.FC<MarketplaceProps> = () => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-300">
      {/* HERO */}
      <div className="relative rounded-3xl overflow-hidden orch-glass border border-white/10 p-6 sm:p-10">
        <div className="pointer-events-none absolute -top-24 -right-14 w-72 h-72 bg-orchia-purple/25 rounded-full blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-14 w-72 h-72 bg-emerald-500/15 rounded-full blur-3xl" />
        <div className="relative max-w-2xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/15 text-xs font-medium text-orchia-turquoise backdrop-blur-md">
            <Store className="w-3.5 h-3.5" />
            <span>{t('marketplace.futureBadge')}</span>
          </div>
          <h1 className="orch-gradient-text text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {t('marketplace.marketTitle')}
          </h1>
          <p className="text-sm sm:text-base text-slate-300 font-light leading-relaxed max-w-xl">
            {t('marketplace.marketSubtitle')}
          </p>

          {/* Main actions — Buy / Sell / Trade / Give */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {ACTIONS.map((a) => (
              <button
                key={a.key}
                className="text-left rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20 transition-all p-4 group"
                aria-label={t(`marketplace.${a.key}`)}
              >
                <div className="text-xl mb-2">{a.icon}</div>
                <div className="text-sm font-bold text-white">{t(`marketplace.${a.key}`)}</div>
                <div className="text-[10px] text-slate-400 mt-1 leading-snug">{t(`marketplace.${a.sub}`)}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* PREMIUM SEARCH */}
      <div className="relative max-w-xl">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('marketplace.searchPlaceholder2')}
          aria-label={t('marketplace.searchPlaceholder2')}
          className="orch-input pl-11 rounded-2xl h-12 text-sm"
        />
      </div>

      {/* CATEGORIES */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-3">
          {t('marketplace.categories')}
        </h3>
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
      </div>

      {/* QUOTE */}
      <div className="orch-glass rounded-3xl px-6 py-5 text-center">
        <p className="text-sm italic text-slate-200">{t('marketplace.quoteText')}</p>
        <p className="text-[11px] text-slate-400 mt-1">{t('marketplace.quoteAuthor')}</p>
      </div>

      {/* PREMIUM EMPTY STATE */}
      <div className="relative rounded-3xl overflow-hidden orch-glass border border-white/10 p-8 sm:p-12 text-center">
        <div className="pointer-events-none absolute -top-16 left-1/3 w-64 h-64 bg-orchia-turquoise/10 rounded-full blur-3xl" />
        <div className="relative mx-auto max-w-xl space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-orchia-turquoise/15 flex items-center justify-center">
            <ShoppingBag className="w-7 h-7 text-orchia-turquoise" />
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">{t('marketplace.readyTitle')}</h2>
          <p className="text-sm text-slate-400 leading-relaxed">{t('marketplace.readyDesc')}</p>

          {/* Future "From my collection" concept */}
          <div className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/5 border border-white/10 text-xs text-slate-300">
            <Sparkles className="w-4 h-4 text-orchia-pink" />
            <div className="text-left">
              <div className="font-semibold text-white">{t('marketplace.fromCollection')}</div>
              <div className="text-slate-400">{t('marketplace.fromCollectionDesc')}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
