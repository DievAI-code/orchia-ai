import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { aiRouter } from '@/services/ai/aiRouter';
import { Camera, Upload, Sparkles, Check, ChevronRight, ChevronLeft, ImagePlus } from 'lucide-react';
import { compressImageFile } from '@/utils/image';

export interface NewPlantData {
  name: string;
  species: string;
  variety?: string;
  health_score: number;
  health_status: 'healthy' | 'attention' | 'critical';
  bloom_status: 'blooming' | 'budding' | 'resting' | 'unknown' | 'not_blooming';
  acquired_at?: string;
  location?: string;
  notes?: string;
  cover_image_url?: string;
  substrate?: string;
}

interface AddOrchidWizardProps {
  onSave: (data: NewPlantData) => Promise<boolean>;
  onCancel: () => void;
}

export const AddOrchidWizard: React.FC<AddOrchidWizardProps> = ({ onSave, onCancel }) => {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [imageBase64, setImageBase64] = useState('');
  const [preview, setPreview] = useState('');
  const [identifying, setIdentifying] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    name: '',
    species: '',
    variety: '',
    acquired_at: '',
    location: '',
    pot_size: '',
    substrate: '',
    notes: '',
  });

  const toBase64 = useCallback(async (file: File): Promise<string> => {
    // Downscale + compress before AI identification (smaller payload, faster request).
    return compressImageFile(file);
  }, []);

  const handleFile = useCallback(
    async (file: File) => {
      if (!file || !file.type.startsWith('image/')) return;
      const base64 = await toBase64(file);
      setImageBase64(base64);
      setPreview(URL.createObjectURL(file));
      setIdentifying(true);
      try {
        const mime = file.type || 'image/jpeg';
        const res = await aiRouter.identifyOrchid(base64, mime);
        if (res.data) {
          setForm((f) => ({
            ...f,
            species: res.data.species || f.species,
            variety: res.data.hybrid || f.variety,
            name: res.data.genus ? `${res.data.genus} ${res.data.species || ''}`.trim() : f.name,
          }));
        }
      } catch (e) {
        console.warn('[ORCHIA AddOrchid] identification failed, continuing with manual entry:', e);
      } finally {
        setIdentifying(false);
      }
    },
    [toBase64]
  );

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const handleTakePhoto = () => {
    cameraRef.current?.click();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const canContinue =
    step === 1 ? !!imageBase64 : step === 2 ? form.name.trim().length > 0 && form.species.trim().length > 0 : true;

  const submit = async () => {
    const ok = await onSave({
      name: form.name,
      species: form.species,
      variety: form.variety || undefined,
      health_score: 85,
      health_status: 'healthy',
      bloom_status: 'budding',
      acquired_at: form.acquired_at || undefined,
      location: form.location || undefined,
      notes: form.notes || undefined,
      substrate: form.substrate || undefined,
      cover_image_url: preview || undefined,
    });
    if (!ok) return;
    onCancel();
  };

  return (
    <div className="orch-glass rounded-3xl p-6 sm:p-8 max-w-2xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={`h-1.5 flex-1 rounded-full transition-colors ${step >= s ? 'bg-gradient-to-r from-orchia-purple to-emerald-400' : 'bg-white/10'}`}
          />
        ))}
      </div>

      {identifying && (
        <div className="mb-4 flex items-center gap-2 text-sm text-emerald-300">
          <Sparkles className="w-4 h-4 animate-pulse" /> <span>{t('doctor.analyzing')}…</span>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-5">
          <div>
            <h2 className="text-2xl font-bold text-white">{t('add.step1')}</h2>
            <p className="text-sm text-slate-400">{t('add.step1Desc')}</p>
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleUpload} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleUpload} />
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="relative rounded-3xl border-2 border-dashed border-white/15 hover:border-orchia-purple/50 transition-colors p-6 min-h-[250px] flex flex-col items-center justify-center text-center bg-black/20 overflow-hidden"
          >
            {preview && <img src={preview} alt="orchid preview" className="absolute inset-0 w-full h-full object-cover opacity-90" />}
            <div className="relative z-10 space-y-3 w-full max-w-sm">
              {preview && (
                <div className="flex justify-center">
                  <Badge variant="outline" className="bg-black/50 border-emerald-400/40 text-emerald-200 text-xs">
                    <Check className="w-3 h-3 mr-1" /> {t('add.aiDetected')}
                  </Badge>
                </div>
              )}
              {!preview && (
                <div className="flex flex-col items-center">
                  <ImagePlus className="w-12 h-12 text-slate-500 mb-3" />
                  <p className="text-sm text-slate-300">{t('add.dragDrop')}</p>
                </div>
              )}
              <div className={`flex flex-wrap justify-center gap-3 ${preview ? '' : 'mt-2'}`}>
                <Button variant="glass" size="sm" onClick={handleTakePhoto} className="flex items-center gap-2">
                  <Camera className="w-4 h-4" /> {t('add.takePhoto')}
                </Button>
                <Button variant="glass" size="sm" onClick={() => fileRef.current?.click()} className="flex items-center gap-2">
                  <Upload className="w-4 h-4" /> {t('add.upload')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2 — Plant info */}
      {step === 2 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-2xl font-bold text-white">{t('add.step2')}</h2>
            <p className="text-sm text-slate-400">{t('add.step2Desc')}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t('add.name')}>
              <input
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orchia-purple/50"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Luna"
              />
            </Field>
            <Field label={t('add.species')}>
              <input
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orchia-purple/50"
                value={form.species}
                onChange={(e) => setForm({ ...form, species: e.target.value })}
                placeholder="Phalaenopsis amabilis"
              />
            </Field>
            <Field label={t('add.acquired')}>
              <input
                type="date"
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orchia-purple/50 [color-scheme:dark]"
                value={form.acquired_at}
                onChange={(e) => setForm({ ...form, acquired_at: e.target.value })}
              />
            </Field>
            <Field label={t('add.location')}>
              <input
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orchia-purple/50"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder={t('add.localization')}
              />
            </Field>
            <Field label={t('add.potSize')}>
              <input
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orchia-purple/50"
                value={form.pot_size}
                onChange={(e) => setForm({ ...form, pot_size: e.target.value })}
                placeholder="Ø 12 cm"
              />
            </Field>
            <Field label={t('add.substrate')}>
              <input
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orchia-purple/50"
                value={form.substrate}
                onChange={(e) => setForm({ ...form, substrate: e.target.value })}
                placeholder="Bark"
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t('add.notes')}>
                <textarea
                  rows={3}
                  className="w-full bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orchia-purple/50 resize-none"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </Field>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3 — Confirmation */}
      {step === 3 && (
        <div className="space-y-5">
          <div>
            <h2 className="text-2xl font-bold text-white">{t('add.step3')}</h2>
            <p className="text-sm text-slate-400">{t('add.step3Desc')}</p>
          </div>
          <div className="flex items-center gap-4 rounded-2xl bg-white/5 border border-white/10 p-4">
            {preview ? (
              <img src={preview} alt={form.name} className="w-20 h-20 rounded-2xl object-cover" />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#7c3aed]/25 to-[#10b981]/15 flex items-center justify-center text-3xl">🌱</div>
            )}
            <div className="space-y-0.5 min-w-0">
              <div className="text-lg font-bold text-white">{form.name}</div>
              <div className="text-sm text-emerald-300 italic truncate">{form.species}</div>
              {form.location && <div className="text-xs text-slate-400">{t('add.location')}: {form.location}</div>}
            </div>
          </div>
          <HealthPill score={85} label={t('add.initialHealth')} />
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-sm text-slate-300">
            {t('add.careProfile')}: {form.substrate ? `${form.substrate} · ` : ''}{form.pot_size ? `${form.pot_size} · ` : ''}{t('app.name')}
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-end gap-3 pt-6">
        {step > 1 && (
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} className="flex items-center gap-1.5">
            <ChevronLeft className="w-4 h-4" /> {t('common.back')}
          </Button>
        )}
        {step < 3 ? (
          <Button variant="glass" disabled={!canContinue || identifying} onClick={() => setStep((s) => s + 1)} className="flex items-center gap-1.5">
            {t('common.next')} <ChevronRight className="w-4 h-4" />
          </Button>
        ) : (
          <Button variant="glass" disabled={!canContinue} onClick={submit} className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> {t('add.toCollection')}
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel} className="text-xs text-slate-400">
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  );
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-slate-400">{label}</span>
      {children}
    </label>
  );
}

function HealthPill({ score, label }: { score: number; label: string }) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
      <span className="text-sm text-slate-400">{label}</span>
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_currentColor]" />
        <span className="text-base font-bold text-emerald-300">{score} / 100</span>
      </div>
    </div>
  );
}

