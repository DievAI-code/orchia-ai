import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { supabaseService } from "@/services/supabaseService";
import { wateringService } from "@/services/wateringService";
import { getBaseRecommendation } from "@/services/watering/baseRecommendations";
import { aiRouter } from "@/services/ai/aiRouter";
import type { WateringLogRow, WateringScheduleRow, WateringStatus } from "@/types/watering";
import type { WateringRecommendation } from "@/types/watering";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Droplet, Bell, History, PencilLine, Loader2, ArrowLeft, Sparkles, CalendarClock, AlertTriangle, Clock, CheckCircle2 } from "lucide-react";

type PlantRow = import("@/services/supabaseService").PlantRow;

interface PlantWithSchedule {
  plant: PlantRow;
  schedule: WateringScheduleRow | null;
  base: { min: number; max: number; label: string; known: boolean };
}

const STATUS_ORDER: WateringStatus[] = ["OVERDUE", "TODAY", "TOMORROW", "UPCOMING"];


const WATERING_EMOJI = "💧";

function isKnown(species: string | null): boolean {
  const base = getBaseRecommendation(species);
  return base.label !== "Orchid";
}

function formatDay(iso: string | null, language: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  };
  return d.toLocaleString(language === "ru" ? "ru-RU" : "en-US", opts);
}

export default function WateringPage() {
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [rows, setRows] = useState<PlantWithSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<PlantWithSchedule | null>(null);
  const [historyTarget, setHistoryTarget] = useState<PlantWithSchedule | null>(null);
  const [history, setHistory] = useState<WateringLogRow[]>([]);

  const [useAi, setUseAi] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRec, setAiRec] = useState<WateringRecommendation | null>(null);
  const [intervalDays, setIntervalDays] = useState(8);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState("09:00");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [waterLoadingId, setWaterLoadingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [plants, schedules] = await Promise.all([
        supabaseService.getPlants(),
        wateringService.getSchedules(),
      ]);
      const byPlantId = new Map(schedules.map((s) => [s.plant_id, s]));
      const mapped: PlantWithSchedule[] = plants.map((plant) => {
        const base = getBaseRecommendation(plant.species);
        return {
          plant,
          schedule: byPlantId.get(plant.id) ?? null,
          base: { min: base.minIntervalDays, max: base.maxIntervalDays, label: base.label, known: isKnown(plant.species) },
        };
      });
      setRows(mapped);
    } catch (e) {
      console.warn("[WateringPage] load error", e);
      setError(t("watering.loadError"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // plantId from ?plantId=UUID — scope the view to one real plant when present.
  // Ownership is still enforced by RLS: a non-owned or non-existent id simply
  // resolves to no rows (the user cannot read another user's plant).
  const activePlantId = searchParams.get("plantId");
  const visibleRows = useMemo(() => {
    if (!activePlantId) return rows;
    return rows.filter((r) => r.plant.id === activePlantId);
  }, [rows, activePlantId]);

  const openEdit = (r: PlantWithSchedule) => {
    const schedule = r.schedule;
    setEditing(r);
    setUseAi(true);
    setAiRec(null);
    setNotes(schedule?.notes ?? "");
    const stored = wateringService.parseStoredRecommendation(schedule?.ai_recommendation ?? null);
    setIntervalDays(schedule?.interval_days ?? Math.round((r.base.min + r.base.max) / 2));
    setReminderEnabled(schedule?.reminder_enabled ?? true);
    setReminderTime((schedule?.reminder_time ?? "09:00").slice(0, 5));
    // Apply AI recommendation if present, otherwise fetch fresh.
    if (stored) {
      setIntervalDays(stored.days);
      setAiRec({
        recommended_interval_days: stored.days,
        min_interval_days: stored.min,
        max_interval_days: stored.max,
        confidence: "medium",
        reason: stored.reason ?? "",
        source: "ai",
      });
    } else {
      void fetchAiRecommendation(r);
    }
  };

  const fetchAiRecommendation = async (r: PlantWithSchedule) => {
    setAiLoading(true);
    setAiRec(null);
    try {
      const logs = await wateringService.getLogs(r.plant.id);
      const resp = await aiRouter.recommendWatering(
        {
          name: r.plant.name ?? "Orchid",
          species: r.plant.species ?? undefined,
          variety: r.plant.variety ?? undefined,
          genus: r.plant.genus ?? undefined,
          health_status: r.plant.health_status ?? "unknown",
          health_score: r.plant.health_score ?? undefined,
          notes: r.plant.notes ?? undefined,
          watering_history: logs.map((l) => ({ date: l.watered_at })),
        },
        { minIntervalDays: r.base.min, maxIntervalDays: r.base.max }
      );
      if (resp?.data) {
        setAiRec({
          recommended_interval_days: resp.data.recommended_interval_days,
          min_interval_days: resp.data.min_interval_days,
          max_interval_days: resp.data.max_interval_days,
          confidence: resp.data.confidence ?? "low",
          reason: resp.data.reason,
          source: "ai",
        });
        setIntervalDays(resp.data.recommended_interval_days);
        setUseAi(true);
      } else {
        setUseAi(false);
      }
    } catch (e) {
      console.warn("[WateringPage] AI rec failed", e);
      setUseAi(false);
    } finally {
      setAiLoading(false);
    }
  };

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const minutes = expectedMinutes();
      if (useAi && aiRec) {
        const stored = wateringService.storeRecommendation({
          recommended_interval_days: intervalDays,
          min_interval_days: aiRec.min_interval_days,
          max_interval_days: aiRec.max_interval_days,
          reason: aiRec.reason,
        });
        await wateringService.upsertSchedule({
          plant_id: editing.plant.id,
          interval_days: intervalDays,
          min_interval_days: aiRec.min_interval_days,
          max_interval_days: aiRec.max_interval_days,
          source: "ai",
          ai_recommendation: stored,
          reminder_enabled: reminderEnabled,
          reminder_time: reminderTime,
          next_watering_at: wateringService.computeNextWatering({
            from: editing.schedule?.last_watered_at,
            intervalDays,
            reminderTime,
          }),
          notes,
        });
      } else {
        await wateringService.upsertSchedule({
          plant_id: editing.plant.id,
          interval_days: intervalDays,
          min_interval_days: editing.base.min,
          max_interval_days: editing.base.max,
          source: "user",
          ai_recommendation: null,
          reminder_enabled: reminderEnabled,
          reminder_time: reminderTime,
          next_watering_at: wateringService.computeNextWatering({
            from: editing.schedule?.last_watered_at,
            intervalDays,
            reminderTime,
          }),
          notes,
        });
      }
      setEditing(null);
      await load();
    } catch (e) {
      console.warn("[WateringPage] save error", e);
      alert(t("watering.saveError"));
    } finally {
      setSaving(false);
    }
  };

  function expectedMinutes() {
    const [h, m] = reminderTime.split(":").map(Number);
    return h * 60 + m;
  }

  const recordWatering = async (r: PlantWithSchedule) => {
    setWaterLoadingId(r.plant.id);
    try {
      await wateringService.recordWatering({ plantId: r.plant.id, notes: "" });
      await load();
    } catch (e) {
      console.warn("[WateringPage] record error", e);
      alert(t("watering.recordError"));
    } finally {
      setWaterLoadingId(null);
    }
  };

  const openHistory = async (r: PlantWithSchedule) => {
    setHistoryTarget(r);
    setHistory([]);
    const logs = await wateringService.getLogs(r.plant.id);
    setHistory(logs);
  };

  const dashboard = useMemo(() => wateringService.buildDashboard(visibleRows.map((r) => r.schedule).filter((s): s is WateringScheduleRow => !!s)), [visibleRows]);
  const averageInterval = useMemo(() => wateringService.averageInterval(history), [history]);


  const statusMeta: Record<WateringStatus, { label: string; cls: string; icon: React.ReactNode }> = {
    OVERDUE: { label: t("watering.overdue"), cls: "border-red-200 bg-red-50 text-red-600 dark:bg-red-950/40 dark:border-red-900", icon: <AlertTriangle className="w-4 h-4" /> },
    TODAY: { label: t("watering.today"), cls: "border-amber-200 bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:border-amber-900", icon: <Clock className="w-4 h-4" /> },
    TOMORROW: { label: t("watering.tomorrow"), cls: "border-cyan-200 bg-cyan-50 text-cyan-600 dark:bg-cyan-950/40 dark:border-cyan-900", icon: <CalendarClock className="w-4 h-4" /> },
    UPCOMING: { label: t("watering.upcoming"), cls: "border-slate-200 bg-slate-50 text-slate-500 dark:bg-slate-800/50 dark:border-slate-700", icon: <CheckCircle2 className="w-4 h-4" /> },
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-white to-orchia-soft dark:from-slate-950 dark:to-slate-900">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate(activePlantId ? "/watering" : "/")} aria-label={t("common.back")}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-extrabold text-orchia-violet dark:text-white">
                {WATERING_EMOJI} {t("watering.title")}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("watering.subtitle")}</p>
            </div>
          </div>
          <Button onClick={() => load()} variant="outline" className="rounded-xl text-xs font-semibold">
            {t("common.retry")}
          </Button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-28 w-full rounded-3xl" />
            ))}
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="p-10 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
            {t("watering.noPlants")}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {STATUS_ORDER.map((s) => (
                <div key={s} className={`p-4 rounded-2xl border flex items-center justify-between ${statusMeta[s].cls}`}>
                  <div>
                    <div className="text-xs font-medium">{statusMeta[s].label}</div>
                    <div className="text-2xl font-extrabold">{dashboard.counts[s]}</div>
                  </div>
                  {statusMeta[s].icon}
                </div>
              ))}
            </div>


            <div className="space-y-4">
              {visibleRows.map((r) => {
                const st = wateringService.statusFor(r.schedule?.next_watering_at ?? null);
                const meta = statusMeta[st];
                return (
                  <div key={r.plant.id} className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-orchia-card space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {r.plant.cover_image_url ? (
                          <img src={r.plant.cover_image_url} alt={r.plant.name ?? ""} className="w-12 h-12 rounded-2xl object-cover border" />
                        ) : (
                          <div className="w-12 h-12 rounded-2xl bg-orchia-soft flex items-center justify-center text-lg">🌱</div>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-orchia-violet dark:text-white">{r.plant.name || t("watering.unnamed")}</h3>
                            <Badge variant="outline" className={`text-[10px] ${meta.cls}`}>{meta.label}</Badge>
                          </div>
                          <p className="text-xs text-slate-500 italic">{r.plant.species || "Orchid"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Button size="sm" className="orchia-gradient-btn rounded-xl text-xs font-semibold" onClick={() => recordWatering(r)} disabled={waterLoadingId === r.plant.id}>
                          {waterLoadingId === r.plant.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Droplet className="w-3.5 h-3.5" />}
                          {t("watering.water")}
                        </Button>
                        <Button size="sm" variant="outline" className="rounded-xl text-xs font-semibold" onClick={() => openEdit(r)}>
                          <PencilLine className="w-3.5 h-3.5 mr-1.5" /> {t("watering.editSchedule")}
                        </Button>
                        <Button size="sm" variant="ghost" className="rounded-xl text-xs font-semibold" onClick={() => openHistory(r)}>
                          <History className="w-3.5 h-3.5 mr-1.5" /> {t("watering.history")}
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                      <div>
                        <div className="text-[11px] text-slate-400">{t("watering.aiRecommend")}</div>
                        <div className="font-semibold">{r.base.min}–{r.base.max} {t("watering.days")}</div>
                        {!r.base.known && <div className="text-[10px] text-slate-400">{t("watering.baseNote")}</div>}
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">{t("watering.yourSchedule")}</div>
                        <div className="font-semibold">{r.schedule?.interval_days ? `${r.schedule.interval_days} ${t("watering.days")}` : "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">{t("watering.nextWatering")}</div>
                        <div className="font-semibold">{formatDay(r.schedule?.next_watering_at ?? null, language)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">{t("watering.reminder")}</div>
                        <div className={`font-semibold ${r.schedule?.reminder_enabled ? "" : "text-slate-400"}`}>
                          {r.schedule?.reminder_enabled ? `🔔 ${t("watering.reminderOn")}` : `🔕 ${t("watering.reminderOff")}`}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

      {/* ============ Schedule editor sheet ============ */}
      <Sheet open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <SheetContent className="sm:max-w-md overflow-y-auto">
          {editing && (
            <>
              <SheetHeader>
                <SheetTitle>{WATERING_EMOJI} {t("watering.title")}</SheetTitle>
                <SheetDescription>
                  {editing.plant.name || t("watering.unnamed")} · {editing.plant.species || "Orchid"}
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-5 py-4">
                {/* AI recommendation */}
                <div className="p-4 rounded-2xl bg-orchia-soft/50 border border-slate-200/80 dark:border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-orchia-violet dark:text-white">
                    <Sparkles className="w-4 h-4 text-orchia-pink" /> {t("watering.aiRecommended")}
                  </div>
                  {aiLoading ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t("watering.aiThinking")}
                    </div>
                  ) : aiRec ? (
                    <>
                      <div className="text-sm font-semibold">
                        {aiRec.recommended_interval_days} {t("watering.days")}
                        <span className="text-xs font-normal text-slate-400"> ({aiRec.min_interval_days}–{aiRec.max_interval_days} {t("watering.days")})</span>
                      </div>
                      {aiRec.reason && <p className="text-xs text-slate-500">{aiRec.reason}</p>}
                      <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={() => fetchAiRecommendation(editing)}>
                        <Sparkles className="w-3 h-3 mr-1" /> {t("watering.refreshAi")}
                      </Button>
                    </>
                  ) : (
                    <div className="text-xs text-slate-500">
                      {t("watering.aiFallback")} <Badge variant="outline" className="text-[10px]">{editing.base.min}–{editing.base.max} {t("watering.days")}</Badge>
                    </div>
                  )}
                </div>

                {/* Use AI toggle */}
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold">{t("watering.useAi")}</div>
                    <div className="text-xs text-slate-400">{t("watering.useAiDesc")}</div>
                  </div>
                  <Switch checked={useAi} onCheckedChange={setUseAi} />
                </div>

                {/* Interval */}
                <div>
                  <label className="text-sm font-semibold">{t("watering.intervalLabel")}</label>
                  <div className="mt-1 flex items-center gap-3">
                    <Input
                      type="number"
                      min={1}
                      max={60}
                      value={intervalDays}
                      onChange={(e) => setIntervalDays(Number(e.target.value))}
                      className="w-24"
                    />
                    <span className="text-sm text-slate-500">{t("watering.days")}</span>
                  </div>
                </div>

                {/* Reminder */}
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold">{t("watering.reminder")}</div>
                    <div className="text-xs text-slate-400">{t("watering.reminderDesc")}</div>
                  </div>
                  <Switch checked={reminderEnabled} onCheckedChange={setReminderEnabled} />
                </div>
                {reminderEnabled && (
                  <div>
                    <label className="text-sm font-semibold">{t("watering.time")}</label>
                    <Input type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} className="mt-1 w-32" />
                  </div>
                )}

                {/* Notes */}
                <div>
                  <label className="text-sm font-semibold">{t("watering.notes")}</label>
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" rows={3} />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Button className="orchia-gradient-btn rounded-xl flex-1" onClick={save} disabled={saving || useAi === false}>
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    {t("common.save")}
                  </Button>
                  <Button variant="outline" className="rounded-xl" onClick={() => setEditing(null)}>
                    {t("common.cancel")}
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
{/* ============ History sheet ============ */}
      <Sheet open={!!historyTarget} onOpenChange={(o) => { if (!o) setHistoryTarget(null); }}>
        <SheetContent className="sm:max-w-md overflow-y-auto">
          {historyTarget && (
            <>
              <SheetHeader>
                <SheetTitle>{t("watering.history")}</SheetTitle>
                <SheetDescription>
                  {historyTarget.plant.name || t("watering.unnamed")}
                  {averageInterval !== null && (
                    <span className="ml-2 text-xs">
                      · {t("watering.avgInterval")}: <strong>{averageInterval}</strong> {t("watering.days")}
                    </span>
                  )}
                </SheetDescription>
              </SheetHeader>

              <div className="py-4 space-y-3">
                {history.length === 0 ? (
                  <div className="text-sm text-slate-400 p-6 text-center border border-dashed rounded-2xl">
                    {t("watering.noHistory")}
                  </div>
                ) : (
                  history.map((log) => (
                    <div key={log.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-sm space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{new Date(log.watered_at).toLocaleDateString(language === "ru" ? "ru-RU" : "en-US", { day: "numeric", month: "long", year: "numeric" })}</span>
                        {log.interval_before_days ? <Badge variant="outline" className="text-[10px]">{log.interval_before_days} {t("watering.days")}</Badge> : null}
                      </div>
                      {log.ai_recommended_interval_days && (
                        <div className="text-xs text-slate-500">{t("watering.aiRecommended")}: {log.ai_recommended_interval_days} {t("watering.days")}</div>
                      )}
                      {log.notes && <div className="text-xs text-slate-400">{log.notes}</div>}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      </div>
    </div>
  );
}


