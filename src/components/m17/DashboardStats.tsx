import React from 'react';
import { Flower2, HeartPulse, AlertTriangle, CalendarClock } from 'lucide-react';
import { useTranslation } from '@/i18n';
import type { OrchidPlant } from '@/components/OrchidCard';

interface DashboardStatsProps {
  plants: OrchidPlant[];
}

/**
 * M17 — Dashboard headline metric cards.
 * Computed from real user data only (never fabricated).
 */
export const DashboardStats: React.FC<DashboardStatsProps> = ({ plants }) => {
  const { t } = useTranslation();

  const avgHealth =
    plants.length > 0
      ? Math.round(
          plants.reduce((sum, p) => sum + (typeof p.health_score === 'number' ? p.health_score : 0), 0) /
            plants.length,
        )
      : null;

  const needsAttention = plants.filter(
    (p) => p.health_status === 'attention' || p.health_status === 'critical',
  ).length;

  const upcomingCare = plants.filter((p) => p.next_care && new Date(p.next_care) >= new Date()).length;

  const stats = [
    { icon: Flower2, label: t('dash.statPlants'), value: plants.length, tone: 'text-orchia-turquoise' },
    { icon: HeartPulse, label: t('dash.statHealth'), value: avgHealth === null ? t('dash.statEmpty') : `${avgHealth}%`, tone: 'text-emerald-300' },
    { icon: AlertTriangle, label: t('dash.statAttention'), value: needsAttention, tone: 'text-amber-300' },
    { icon: CalendarClock, label: t('dash.statCare'), value: upcomingCare, tone: 'text-orchia-pink' },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {stats.map((stat) => (
        <div key={stat.label} className="orch-glass rounded-3xl p-4 flex items-center gap-3">
          <div className={`p-2.5 rounded-2xl bg-white/5 ${stat.tone}`}>
            <stat.icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className={`text-2xl font-extrabold ${stat.tone}`}>{stat.value}</div>
            <div className="text-[11px] text-slate-400 truncate" title={stat.label}>
              {stat.label}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
