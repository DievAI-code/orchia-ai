import React from 'react';
import { Check, Sparkles, Coins, Store, GraduationCap, Zap } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export type TierId = 'free' | 'pro' | 'credits' | 'seller';

interface MonetizationProps {
  onSeePlans?: () => void;
  current?: TierId;
  compact?: boolean;
}

/**
 * M17 — Soft monetization UI.
 * Only prepares the architecture. No real payments, no aggressive paywalls.
 */
export const Monetization: React.FC<MonetizationProps> = ({ onSeePlans, current = 'free', compact }) => {
  const { t } = useTranslation();

  const tiers: {
    id: TierId;
    name: string;
    icon: React.ComponentType<{ className?: string }>;
    description: string;
    featured?: boolean;
    features: string[];
    btn: string;
  }[] = [
    {
      id: 'free',
      name: t('tier.free'),
      icon: GraduationCap,
      description: t('tier.freeDesc'),
      features: [t('tier.freeFeature1'), t('tier.freeFeature2'), t('tier.freeFeature3')],
      btn: t('tier.learnMore'),
    },
    {
      id: 'pro',
      name: t('tier.pro'),
      icon: Sparkles,
      description: t('tier.proDesc'),
      featured: true,
      features: [
        t('tier.proFeature1'),
        t('tier.proFeature2'),
        t('tier.proFeature3'),
        t('tier.proFeature4'),
        t('tier.proFeature5'),
      ],
      btn: t('monetize.continuePro'),
    },
    {
      id: 'credits',
      name: t('tier.credits'),
      icon: Coins,
      description: t('tier.creditsDesc'),
      features: [t('tier.creditsFeature1'), t('tier.creditsFeature2'), t('tier.creditsFeature3')],
      btn: t('tier.coming'),
    },
    {
      id: 'seller',
      name: t('tier.seller'),
      icon: Store,
      description: t('tier.sellerDesc'),
      features: [t('tier.sellerFeature1'), t('tier.sellerFeature2'), t('tier.sellerFeature3')],
      btn: t('tier.coming'),
    },
  ];

  return (
    <div className={`space-y-6 ${compact ? '' : 'animate-in fade-in-50 duration-300'}`}>
      {!compact && (
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-300" /> {t('settings.membership')}
            </h2>
            <p className="text-xs text-slate-400">{t('settings.riskNote')}</p>
          </div>
          {onSeePlans && (
            <Button variant="outline" onClick={onSeePlans} className="border-white/15 text-slate-200 hover:bg-white/10 text-xs h-9">
              {t('monetize.seePlans')}
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {tiers.map((tier) => {
          const Icon = tier.icon;
          const isCurrent = current === tier.id;
          return (
            <div
              key={tier.id}
              className={`relative orch-glass rounded-3xl p-5 flex flex-col gap-4 transition-transform hover:-translate-y-0.5 ${
                tier.featured ? 'border-2 border-orchia-purple/40 shadow-[0_0_28px_rgba(139,92,246,0.2)]' : ''
              }`}
            >
              {tier.featured && (
                <Badge className="absolute -top-2.5 right-3 bg-orchia-gradient text-white border-0 text-[10px] px-2.5 py-0.5">
                  {t('common.new')}
                </Badge>
              )}
              {isCurrent && (
                <Badge className="absolute -top-2.5 left-3 bg-emerald-500/90 text-white border-0 text-[10px] px-2.5 py-0.5">
                  {t('premium.currentPlan')}
                </Badge>
              )}

              <div>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                  tier.featured ? 'bg-orchia-gradient text-white' : 'bg-white/5 text-orchia-purple'
                }`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className={`mt-3 text-sm font-extrabold tracking-wide ${tier.featured ? 'text-white' : 'text-slate-200'}`}>
                  {tier.name}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">{tier.description}</p>
              </div>

              <ul className="space-y-2 text-xs text-slate-300 flex-1">
                {tier.features.map((f, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-orchia-turquoise mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Button
                variant={tier.featured ? 'default' : 'outline'}
                onClick={onSeePlans}
                disabled={tier.id === 'credits' || tier.id === 'seller' || tier.id === 'free'}
                className={
                  tier.featured
                    ? 'orchia-gradient-btn rounded-2xl h-9 text-xs font-bold w-full'
                    : 'border-white/15 text-slate-200 hover:bg-white/10 rounded-2xl h-9 text-xs w-full'
                }
              >
                {tier.btn}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
