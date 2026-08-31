import React, { useState } from 'react';
import { Heart, Shield, Gift, HandHeart, CheckCircle, Info } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * M17 — Support ORCHIA + My Level + Bonuses for supporters.
 * Contains СБП transfer details (phone, name, bank).
 * No QR codes, no payment gateway, no stored card data.
 */
export const SupportScreen: React.FC = () => {
  const { t } = useTranslation();
  const [supported, setSupported] = useState(false);

  const levels = [
    { id: 'friend', icon: '🌱', name: t('support.levelFriend'), min: 0 },
    { id: 'enthusiast', icon: '🌿', name: t('support.levelEnthusiast'), min: 500 },
    { id: 'lover', icon: '🌸', name: t('support.levelLover'), min: 1500 },
    { id: 'supporter', icon: '💎', name: t('support.levelSupporter'), min: 5000 },
  ];

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-300 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
          <Heart className="w-7 h-7 text-orchia-pink" />
          {t('support.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">{t('support.subtitle')}</p>
      </div>

      {/* My Level */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-orchia-purple" />
          {t('support.myLevel')}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {levels.map((lvl) => (
            <div
              key={lvl.id}
              className={`orch-glass rounded-3xl p-4 text-center space-y-2 transition-all ${
                lvl.min === 0 ? 'border-orchia-turquoise/30' : ''
              }`}
            >
              <span className="text-2xl block">{lvl.icon}</span>
              <p className="text-xs font-bold text-white">{lvl.name}</p>
              {lvl.min > 0 && (
                <p className="text-[10px] text-slate-400">
                  {t('support.from')} {lvl.min} ₽
                </p>
              )}
              {lvl.min === 0 && (
                <Badge className="bg-green-500/20 text-green-300 border-0 text-[9px]">
                  {t('support.current')}
                </Badge>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Support ORCHIA — СБП */}
      <div className="orch-glass rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-orchia-pink/15 text-orchia-pink">
            <HandHeart className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">{t('support.supportTitle')}</h2>
            <p className="text-xs text-slate-400">{t('support.supportDesc')}</p>
          </div>
        </div>

        <div className="bg-white/5 rounded-2xl p-4 space-y-3 border border-white/10">
          <p className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            {t('support.transferDetails')}
          </p>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">{t('support.phone')}</span>
              <span className="text-white font-bold text-base tracking-wider">+7 912 991-93-70</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">{t('support.recipient')}</span>
              <span className="text-white font-medium">Екатерина Валериевна</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">{t('support.bank')}</span>
              <span className="text-white font-medium">СБП — Сбер</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 italic">
            <Info className="w-3 h-3 inline mr-1" />
            {t('support.noQR')}
          </p>
        </div>

        {!supported ? (
          <Button
            onClick={() => setSupported(true)}
            className="orchia-gradient-btn rounded-2xl h-11 px-6 text-sm font-bold shadow-orchia w-full sm:w-auto"
          >
            <CheckCircle className="w-4 h-4 mr-2" /> {t('support.supportedBtn')}
          </Button>
        ) : (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-4 space-y-2">
            <div className="flex items-center gap-2 text-emerald-300">
              <Heart className="w-4 h-4" />
              <span className="font-bold text-sm">{t('support.thankYou')}</span>
            </div>
            <p className="text-xs text-slate-300">{t('support.thankYouDesc')}</p>
          </div>
        )}
      </div>

      {/* Bonuses for Supporters */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Gift className="w-5 h-5 text-amber-400" />
          {t('support.bonuses')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { label: t('support.bonus1'), icon: '🔬' },
            { label: t('support.bonus2'), icon: '📸' },
            { label: t('support.bonus3'), icon: '📊' },
            { label: t('support.bonus4'), icon: '🏷' },
            { label: t('support.bonus5'), icon: '💬' },
            { label: t('support.bonus6'), icon: '🚀' },
          ].map((b, i) => (
            <div
              key={i}
              className="orch-glass rounded-2xl p-3.5 flex items-center gap-3 text-xs"
            >
              <span className="text-lg">{b.icon}</span>
              <span className="text-slate-200">{b.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};