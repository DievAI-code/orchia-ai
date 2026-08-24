import React from 'react';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { Sparkles, Clock, ChevronRight } from 'lucide-react';

export interface OrchidPlant {
  id: string;
  name: string;
  species: string;
  variety?: string;
  health_score: number;
  health_status: 'healthy' | 'attention' | 'critical';
  bloom_status: 'blooming' | 'budding' | 'resting' | 'not_blooming';
  cover_image: string;
  next_care: string;
  last_watered: string;
}

interface OrchidCardProps {
  plant: OrchidPlant;
  onSelect?: (plant: OrchidPlant) => void;
  onScan?: (plant: OrchidPlant) => void;
}

export const OrchidCard: React.FC<OrchidCardProps> = ({ plant, onSelect, onScan }) => {
  const { t } = useTranslation();

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';
      case 'attention':
        return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
      case 'critical':
        return 'bg-rose-500/10 text-rose-600 border-rose-500/20';
      default:
        return 'bg-slate-500/10 text-slate-600 border-slate-500/20';
    }
  };

  const getBloomBadge = (bloom: string) => {
    switch (bloom) {
      case 'blooming':
        return { text: t('bloom.blooming'), style: 'bg-orchia-pink/15 text-pink-700 border-pink-300' };
      case 'budding':
        return { text: t('bloom.budding'), style: 'bg-orchia-soft text-teal-700 border-teal-300' };
      default:
        return { text: t('bloom.resting'), style: 'bg-slate-100 text-slate-600 border-slate-200' };
    }
  };

  const bloom = getBloomBadge(plant.bloom_status);

  return (
    <div
      onClick={() => onSelect?.(plant)}
      className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl overflow-hidden shadow-orchia-card hover:shadow-orchia transition-all duration-300 cursor-pointer flex flex-col hover:-translate-y-1"
    >
      {/* Cover Image Container */}
      <div className="relative h-56 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        <img
          src={plant.cover_image}
          alt={plant.name}
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          loading="lazy"
        />
        
        {/* Soft dark gradient on image top/bottom */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-black/20" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
          <Badge
            variant="outline"
            className={`backdrop-blur-md font-medium text-xs rounded-full px-2.5 py-0.5 border ${bloom.style}`}
          >
            {bloom.text}
          </Badge>

          {/* Health Pill */}
          <div className="flex items-center gap-1 backdrop-blur-md bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-full text-xs font-bold text-orchia-violet dark:text-white border border-white/40 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-orchia-turquoise animate-pulse" />
            {plant.health_score}%
          </div>
        </div>

        {/* Plant Name Overlay */}
        <div className="absolute bottom-3 left-4 right-4 text-white">
          <h3 className="text-xl font-bold tracking-tight drop-shadow-sm leading-tight">
            {plant.name}
          </h3>
          <p className="text-xs text-white/80 italic font-light truncate">
            {plant.species} {plant.variety ? `• ${plant.variety}` : ''}
          </p>
        </div>
      </div>

      {/* Card Details Body */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-orchia-purple" />
            <span>{t('collection.nextCare')}: <strong className="text-slate-700 dark:text-slate-200 font-semibold">{plant.next_care}</strong></span>
          </div>
          <Badge variant="outline" className={`rounded-full px-2 py-0 text-[10px] ${getStatusColor(plant.health_status)}`}>
            {t(`status.${plant.health_status}`)}
          </Badge>
        </div>

        {/* Actions footer */}
        <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onScan?.(plant);
            }}
            className="flex items-center gap-1 text-xs font-semibold text-orchia-purple hover:text-orchia-pink transition-colors py-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('home.scanOrchid')}</span>
          </button>

          <div className="p-1 rounded-full text-slate-400 group-hover:text-orchia-violet group-hover:translate-x-0.5 transition-all">
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>

      </div>
    </div>
  );
};