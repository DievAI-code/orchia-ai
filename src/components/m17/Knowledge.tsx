import React, { useState } from 'react';
import { BookOpen, Search, Stethoscope } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

interface KnowledgeProps {
  /** Optional: navigate to the AI Doctor. */
  onAskDoctor?: () => void;
}

/**
 * M17 — Knowledge hub UX shell.
 * No placeholder articles are shown; a meaningful empty state and topic
 * categories (visual structure only) are presented. Everything is i18n'd.
 */
export const Knowledge: React.FC<KnowledgeProps> = ({ onAskDoctor }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  const topics = [
    { key: t('marketplace.catLighting'), icon: 'bulb' },
    { key: t('add.substrate'), icon: 'leaf' },
    { key: t('marketplace.catHumidity'), icon: 'drop' },
    { key: t('marketplace.catCare'), icon: 'sprout' },
  ];

  const iconMap: Record<string, string> = {
    bulb: 'light',
    leaf: 'leaf',
    drop: 'water',
    sprout: 'sprout',
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
          <BookOpen className="w-7 h-7 text-orchia-turquoise" />
          {t('knowledge.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">{t('knowledge.subtitle')}</p>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('knowledge.searchPlaceholder')}
          aria-label={t('knowledge.searchPlaceholder')}
          className="orch-input pl-10 rounded-2xl h-11 text-sm"
        />
      </div>

      {/* Topic chips (visual structure) */}
      {!query && (
        <div className="flex flex-wrap gap-2">
          {topics.map((tp) => (
            <span
              key={tp.key}
              className="px-3.5 py-2 rounded-full bg-white/5 border border-white/10 text-xs text-slate-300"
            >
              {iconMap[tp.icon]} {tp.key}
            </span>
          ))}
        </div>
      )}

      {/* Empty state — no placeholder content */}
      <div className="orch-glass rounded-3xl p-10 text-center space-y-4">
        <div className="p-5 bg-white/5 text-orchia-purple rounded-3xl w-20 h-20 mx-auto flex items-center justify-center">
          <BookOpen className="w-9 h-9" />
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-lg font-bold text-white">{t('knowledge.soonTitle')}</h3>
          <p className="text-xs text-slate-400 leading-relaxed">{t('knowledge.soonDesc')}</p>
        </div>
        {onAskDoctor && (
          <Button
            onClick={onAskDoctor}
            className="orchia-gradient-btn rounded-2xl h-10 px-5 text-xs font-bold shadow-orchia"
          >
            <Stethoscope className="w-4 h-4 mr-1.5" /> {t('knowledge.askDoctor')}
          </Button>
        )}
        <div>
          <Badge className="bg-orchia-soft text-orchia-purple border-orchia-lilac/30 text-[10px] px-3 py-1">
            {t('common.comingSoon')}
          </Badge>
        </div>
      </div>
    </div>
  );
};
