import React, { useState } from 'react';
import { useTranslation } from '@/i18n';
import { aiRouter } from '@/services/ai/aiRouter';
import { DiagnosticResult, AIProviderType } from '@/services/ai/types';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Sparkles, 
  RefreshCw, 
  CheckCircle2, 
  XCircle, 
  Camera, 
  ArrowLeft,
  Server,
  KeyRound,
} from 'lucide-react';

export default function AdminDiagnostics() {
  const { t } = useTranslation();
  const [providerMode, setProviderMode] = useState<AIProviderType>('auto');
  const [testingText, setTestingText] = useState(false);
  const [testingVision, setTestingVision] = useState(false);

  const [geminiResult, setGeminiResult] = useState<DiagnosticResult | null>(null);
  const [visionResult, setVisionResult] = useState<DiagnosticResult | null>(null);

  const handleTestGemini = async () => {
    setTestingText(true);
    const toastId = showLoading(t('admin.runTextTest') + '...');
    try {
      const res = await aiRouter.testGemini();
      setGeminiResult(res);
      dismissToast(toastId);
      if (res.success) {
        showSuccess(`${t('admin.pass')} (${res.latency_ms}ms)`);
      } else {
        showError(`${res.error?.message || 'Check GEMINI_API_KEY'}`);
      }
    } catch (err: unknown) {
      dismissToast(toastId);
      showError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setTestingText(false);
    }
  };

  const handleTestVision = async () => {
    setTestingVision(true);
    const toastId = showLoading(t('admin.runVisionTest') + '...');
    try {
      const res = await aiRouter.testGeminiVision();
      setVisionResult(res);
      dismissToast(toastId);
      if (res.success) {
        showSuccess(`${t('admin.visionPass')} (${res.latency_ms}ms)`);
      } else {
        showError(`${res.error?.message || 'Vision failed'}`);
      }
    } catch (err: unknown) {
      dismissToast(toastId);
      showError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setTestingVision(false);
    }
  };

  return (
    <div className="min-h-screen orchia-botanical-space text-slate-100 p-4 md:p-8 font-mono">
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <Link to="/" className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300">
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <h1 className="text-xl font-bold text-emerald-400 flex items-center gap-2">
                <Server className="w-5 h-5" /> {t('admin.title')}
              </h1>
            </div>
            <p className="text-xs text-slate-400 pl-11">
              {t('admin.subtitle')}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <div className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-xl text-xs border border-slate-800">
              {(['auto', 'gemini', 'mock'] as AIProviderType[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => {
                    setProviderMode(mode);
                    aiRouter.setPreference(mode);
                    showSuccess(t('admin.modeChanged', { mode: mode.toUpperCase() }));
                  }}
                  className={`px-3 py-1.5 rounded-lg capitalize font-medium transition-all ${
                    providerMode === mode
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Security & Config Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1">
            <div className="text-slate-400 flex items-center gap-1.5 font-semibold">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" /> {t('admin.auth')}
            </div>
            <div className="text-emerald-300 font-medium">{t('admin.authDesc')}</div>
          </div>
          <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1">
            <div className="text-slate-400 flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" /> {t('admin.activeModel')}
            </div>
            <div className="text-cyan-300 font-medium">{t('admin.activeModelDesc')}</div>
          </div>
        </div>

        {/* Diagnostic Testing Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* Card 1: Text Test */}
          <Card className="bg-slate-900 border-slate-800 rounded-2xl text-slate-100">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  {t('admin.textTestTitle')}
                </CardTitle>
                <Badge variant="secondary" className="bg-slate-800 text-emerald-300 text-[10px]">
                  {t('admin.apiKeyBadge')}
                </Badge>
              </div>
              <CardDescription className="text-xs text-slate-400">
                {t('admin.textTestDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                size="sm"
                onClick={handleTestGemini}
                disabled={testingText}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs"
              >
                {testingText ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-2" /> : <Sparkles className="h-3.5 w-3.5 mr-2" />}
                {t('admin.runTextTest')}
              </Button>

              {geminiResult && (
                <div className={`p-3 rounded-xl text-xs space-y-1 font-mono ${
                  geminiResult.success ? 'bg-emerald-950/40 text-emerald-200 border border-emerald-500/30' : 'bg-red-950/40 text-red-200 border border-red-500/30'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {geminiResult.success ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
                    {geminiResult.success ? t('admin.pass') : t('admin.fail')}
                  </div>
                  <div>{geminiResult.model}</div>
                  {geminiResult.latency_ms && <div>{t('admin.latency', { ms: geminiResult.latency_ms })}</div>}
                  {geminiResult.text && <div>{t('admin.output', { text: geminiResult.text })}</div>}
                  {geminiResult.error && (
                    <div className="text-red-300 text-[11px] mt-1 break-all">
                      [{geminiResult.error.code}] {geminiResult.error.message}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card 2: Vision Test */}
          <Card className="bg-slate-900 border-slate-800 rounded-2xl text-slate-100">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Camera className="h-4 w-4 text-cyan-400" />
                  {t('admin.visionTestTitle')}
                </CardTitle>
                <Badge variant="secondary" className="bg-slate-800 text-cyan-300 text-[10px]">
                  {t('admin.multimodalBadge')}
                </Badge>
              </div>
              <CardDescription className="text-xs text-slate-400">
                {t('admin.visionTestDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                size="sm"
                onClick={handleTestVision}
                disabled={testingVision}
                variant="outline"
                className="w-full border-slate-700 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-xl text-xs"
              >
                {testingVision ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-2" /> : <Camera className="h-3.5 w-3.5 mr-2" />}
                {t('admin.runVisionTest')}
              </Button>

              {visionResult && (
                <div className={`p-3 rounded-xl text-xs space-y-1 font-mono ${
                  visionResult.success ? 'bg-cyan-950/40 text-cyan-200 border border-cyan-500/30' : 'bg-red-950/40 text-red-200 border border-red-500/30'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {visionResult.success ? <CheckCircle2 className="h-4 w-4 text-cyan-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
                    {visionResult.success ? t('admin.visionPass') : t('admin.visionFail')}
                  </div>
                  <div>{visionResult.model}</div>
                  {visionResult.text && <div>{t('admin.output', { text: visionResult.text })}</div>}
                  {visionResult.error && (
                    <div className="text-red-300 text-[11px] mt-1 break-all">
                      [{visionResult.error.code}] {visionResult.error.message}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

        </div>

      </div>
    </div>
  );
}