import React from 'react';
import { useTranslation } from '@/i18n';
import { OrchidPlant } from '@/components/OrchidCard';
import { Button } from '@/components/ui/button';
import { HealthRing } from '@/components/HealthRing';
import { Badge } from '@/components/ui/badge';
import { ChevronLeft, Droplet, ScanSearch, Sprout, HeartPulse, Sparkles, Camera } from 'lucide-react';

export interface HealthHistoryPoint {
  date: string;
  score: number;
}

interface PlantDetailsProps {
  plant: OrchidPlant;
  aiInsight?: string | null;
  healthHistory?: HealthHistoryPoint[];
  onBack: () => void;
  onOpenWatering: (plant: OrchidPlant) => void;
  onRunDiagnosis: (plant: OrchidPlant) => void;
}

export const PlantDetails: React.FC<PlantDetailsProps> = ({
  plant,
  aiInsight,
  healthHistory = [],
  onBack,
  onOpenWatering,
  onRunDiagnosis,
}) => {
  const { t } = useTranslation();

  const statusLabel = () => {
    if (plant.health_score >= 85) return t('pd.excellent');
    if (plant.health_score >= 70) return t('pd.good');
    if (plant.health_score >= 55) return t('pd.fair');
    return t('pd.poor');
  };

  const tone =
    plant.health_score >= 85
      ? 'text-emerald-300'
      : plant.health_score >= 70
        ? 'text-amber-300'
        : 'text-rose-300';

  const historyClass = (score: number) =>
    score >= 85 ? 'bg-emerald-500/30' : score >= 70 ? 'bg-amber-500/30' : 'bg-rose-500/30';

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-300">
      {/* Back */}
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
      >
        <ChevronLeft className="w-4 h-4" /> {t('pd.back')}
      </button>

      {/* Hero */}
      <div className="orch-glass rounded-3xl overflow-hidden">
        <div className="relative h-64 sm:h-80 w-full overflow-hidden bg-slate-900/60">
          {plant.cover_image ? (
            <img src={plant.cover_image} alt={plant.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#7c3aed]/25 to-[#10b981]/15">
              <span className="text-6xl">🌱</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0c1a] via-[#0a0c1a]/20 to-transparent" />

          <div className="absolute bottom-5 left-6 right-6 flex items-end justify-between gap-4 text-white">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{plant.name}</h1>
                <Badge variant="outline" className="border-white/20 bg-black/30 backdrop-blur-md capitalize text-xs">
                  {plant.species}
                </Badge>
              </div>
              {plant.variety && <p className="text-sm text-white/70 italic">{plant.variety}</p>}
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="flex items-center gap-4">
            <HealthRing score={plant.health_score} size={104} strokeWidth={8} />
            <div className="space-y-1">
              <div className={`text-2xl font-extrabold ${tone}`}>{plant.health_score} / 100</div>
              <div className="text-sm text-slate-300">{statusLabel()}</div>
              <div className="text-xs text-slate-500">{plant.next_care || plant.last_watered}</div>
            </div>
          </div>

          <div className="lg:col-span-2 flex flex-wrap items-center gap-3">
            <Button variant="glass" onClick={() => onOpenWatering(plant)} className="flex items-center gap-2">
              <Droplet className="w-4 h-4" /> {t('pd.watering')}
            </Button>
            <Button variant="glass" onClick={() => onRunDiagnosis(plant)} className="flex items-center gap-2">
              <ScanSearch className="w-4 h-4" /> {t('pd.diagnosis')}
            </Button>
            <Button variant="glass" onClick={onBack} className="flex items-center gap-2">
              <Sprout className="w-4 h-4" /> {t('pd.roots')}
            </Button>
            <Button variant="glass" onClick={onBack} className="flex items-center gap-2">
              <HeartPulse className="w-4 h-4" /> {t('pd.care')}
            </Button>
          </div>
        </div>
      </div>

      {/* AI Insight */}
      <section className="orch-glass rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="p-2 rounded-xl bg-[#7c3aed]/20 text-orchia-purple">
            <Sparkles className="w-4 h-4" />
          </div>
          <h2 className="text-lg font-bold text-white">{t('pd.aiInsight')}</h2>
        </div>
        {aiInsight ? (
          <p className="text-sm text-slate-300 leading-relaxed">{aiInsight}</p>
        ) : (
          <div className="text-sm text-slate-400 rounded-2xl bg-white/5 border border-white/10 p-4">
            {t('pd.aiInsightEmpty')}
            <Button variant="glass" size="sm" onClick={() => onRunDiagnosis(plant)} className="mt-3 flex items-center gap-2">
              <Camera className="w-4 h-4" /> {t('doctor.title')}
            </Button>
          </div>
        )}
      </section>

      {/* Health History */}
      <section className="orch-glass rounded-3xl p-6 sm:p-8">
        <h2 className="text-lg font-bold text-white mb-4">{t('pd.healthHistory')}</h2>
        {healthHistory.length > 1 ? (
          <div className="flex items-end gap-3">
            {healthHistory.map((h, i) => (
              <div key={i} className="flex flex-col items-center gap-1.5 flex-1">
                <div
                  className={`w-full rounded-xl ${historyClass(h.score)}`}
                  style={{ height: `${h.score}px`, maxHeight: 120, minHeight: 16 }}
                />
                <span className="text-xs text-slate-400">{h.score}</span>
                <span className="text-[10px] text-slate-500">{h.date}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400 rounded-2xl bg-white/5 border border-white/10 p-4">
            {t('pd.healthHistoryEmpty')}
          </p>
        )}
      </section>
    </div>
  );
};