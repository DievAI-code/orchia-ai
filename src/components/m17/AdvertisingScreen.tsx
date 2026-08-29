import React, { useState } from 'react';
import { Megaphone, Store, Sprout, Package, Handshake, Mail, Send } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';

/**
 * M17 — Advertising & Partnerships UX.
 * UX architecture only. Contact infrastructure (email/API) is NOT exposed here —
 * the "Contact" action stages a message locally until a backend channel exists.
 */
export const AdvertisingScreen: React.FC = () => {
  const { t } = useTranslation();
  const [contactOpen, setContactOpen] = useState(false);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const channels = [
    { icon: Megaphone, label: t('advert.advertising') },
    { icon: Store, label: t('advert.plantStores') },
    { icon: Sprout, label: t('advert.nurseries') },
    { icon: Package, label: t('advert.brands') },
    { icon: Handshake, label: t('advert.partnership') },
    { icon: Mail, label: t('advert.other') },
  ];

  const handleSend = () => {
    if (!name.trim() || !message.trim()) return;
    setSent(true);
  };

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-300 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
          <Megaphone className="w-7 h-7 text-orchia-turquoise" />
          {t('advert.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">{t('advert.subtitle')}</p>
      </div>

      {/* Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {channels.map((ch, i) => {
          const Icon = ch.icon;
          return (
            <div key={i} className="orch-glass rounded-3xl p-5 flex items-start gap-4">
              <div className="p-2.5 rounded-2xl bg-white/5 text-orchia-purple shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">{ch.label}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {i === 0 ? t('advert.channelAdvertising') : t('advert.channelGeneric')}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Contact */}
      <div className="orch-glass rounded-3xl p-6 space-y-4">
        {!sent ? (
          <>
            <div>
              <h2 className="text-lg font-bold text-white">{t('advert.contactTitle')}</h2>
              <p className="text-xs text-slate-400">{t('advert.contactDesc')}</p>
            </div>

            {!contactOpen ? (
              <Button
                onClick={() => setContactOpen(true)}
                className="orchia-gradient-btn rounded-2xl h-11 px-6 text-sm font-bold shadow-orchia"
              >
                <Send className="w-4 h-4 mr-2" /> {t('advert.contactBtn')}
              </Button>
            ) : (
              <div className="space-y-3">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('advert.namePlaceholder')}
                  aria-label={t('advert.namePlaceholder')}
                  className="orch-input rounded-2xl h-11 text-sm"
                />
                <Textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t('advert.messagePlaceholder')}
                  rows={4}
                  aria-label={t('advert.messagePlaceholder')}
                  className="orch-input rounded-2xl text-sm"
                />
                <div className="flex gap-2">
                  <Button
                    onClick={handleSend}
                    disabled={!name.trim() || !message.trim()}
                    className="orchia-gradient-btn rounded-2xl h-10 px-5 text-xs font-bold"
                  >
                    {t('advert.submit')}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setContactOpen(false)}
                    className="border-white/15 text-slate-300 hover:bg-white/10 rounded-2xl h-10 text-xs"
                  >
                    {t('common.cancel')}
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-5 space-y-2 text-center">
            <Handshake className="w-8 h-8 text-emerald-300 mx-auto" />
            <p className="font-bold text-white text-sm">{t('advert.sentTitle')}</p>
            <p className="text-xs text-slate-300">{t('advert.sentDesc')}</p>
          </div>
        )}
      </div>
    </div>
  );
};