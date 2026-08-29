import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, ArrowLeft, Check, Droplet, MessageSquare, Sparkles } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { supabaseService } from '@/services/supabaseService';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type PlanId = 'free' | 'pro' | 'master_pro';

export default function Premium() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const [plan, setPlan] = useState<string>('free');
  const [scanCount, setScanCount] = useState(0);
  const [chatCount, setChatCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    supabaseService
      .getAIUsage()
      .then((u) => {
        if (!active) return;
        setPlan(u.plan || 'free');
        setScanCount(u.scan_count || 0);
        setChatCount(u.chat_count || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const plans: { id: PlanId; title: string; price: string; features: string[]; accent: string }[] = [
    {
      id: 'free',
      title: t('premium.freeTitle'),
      price: t('premium.priceFree'),
      features: [t('premium.freeFeat1'), t('premium.freeFeat2'), t('premium.freeFeat3')],
      accent: 'from-slate-400/15 to-slate-500/5',
    },
    {
      id: 'pro',
      title: t('premium.proTitle'),
      price: t('premium.pricePro'),
      features: [t('premium.proFeat1'), t('premium.proFeat2'), t('premium.proFeat3')],
      accent: 'from-orchia-purple/30 to-orchia-lilac/10',
    },
    {
      id: 'master_pro',
      title: t('premium.masterTitle'),
      price: t('premium.priceMaster'),
      features: [t('premium.masterFeat1'), t('premium.masterFeat2'), t('premium.masterFeat3')],
      accent: 'from-amber-300/20 to-orchia-pink/10',
    },
  ];

  const planLabel =
    plan === 'master_pro'
      ? t('premium.masterTitle')
      : plan === 'pro'
        ? t('premium.proTitle')
        : t('premium.freeTitle');

  return (
    <div className="min-h-screen bg-orchia-bg dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased">
      {/* Background Soft Glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-orchia-purple/15 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -left-32 w-96 h-96 bg-orchia-pink/15 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto p-4 sm:p-6 md:p-10 space-y-8">
        {/* Top Bar */}
        <div className="flex items-center justify-between py-2 border-b border-slate-200/60 dark:border-slate-800">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('premium.backHome')}
          </Link>
          <div className="flex items-center gap-3">
            <OrchiaLogo size="sm" />
            <LanguageSwitcher />
          </div>
        </div>

        {/* Hero */}
        <div className="relative rounded-3xl overflow-hidden orch-glass border border-white/10 p-6 sm:p-10">
          <div className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 bg-orchia-purple/20 rounded-full blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl" />
          <div className="relative max-w-xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/15 text-xs font-medium text-orchia-pink backdrop-blur-md">
              <Crown className="w-3.5 h-3.5" />
              <span>{t('premium.metaTitle')}</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
              {t('premium.title')}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 font-light leading-relaxed">
              {t('premium.subtitle')}
            </p>
          </div>
        </div>

        {/* Current plan + AI usage */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="orch-glass border border-white/10 rounded-2xl p-5 space-y-2">
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">
              {t('premium.currentPlan')}
            </p>
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-300" />
              <span className="text-lg font-bold text-white">{planLabel}</span>
              {plan !== 'free' && (
                <Badge className="bg-orchia-purple/30 text-orchia-pink border border-orchia-purple/40">
                  {t('premium.metaTitle')}
                </Badge>
              )}
            </div>
          </div>
          <div className="orch-glass border border-white/10 rounded-2xl p-5 space-y-3">
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">
              {t('premium.currentUsage')}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
              <span className="flex items-center gap-1.5">
                <Droplet className="w-4 h-4 text-orchia-turquoise" />
                {t('premium.scans', { count: scanCount })}
              </span>
              <span className="flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-orchia-pink" />
                {t('premium.chat', { count: chatCount })}
              </span>
            </div>
          </div>
        </div>

        {/* Plans */}
        <div className="grid md:grid-cols-3 gap-4">
          {plans.map((p) => {
            const isCurrent = plan === p.id;
            return (
              <div
                key={p.id}
                className={`relative rounded-3xl border border-white/10 orch-glass overflow-hidden transition-all ${
                  isCurrent
                    ? 'ring-1 ring-orchia-purple/60 shadow-[0_8px_32px_-12px_rgba(168,85,247,0.5)]'
                    : 'hover:border-white/20'
                }`}
              >
                <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${p.accent} opacity-60`} />
                <div className="relative p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-white">{p.title}</h3>
                    {isCurrent && (
                      <Badge className="bg-orchia-purple/30 text-white border border-orchia-purple/40">
                        {t('premium.current')}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-end gap-1">
                    <span className="text-2xl font-extrabold text-white">{p.price}</span>
                    <span className="text-xs text-slate-400 pb-1">{t('premium.month')}</span>
                  </div>
                  <ul className="space-y-2">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm text-slate-300">
                        <Check className="w-4 h-4 mt-0.5 text-emerald-400 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className={`w-full rounded-xl font-semibold text-sm h-11 ${
                      isCurrent
                        ? 'bg-white/5 text-slate-300 border border-white/10 cursor-default'
                        : 'orchia-gradient-btn'
                    }`}
                    onClick={() => {}}
                  >
                    <Sparkles className="w-4 h-4" />
                    {isCurrent ? t('premium.current') : t('premium.upgradeBtn')}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

