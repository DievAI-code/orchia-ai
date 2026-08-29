import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { Sparkles, Clock, Droplet, MoreVertical, Pencil, Calendar, Activity, Trash2, ChevronRight } from 'lucide-react';

export interface OrchidPlant {
  id: string;
  name: string;
  species: string;
  variety?: string;
  genus?: string;
  health_score: number;
  health_status: 'healthy' | 'attention' | 'critical';
  bloom_status: 'blooming' | 'budding' | 'resting' | 'not_blooming' | 'unknown';
  cover_image?: string;
  next_care?: string;
  last_watered?: string;
  source?: 'supabase' | 'demo';
}

interface OrchidCardProps {
  plant: OrchidPlant;
  onSelect?: (plant: OrchidPlant) => void;
  onScan?: (plant: OrchidPlant) => void;
  onWatering?: (plant: OrchidPlant) => void;
  onEdit?: (plant: OrchidPlant) => void;
  onDiagnose?: (plant: OrchidPlant) => void;
  onDelete?: (plant: OrchidPlant) => void;
}

const MenuItem = ({
  icon: Icon,
  label,
  danger,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  danger?: boolean;
  onClick: (e: React.MouseEvent) => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
      danger ? 'text-rose-300 hover:bg-rose-500/15' : 'text-slate-200 hover:bg-white/10'
    }`}
  >
    <Icon className="w-4 h-4" />
    <span>{label}</span>
  </button>
);

export const OrchidCard: React.FC<OrchidCardProps> = ({
  plant,
  onSelect,
  onScan,
  onWatering,
  onEdit,
  onDiagnose,
  onDelete,
}) => {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);

  const healthTone =
    plant.health_score >= 85
      ? 'text-emerald-300'
      : plant.health_score >= 70
        ? 'text-amber-300'
        : 'text-rose-300';

  const healthLabel = () => {
    if (plant.health_score >= 85) return t('pd.excellent');
    if (plant.health_score >= 70) return t('pd.good');
    if (plant.health_score >= 55) return t('pd.fair');
    return t('pd.poor');
  };

  const bloom = (() => {
    switch (plant.bloom_status) {
      case 'blooming':
        return { text: t('bloom.blooming'), style: 'bg-pink-500/20 text-pink-200 border-pink-400/30' };
      case 'budding':
        return { text: t('bloom.budding'), style: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/25' };
      default:
        return { text: t('bloom.resting'), style: 'bg-slate-500/15 text-slate-300 border-slate-400/25' };
    }
  })();

  const wateringLine = plant.next_care
    ? `${t('collection.nextCare')}: ${plant.next_care}`
    : plant.last_watered
      ? `${t('collection.lastWatered')}: ${plant.last_watered}`
      : t('watering.title');

  return (
    <div
      onClick={() => onSelect?.(plant)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect?.(plant);
        }
      }}
      aria-label={`${plant.name} — ${plant.species}`}
      className="orch-glass orch-glass-hover orch-card-lift group relative rounded-3xl overflow-hidden cursor-pointer flex flex-col"
    >
      {/* Cover Image */}
      <div className="relative h-56 w-full overflow-hidden bg-slate-900/60">
        {plant.cover_image ? (
          <img
            src={plant.cover_image}
            alt={plant.name}
            className="orch-card-media w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#7c3aed]/25 to-[#10b981]/15">
            <span className="text-5xl">🌱</span>
          </div>
        )}

        {/* Soft dark gradient */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0c1a] via-transparent to-black/30" />

        {/* Top badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
          <Badge variant="outline" className={`backdrop-blur-md font-medium text-xs rounded-full px-2.5 py-0.5 border ${bloom.style}`}>
            {bloom.text}
          </Badge>

          <div className={`flex items-center gap-1.5 backdrop-blur-md bg-black/35 px-2.5 py-1 rounded-full text-xs font-bold border border-white/15 ${healthTone}`}>
            <span className={`w-2 h-2 rounded-full ${plant.health_score >= 85 ? 'bg-emerald-400' : plant.health_score >= 70 ? 'bg-amber-400' : 'bg-rose-400'} shadow-[0_0_8px_currentColor]`} />
            {plant.health_score}
          </div>
        </div>

        {/* Overflow menu */}
        <div className="absolute top-3 right-[5.5rem]">
          <div className="relative">
            <button
              type="button"
              aria-label={t('collection.menu')}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              className="p-1.5 rounded-full backdrop-blur-md bg-black/35 border border-white/15 text-white/90 hover:text-white transition-colors"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                  }}
                />
                <div className="absolute right-0 top-9 z-50 w-44 rounded-xl orch-glass p-1.5 text-sm">
                  <MenuItem icon={Pencil} label={t('collection.edit')} onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onEdit?.(plant); }} />
                  <MenuItem icon={Calendar} label={t('watering.title')} onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onWatering?.(plant); }} />
                  <MenuItem icon={Activity} label={t('collection.diagnoseNow')} onClick={(e) => { e.stopPropagation(); setMenuOpen(false); (onDiagnose ?? onScan)?.(plant); }} />
                  <div className="my-1 border-t border-white/10" />
                  <MenuItem icon={Trash2} label={t('common.delete')} danger onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onDelete?.(plant); }} />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Name overlay */}
        <div className="absolute bottom-3 left-4 right-4 text-white">
          <h3 className="text-xl font-bold tracking-tight drop-shadow leading-tight">{plant.name}</h3>
          <p className="text-xs text-white/80 italic font-light truncate">
            {plant.species}
            {plant.variety ? ` • ${plant.variety}` : ''}
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-orchia-purple" />
            <span className="truncate">{wateringLine}</span>
          </div>
          <span className={`text-[10px] font-semibold uppercase tracking-wide ${healthTone}`}>{healthLabel()}</span>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onScan?.(plant);
            }}
            className="flex items-center gap-1 text-xs font-semibold text-orchia-purple hover:text-orchia-pink transition-colors py-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('home.scanOrchid')}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onWatering?.(plant);
            }}
            className="flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 transition-colors py-1.5"
          >
            <Droplet className="w-3.5 h-3.5" />
            <span>{t('pd.watering')}</span>
          </button>

          <div className="flex items-center gap-1 text-xs text-white/90" onClick={(e) => e.stopPropagation()}>
            <span>{t('collection.open')}</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>
      </div>
    </div>
  );
};

