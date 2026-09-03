import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { Sparkles, Clock, Droplet, MoreVertical, Pencil, Calendar, Activity, Trash2, ChevronRight, Heart } from 'lucide-react';

export interface OrchidPlant {
  id: string;
  name: string;
  species: string;
  variety?: string;
  genus?: string;
  notes?: string;
  health_score: number;
  health_status: 'healthy' | 'attention' | 'critical';
  bloom_status: 'blooming' | 'budding' | 'resting' | 'not_blooming' | 'unknown';
  cover_image?: string;
  next_care?: string;
  last_watered?: string;
  last_analysis?: string;
  addedAt?: string;
  source?: 'supabase' | 'demo';
}

interface OrchidCardProps {
  plant: OrchidPlant;
  isFavorite?: boolean;
  onToggleFavorite?: (plant: OrchidPlant) => void;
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
  isFavorite,
  onToggleFavorite,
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
      ? 'text-[var(--orchia-moss)]'
      : plant.health_score >= 70
        ? 'text-[var(--orchia-copper)]'
        : 'text-rose-300';

  const healthBarClass =
    plant.health_score >= 85
      ? 'bg-[var(--orchia-moss)]'
      : plant.health_score >= 70
        ? 'bg-[var(--orchia-copper)]'
        : 'bg-rose-400';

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
        return { text: t('bloom.budding'), style: 'bg-[var(--orchia-moss)]/15 text-[var(--orchia-moss)] border-[var(--orchia-moss)]/30' };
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
      className="orch-specimen-card group relative rounded-3xl overflow-hidden cursor-pointer flex flex-col"
    >
      {/* Cover Image */}
      <div className="relative h-56 w-full overflow-hidden bg-[var(--orchia-ink)] specimen-image-well">
        {plant.cover_image ? (
          <img
            src={plant.cover_image}
            alt={plant.name}
            className="orch-card-media w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center specimen-empty-state">
            <span className="text-5xl">🌱</span>
          </div>
        )}

        {/* Soft dark gradient */}
        <div className="absolute inset-0 specimen-image-vignette" />
        <div className="absolute inset-3 pointer-events-none border border-[var(--orchia-bone)]/20" />
        <span className="absolute bottom-3 left-4 herb-plate-label">SPECIMEN · {plant.id.slice(0, 8)}</span>

        {/* Top badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {onToggleFavorite && (
              <button
                type="button"
                aria-label={isFavorite ? t('gallery.unfavorite') : t('gallery.favorite')}
                title={isFavorite ? t('gallery.unfavorite') : t('gallery.favorite')}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(plant);
                }}
                className={`p-2 rounded-full backdrop-blur-md border transition-all duration-200 ${
                  isFavorite
                    ? 'bg-[var(--orchia-orchid)]/25 border-[var(--orchia-orchid)]/60 text-[var(--orchia-bone)]'
                    : 'bg-black/35 border-white/15 text-white/80 hover:text-[var(--orchia-copper)]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              </button>
            )}
            {plant.health_score < 70 && (
              <Badge variant="outline" className="backdrop-blur-md font-semibold text-xs rounded-full px-2.5 py-0.5 border-[var(--orchia-copper)]/50 bg-[var(--orchia-copper)]/15 text-[var(--orchia-bone)]">
                <Activity className="w-3 h-3 mr-1" />
                {t('collection.statusAttention')}
              </Badge>
            )}
            <Badge variant="outline" className={`backdrop-blur-md font-medium text-xs rounded-full px-2.5 py-0.5 border ${bloom.style}`}>
              {bloom.text}
            </Badge>
          </div>

          <div className={`flex items-center gap-1.5 bg-black/35 px-2.5 py-1 rounded-sm text-xs font-bold border border-white/15 ${healthTone}`}>
            <span className={`w-2 h-2 rounded-full ${plant.health_score >= 85 ? 'bg-\[var\(--orchia-moss\)\]' : plant.health_score >= 70 ? 'bg-\[var\(--orchia-copper\)\]' : 'bg-rose-400'}`} />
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
              className="p-1.5 rounded-sm bg-black/35 border border-white/15 text-white/90 hover:text-[var(--orchia-copper)] transition-colors"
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
                  <div className="absolute right-0 top-9 z-50 w-44 rounded-sm herb-card-menu p-1.5 text-sm">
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

      </div>

      {/* Museum catalogue plate */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4 specimen-record-body">
        <header className="border-b border-[var(--orchia-bone)]/10 pb-3">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="herb-specimen-meta">{plant.genus || 'Orchidaceae'}</span>
            <span className="herb-plate-label">{bloom.text}</span>
          </div>
          <h3 className="orch-title text-xl leading-tight orch-break-word">{plant.name}</h3>
          <p className="text-sm text-[var(--orchia-bone)]/70 italic orch-scientific-name">{plant.species}{plant.variety ? ` · ${plant.variety}` : ''}</p>
        </header>
        {/* Health score bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Activity className="w-3.5 h-3.5 text-[var(--orchia-ai-violet)]" />
              {healthLabel()}
            </span>
            <span className={`font-bold ${healthTone}`}>{plant.health_score}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${healthBarClass}`}
              style={{ width: `${Math.min(100, Math.max(0, plant.health_score))}%` }}
            />
          </div>
        </div>

        {/* Inline detail row */}
        <div className="flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <Clock className="w-3.5 h-3.5 text-[var(--orchia-copper)] shrink-0" />
            <span className="truncate">{wateringLine}</span>
          </div>
        </div>

        {/* Last AI analysis */}
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Sparkles className="w-3 h-3 text-[var(--orchia-ai-violet)] shrink-0" />
          <span className="truncate">
            {t('collection.lastAnalysis')}: {plant.last_analysis ? plant.last_analysis : '—'}
          </span>
        </div>

        {/* Action row */}
        <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.(plant);
            }}
            className="flex items-center justify-center gap-1 text-[11px] font-semibold text-white/90 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg py-1.5 transition-colors"
          >
            <ChevronRight className="w-3 h-3" />
            <span>{t('collection.open')}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onScan?.(plant);
            }}
            className="flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--orchia-orchid)] bg-[var(--orchia-orchid)]/10 hover:bg-[var(--orchia-orchid)]/20 rounded-sm py-1.5 transition-colors"
            title={t('doctor.title')}
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('nav.doctor')}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onWatering?.(plant);
            }}
            className="herb-action-chip"
          >
            <Droplet className="w-3 h-3" />
            <span>{t('pd.care')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

