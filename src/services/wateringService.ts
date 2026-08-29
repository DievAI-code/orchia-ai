import { supabase } from '@/integrations/supabase/client';
import type {
  WateringLogInsert,
  WateringLogRow,
  WateringScheduleRow,
  WateringScheduleUpdate,
  WateringSource,
  WateringStatus,
} from '@/types/watering';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days between two ISO timestamps (whole days, absolute value). */
export function daysBetween(a: string, b: string): number {
  const diff = new Date(a).getTime() - new Date(b).getTime();
  return Math.abs(Math.round(diff / DAY_MS));
}

/** Round an ISO timestamp to the start of the local day. */
function startOfDay(iso: string): number {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Localized "HH:MM" from a 24h "HH:MM:SS" time value or null. */
export function toTimeInput(time: string | null | undefined): string {
  if (!time) return '09:00';
  return time.slice(0, 5);
}

/** Combine a base timestamp and a local time-of-day into a timestamptz. */
function applyTimeOfDay(base: Date, time: string): Date {
  const [h, m] = (time || '09:00').split(':').map((n) => parseInt(n, 10) || 0);
  const res = new Date(base);
  res.setHours(h, m, 0, 0);
  return res;
}

/** Convert an ISO timestamp to an SQL `time` literal (HH:MM:SS). */
function toTimeLiteral(time: string): string {
  const t = toTimeInput(time) || '09:00';
  return `${t}:00`;
}

function getCurrentUser(): Promise<{ id: string } | null> {
  return supabase.auth.getUser().then(({ data }) => data?.user ?? null);
}

/**
 * Service for the per-plant watering schedule system.
 * Every query is automatically scoped by RLS to auth.uid() — we additionally
 * never let the client choose another user's id.
 */
export const wateringService = {
  /** Fetch all schedules for the current user, nearest due first. */
  async getSchedules(): Promise<WateringScheduleRow[]> {
    const user = await getCurrentUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('watering_schedules')
      .select('*')
      .order('next_watering_at', { ascending: true, nullsFirst: true });

    if (error) {
      console.warn('[ORCHIA] getSchedules error:', error.message);
      return [];
    }
    return data || [];
  },

  /** Fetch a single schedule for a plant (or null). */
  async getSchedule(plantId: string): Promise<WateringScheduleRow | null> {
    const user = await getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('watering_schedules')
      .select('*')
      .eq('plant_id', plantId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }
    return data;
  },
  /**
   * Create (or upsert) a schedule for a plant. Because there is a UNIQUE
   * constraint on plant_id we use upsert with plant_id as the conflict key.
   */
  async upsertSchedule(input: {
    plant_id: string;
    interval_days?: number | null;
    min_interval_days?: number | null;
    max_interval_days?: number | null;
    reminder_enabled?: boolean;
    reminder_time?: string | null;
    source?: WateringSource;
    ai_recommendation?: string | null;
    notes?: string | null;
    next_watering_at?: string | null;
    last_watered_at?: string | null;
  }): Promise<WateringScheduleRow | null> {
    const user = await getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('watering_schedules')
      .upsert({
        user_id: user.id,
        plant_id: input.plant_id,
        interval_days: input.interval_days ?? null,
        min_interval_days: input.min_interval_days ?? null,
        max_interval_days: input.max_interval_days ?? null,
        reminder_enabled: input.reminder_enabled ?? true,
        reminder_time: input.reminder_time ? toTimeLiteral(input.reminder_time) : null,
        source: input.source ?? 'default',
        ai_recommendation: input.ai_recommendation ?? null,
        notes: input.notes ?? null,
        next_watering_at: input.next_watering_at ?? null,
        last_watered_at: input.last_watered_at ?? null,
      }, {
        onConflict: 'plant_id',
      })
      .select()
      .maybeSingle();

    if (error) {
      console.warn('[ORCHIA] upsertSchedule error:', error.message);
      return null;
    }
    return data;
  },

  /** Update an existing schedule row by id. */
  async updateSchedule(id: string, updates: WateringScheduleUpdate): Promise<WateringScheduleRow | null> {
    const user = await getCurrentUser();
    if (!user) return null;

    const payload: WateringScheduleUpdate = { ...updates, updated_at: new Date().toISOString() };
    if (updates.reminder_time) payload.reminder_time = toTimeLiteral(updates.reminder_time);

    const { data, error } = await supabase
      .from('watering_schedules')
      .update({ ...payload } as any)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      console.warn('[ORCHIA] updateSchedule error:', error.message);
      return null;
    }
    return data;
  },

  async deleteSchedule(id: string): Promise<boolean> {
    const user = await getCurrentUser();
    if (!user) return false;
    const { error } = await supabase.from('watering_schedules').delete().eq('id', id);
    return !error;
  },

  /** Fetch watering history for a plant, most recent first. */
  async getLogs(plantId: string): Promise<WateringLogRow[]> {
    const user = await getCurrentUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('watering_logs')
      .select('*')
      .eq('plant_id', plantId)
      .order('watered_at', { ascending: false });

    if (error) {
      console.warn('[ORCHIA] getLogs error:', error.message);
      return [];
    }
    return data || [];
  },

  /** Remove a watering log (e.g. accidental recording). */
  async deleteLog(id: string): Promise<boolean> {
    const user = await getCurrentUser();
    if (!user) return false;
    const { error } = await supabase.from('watering_logs').delete().eq('id', id);
    return !error;
  },

  /** Average actual interval between consecutive waterings (days), or null. */
  averageInterval(logs: WateringLogRow[]): number | null {
    if (!logs || logs.length < 2) return null;
    const sorted = [...logs].sort(
      (a, b) => new Date(a.watered_at).getTime() - new Date(b.watered_at).getTime()
    );
    let total = 0;
    for (let i = 1; i < sorted.length; i++) {
      total += daysBetween(sorted[i].watered_at, sorted[i - 1].watered_at);
    }
    return Math.round((total / (sorted.length - 1)) * 10) / 10;
  },


  /**
   * Decide the next interval following the required priority:
   *   1. user override (schedule.interval_days when the user set it)
   *   2. AI recommendation persisted on the schedule
   *   3. adaptive history (average of actual intervals)
   *   4. base recommendation by species
   */
  resolveNextInterval(input: {
    schedule?: WateringScheduleRow | null;
    logs: WateringLogRow[];
    base?: { min: number; max: number } | null;
  }): { intervalDays: number; min: number; max: number; source: WateringSource } {
    const s = input.schedule;
    const baseMin = input.base?.min ?? 7;
    const baseMax = input.base?.max ?? 14;

    const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

    // 1. User has an explicit interval.
    if (s?.interval_days && Number.isFinite(s.interval_days)) {
      const lo = s.min_interval_days ?? baseMin;
      const hi = s.max_interval_days ?? baseMax;
      const min = Math.min(lo, hi);
      const max = Math.max(lo, hi);
      return { intervalDays: clamp(s.interval_days, min, max), min, max, source: 'user' };
    }

    // 2. AI recommendation persisted on the schedule.
    if (s?.ai_recommendation) {
      const parsed = this.parseStoredRecommendation(s.ai_recommendation);
      if (parsed) {
        return { intervalDays: clamp(parsed.days, parsed.min, parsed.max), min: parsed.min, max: parsed.max, source: 'ai' };
      }
    }

    // 3. Adaptive: use the actual average interval from history.
    const avg = this.averageInterval(input.logs);
    if (avg && Number.isFinite(avg)) {
      return { intervalDays: clamp(Math.round(avg), baseMin, baseMax), min: baseMin, max: baseMax, source: 'adaptive' };
    }

    // 4. Base recommendation by species.
    return { intervalDays: Math.round((baseMin + baseMax) / 2), min: baseMin, max: baseMax, source: 'default' };
  },

  /** Serialize an AI recommendation into a storable JSON snapshot. */
  storeRecommendation(recommendation: {
    recommended_interval_days: number;
    min_interval_days: number;
    max_interval_days: number;
    reason: string;
  }): string {
    return JSON.stringify(recommendation);
  },

  /** Parse a stored recommendation snapshot, or null when invalid. */
  parseStoredRecommendation(stored: string | null): { days: number; min: number; max: number; reason?: string } | null {
    if (!stored) return null;
    try {
      const p = JSON.parse(stored);
      const days = Number(p.recommended_interval_days ?? p.days);
      const min = Number(p.min_interval_days);
      const max = Number(p.max_interval_days);
      if (!Number.isFinite(days) || !Number.isFinite(min) || !Number.isFinite(max)) return null;
      return { days: Math.round(days), min: Math.round(min), max: Math.round(max), reason: p.reason };
    } catch {
      return null;
    }
  },

  /**
   * Compute the next watering timestamp from the last watering time plus the
   * interval, optionally snapped to the reminder time-of-day.
   */
  computeNextWatering(input: {
    from?: string | null;
    intervalDays: number;
    reminderTime?: string | null;
  }): string {
    const base = input.from ? new Date(input.from) : new Date();
    const next = new Date(base.getTime() + input.intervalDays * DAY_MS);
    if (input.reminderTime) {
      return applyTimeOfDay(next, input.reminderTime).toISOString();
    }
    return next.toISOString();
  },


  /**
   * Log a watering event and advance the schedule: insert the log, then update
   * last_watered_at and next_watering_at (creating the schedule if needed).
   */
  async recordWatering(input: {
    plantId: string;
    createdAt?: string;
    notes?: string;
  }): Promise<{ log: WateringLogRow | null; schedule: WateringScheduleRow | null }> {
    const user = await getCurrentUser();
    if (!user) return { log: null, schedule: null };

    const schedule = await this.getSchedule(input.plantId);
    const wateredAt = input.createdAt ? new Date(input.createdAt) : new Date();

    // Actual interval observed before this watering (days since last watering).
    const intervalBeforeDays =
      schedule?.last_watered_at && input.createdAt
        ? daysBetween(schedule.last_watered_at, input.createdAt)
        : schedule?.last_watered_at
          ? daysBetween(schedule.last_watered_at, wateredAt.toISOString())
          : null;

    const logInsert: WateringLogInsert = {
      user_id: user.id,
      plant_id: input.plantId,
      watered_at: wateredAt.toISOString(),
      interval_before_days: intervalBeforeDays,
      ai_recommended_interval_days: schedule
        ? this.parseStoredRecommendation(schedule.ai_recommendation)?.days ?? null
        : null,
      notes: input.notes ?? null,
      created_at: wateredAt.toISOString(),
    };

    const { data: log, error: logError } = await supabase
      .from('watering_logs')
      .insert(logInsert)
      .select()
      .single();

    if (logError) {
      console.warn('[ORCHIA] recordWatering insert error:', logError.message);
      return { log: null, schedule };
    }

    // Resolve the next interval. The user interval, if present, wins.
    const nextInterval = this.resolveNextInterval({
      schedule,
      logs: await this.getLogs(input.plantId),
      base:
        schedule && schedule.min_interval_days && schedule.max_interval_days
          ? { min: schedule.min_interval_days, max: schedule.max_interval_days }
          : null,
    });

    const reminderTime = schedule?.reminder_time ? toTimeInput(schedule.reminder_time) : null;
    const nextWateringAt = this.computeNextWatering({
      from: wateredAt.toISOString(),
      intervalDays: nextInterval.intervalDays,
      reminderTime,
    });

    let refreshed: WateringScheduleRow | null;
    if (schedule) {
      refreshed = await this.updateSchedule(schedule.id, {
        last_watered_at: wateredAt.toISOString(),
        next_watering_at: nextWateringAt,
      });
    } else {
      refreshed = await this.upsertSchedule({
        plant_id: input.plantId,
        interval_days: nextInterval.intervalDays,
        min_interval_days: nextInterval.min,
        max_interval_days: nextInterval.max,
        source: nextInterval.source,
        last_watered_at: wateredAt.toISOString(),
        next_watering_at: nextWateringAt,
        reminder_enabled: true,
      });
    }

    return { log, schedule: refreshed };
  },

  /** True when a schedule exists and reminders are enabled. */
  remindersEnabled(schedule?: WateringScheduleRow | null): boolean {
    return !!schedule?.reminder_enabled;
  },

  /** Dashboard classification relative to "now". */
  statusFor(nextWateringAt: string | null): WateringStatus {
    if (!nextWateringAt) return 'UPCOMING';
    const today = startOfDay(new Date().toISOString());
    const deadline = startOfDay(nextWateringAt);
    const diffDays = (deadline - today) / DAY_MS;

    if (diffDays < 0) return 'OVERDUE';
    if (diffDays === 0) return 'TODAY';
    if (diffDays === 1) return 'TOMORROW';
    return 'UPCOMING';
  },

  /** Aggregate dashboard counts per status. */
  buildDashboard(schedules: WateringScheduleRow[]) {
    const counts: Record<WateringStatus, number> = { OVERDUE: 0, TODAY: 0, TOMORROW: 0, UPCOMING: 0 };
    for (const s of schedules) {
      counts[this.statusFor(s.next_watering_at)] += 1;
    }
    return { counts };
  },
};

