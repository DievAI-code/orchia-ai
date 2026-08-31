import { useCallback, useEffect, useMemo, useState } from 'react';
import { wateringService } from '@/services/wateringService';
import type { WateringLogRow, WateringScheduleRow, WateringSource, WateringStatus } from '@/types/watering';

const WATERING_SOURCES: readonly WateringSource[] = ['ai', 'user', 'default', 'adaptive'];

/** Runtime-validated narrowing: the DB column is `text`, so stored values must
 *  be checked against the known WateringSource literals before use. */
function isWateringSource(value: string | null | undefined): value is WateringSource {
  return typeof value === 'string' && WATERING_SOURCES.some((s) => s === value);
}

/**
 * React binding for the watering schedule system of a single plant.
 * Loads the schedule + history once, and exposes actions that keep the local
 * state in sync without forcing a full page reload.
 */
export function useWatering(plantId: string) {
  const [schedule, setSchedule] = useState<WateringScheduleRow | null>(null);
  const [logs, setLogs] = useState<WateringLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    const [s, l] = await Promise.all([wateringService.getSchedule(plantId), wateringService.getLogs(plantId)]);
    setSchedule(s);
    setLogs(l);
    setLoading(false);
  }, [plantId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([wateringService.getSchedule(plantId), wateringService.getLogs(plantId)]).then(([s, l]) => {
      if (!active) return;
      setSchedule(s);
      setLogs(l);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refresh, plantId]);

  /** Record a watering event and advance the schedule. */
  const recordWatering = useCallback(
    async (notes?: string) => {
      setSaving(true);
      try {
        const result = await wateringService.recordWatering({
          plantId,
          notes,
        });
        setSchedule(result.schedule);
        if (result.log) setLogs((prev) => [result.log!, ...prev]);
        return result.schedule;
      } finally {
        setSaving(false);
      }
    },
    [plantId, schedule]
  );

  /** Persist a user-edited schedule (explicit user override wins). */
  const saveSchedule = useCallback(
    async (input: {
      interval_days: number | null;
      min_interval_days?: number | null;
      max_interval_days?: number | null;
      reminder_enabled?: boolean;
      reminder_time?: string | null;
      notes?: string | null;
      source?: 'ai' | 'user' | 'default' | 'adaptive';
      ai_recommendation?: string | null;
    }) => {
      setSaving(true);
      try {
        let nextWateringAt: string | null = schedule?.next_watering_at ?? null;
        if (input.interval_days) {
          // Recompute the next watering from the last watering (or now).
          nextWateringAt = wateringService.computeNextWatering({
            from: schedule?.last_watered_at,
            intervalDays: input.interval_days,
            reminderTime: input.reminder_time ?? schedule?.reminder_time ?? null,
          });
        }
        const updated = await wateringService.upsertSchedule({
          plant_id: plantId,
          interval_days: input.interval_days,
          min_interval_days: input.min_interval_days ?? schedule?.min_interval_days ?? null,
          max_interval_days: input.max_interval_days ?? schedule?.max_interval_days ?? null,
          reminder_enabled: input.reminder_enabled ?? schedule?.reminder_enabled ?? true,
          reminder_time: input.reminder_time ?? schedule?.reminder_time ?? null,
          source: input.source ?? (input.interval_days ? 'user' : isWateringSource(schedule?.source) ? schedule?.source : 'default'),
          ai_recommendation: input.ai_recommendation !== undefined ? input.ai_recommendation : schedule?.ai_recommendation ?? null,
          notes: input.notes !== undefined ? input.notes : schedule?.notes ?? null,
          next_watering_at: nextWateringAt ?? schedule?.next_watering_at ?? null,
          last_watered_at: schedule?.last_watered_at ?? null,
        });
        if (updated) setSchedule(updated);
        return updated;
      } finally {
        setSaving(false);
      }
    },
    [plantId, schedule]
  );

  const toggleReminder = useCallback(
    async (enabled: boolean) => {
      if (!schedule) return null;
      const updated = await wateringService.updateSchedule(schedule.id, { reminder_enabled: enabled });
      if (updated) setSchedule(updated);
      return updated;
    },
    [schedule]
  );

  const status: WateringStatus = useMemo(() => wateringService.statusFor(schedule?.next_watering_at ?? null), [schedule]);

  const averageInterval = useMemo(() => wateringService.averageInterval(logs), [logs]);

  return {
    schedule,
    logs,
    loading,
    saving,
    status,
    averageInterval,
    refresh,
    recordWatering,
    saveSchedule,
    toggleReminder,
  };
}
