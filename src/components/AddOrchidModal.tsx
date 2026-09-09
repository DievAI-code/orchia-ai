import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import type { OrchidPlant } from '@/components/OrchidCard';
import { Camera, Upload, X, Sparkles, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { compressImageFile } from '@/utils/image';

interface IdentifyResult {
  genus: string;
  species: string;
  confidence: number;
}

interface AddOrchidModalProps {
  onCancel: () => void;
  onIdentify: (imageUrl: string) => Promise<IdentifyResult | null>;
  onAdd: (plant: Partial<OrchidPlant>) => void;
}

export const AddOrchidModal: React.FC<AddOrchidModalProps> = ({ onCancel, onIdentify, onAdd }) => {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [image, setImage] = useState<string | null>(null);
  const [identifying, setIdentifying] = useState(false);
  const [aiResult, setAiResult] = useState<IdentifyResult | null>(null);

  const [name, setName] = useState('');
  const [species, setSpecies] = useState('');
  const [acquired, setAcquired] = useState('');
  const [location, setLocation] = useState('');
  const [potSize, setPotSize] = useState('');
  const [substrate, setSubstrate] = useState('');
  const [notes, setNotes] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const readFile = useCallback(
    async (file: File) => {
      // Downscale + compress before AI identification (smaller payload, faster request).
      const url = await compressImageFile(file);
      setImage(url);
      if (aiResult) setAiResult(null);
      // Run existing AI identification pipeline if the image is a data URL
      if (url.startsWith('data:image')) {
        setIdentifying(true);
        try {
          const res = await onIdentify(url);
          if (res) {
            setAiResult(res);
            setSpecies(res.genus && res.species ? `${res.genus} ${res.species}` : res.species);
          }
        } finally {
          setIdentifying(false);
        }
      }
      setStep(2);
    },
    [aiResult, onIdentify]
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) readFile(f);
  };

  const goNext = () => {
    if (step === 3) {
      onAdd({
        name: name || species || 'Orchid',
        species: species || 'Orchid',
        cover_image: image || undefined,
        health_score: aiResult ? Math.round(aiResult.confidence * 100) : 85,
        health_status: 'healthy',
        bloom_status: 'resting',
      } as Partial<OrchidPlant>);
      return;
    }
    setStep((s) => s + 1);
  };

  const canGoNext = step === 1 ? !!image : true;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('collection.addOrchid')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="orch-glass rounded-t-3xl sm:rounded-3xl w-full max-w-lg sm:max-h-[92vh] overflow-hidden flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2 text-white">
            <Sparkles className="w-5 h-5 text-orchia-purple" />
            <span className="font-bold">{t('collection.addOrchid')}</span>
          </div>
          <button type="button" onClick={onCancel} aria-label={t('common.cancel')} className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="flex items-center gap-2 px-6 py-3">
          {[t('add.step1'), t('add.step2'), t('add.step3')].map((label, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className={`flex items-center gap-1.5 text-xs font-semibold ${step === i + 1 ? 'text-white' : step > i + 1 ? 'text-emerald-300' : 'text-slate-500'}`}>
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${step > i + 1 ? 'bg-emerald-400 text-black' : step === i + 1 ? 'bg-orchia-purple text-white' : 'bg-white/10 text-slate-400'}`}>
                  {step > i + 1 ? <Check className="w-3 h-3" /> : i + 1}
                </span>
                <span className="hidden sm:inline">{label}</span>
              </div>
              {i < 2 && <span className="w-6 h-px bg-white/10" />}
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto flex-1">
          {step === 1 && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h3 className="text-lg font-bold text-white">{t('add.step1')}</h3>
                <p className="text-xs text-slate-400">{t('add.step1Desc')}</p>
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                className="relative rounded-2xl border-2 border-dashed border-orchia-purple/40 hover:border-orchia-purple/70 transition-colors bg-black/20 overflow-hidden"
              >
                {image ? (
                  <div className="relative h-60">
                    <img src={image} alt={t('add.step1')} className="w-full h-full object-cover" />
                    <button type="button" onClick={() => setImage(null)} className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="min-h-[180px] flex flex-col items-center justify-center gap-2 text-center px-6 py-8">
                    <Camera className="w-8 h-8 text-orchia-purple" />
                    <p className="text-sm font-medium text-white">{t('add.dragDrop')}</p>
                    <p className="text-xs text-slate-400">{t('add.or')}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center justify-center gap-2 h-11 rounded-2xl bg-orchia-purple/90 hover:bg-orchia-purple text-white text-sm font-semibold transition-colors">
                  <Upload className="w-4 h-4" /> {t('add.upload')}
                </button>
                <button type="button" onClick={() => cameraRef.current?.click()} className="flex items-center justify-center gap-2 h-11 rounded-2xl border border-white/15 text-slate-200 hover:bg-white/5 text-sm font-semibold transition-colors">
                  <Camera className="w-4 h-4" /> {t('add.takePhoto')}
                </button>
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} />
              <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} />

              {identifying && (
                <div className="flex items-center justify-center gap-2 text-xs text-orchia-purple">
                  <Sparkles className="w-4 h-4 animate-pulse" /> {t('chat.thinking')}
                </div>
              )}
              {aiResult && (
                <div className="flex items-center justify-center gap-2 text-xs text-emerald-300 text-center">
                  <Check className="w-4 h-4" />
                  {t('add.aiDetected')}: {aiResult.genus} {aiResult.species} ·{' '}
                  {t('doctor.confidence', { percent: (aiResult.confidence * 100).toFixed(0) })}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h3 className="text-lg font-bold text-white">{t('add.step2')}</h3>
                <p className="text-xs text-slate-400">{t('add.step2Desc')}</p>
              </div>
              <Field label={t('add.name')}>
                <input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-11 rounded-xl bg-black/30 border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-orchia-purple/60" />
              </Field>
              <Field label={t('add.species')}>
                <input value={species} onChange={(e) => setSpecies(e.target.value)} className="w-full h-11 rounded-xl bg-black/30 border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-orchia-purple/60" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('add.acquired')}>
                  <input type="date" value={acquired} onChange={(e) => setAcquired(e.target.value)} className="w-full h-11 rounded-xl bg-black/30 border border-white/10 px-3 text-sm text-white focus:outline-none" />
                </Field>
                <Field label={t('add.location')}>
                  <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t('add.localization')} className="w-full h-11 rounded-xl bg-black/30 border border-white/10 px-3 text-sm text-white focus:outline-none" />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('add.potSize')}>
                  <input value={potSize} onChange={(e) => setPotSize(e.target.value)} className="w-full h-11 rounded-xl bg-black/30 border border-white/10 px-3 text-sm text-white focus:outline-none" />
                </Field>
                <Field label={t('add.substrate')}>
                  <input value={substrate} onChange={(e) => setSubstrate(e.target.value)} className="w-full h-11 rounded-xl bg-black/30 border border-white/10 px-3 text-sm text-white focus:outline-none" />
                </Field>
              </div>
              <Field label={t('add.notes')}>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-sm text-white focus:outline-none resize-none" />
              </Field>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="text-center space-y-1">
                <h3 className="text-lg font-bold text-white">{t('add.step3')}</h3>
                <p className="text-xs text-slate-400">{t('add.step3Desc')}</p>
              </div>
              <div className="orch-glass rounded-2xl overflow-hidden">
                {image ? (
                  <img src={image} alt={name} className="w-full h-48 object-cover" />
                ) : (
                  <div className="w-full h-48 flex items-center justify-center text-6xl bg-black/30">🌱</div>
                )}
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">
                      {t('add.name')}: <strong className="text-white">{name || t('profile.name')}</strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">
                      {t('add.species')}: <strong className="text-white">{species}</strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">{t('add.initialHealth')}:</span>
                    <span className="text-emerald-300 font-semibold">{aiResult ? Math.round(aiResult.confidence * 100) : 85} / 100</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">{t('add.careProfile')}:</span>
                    <span className="text-orchia-purple font-semibold">{t('app.name')}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-white/10">
          {step > 1 ? (
            <button type="button" onClick={() => setStep((s) => s - 1)} className="flex items-center gap-1.5 h-11 px-4 rounded-2xl border border-white/15 text-slate-200 hover:bg-white/5 text-sm font-semibold">
              <ChevronLeft className="w-4 h-4" /> {t('common.back')}
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={goNext}
            disabled={!canGoNext}
            className="flex items-center gap-2 h-11 px-6 rounded-2xl bg-orchia-purple hover:bg-orchia-pink text-white text-sm font-bold transition-colors disabled:opacity-50"
          >
            {step === 3 ? t('add.toCollection') : t('common.continue')}
            {step < 3 && <ChevronRight className="w-4 h-4" />}
            {step === 3 && <Check className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">{label}</span>
      {children}
    </label>
  );
}

