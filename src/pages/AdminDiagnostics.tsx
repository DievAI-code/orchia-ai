import React, { useState } from 'react';
import { aiRouter } from '@/services/ai/aiRouter';
import { DiagnosticResult, AIProviderType } from '@/services/ai/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Sparkles, 
  RefreshCw, 
  CheckCircle2, 
  XCircle, 
  Camera, 
  Cpu, 
  AlertTriangle, 
  ArrowLeft,
  Server,
  KeyRound
} from 'lucide-react';

export default function AdminDiagnostics() {
  const [providerMode, setProviderMode] = useState<AIProviderType>('auto');
  const [testingText, setTestingText] = useState(false);
  const [testingVision, setTestingVision] = useState(false);
  const [testingOllama, setTestingOllama] = useState(false);

  const [geminiResult, setGeminiResult] = useState<DiagnosticResult | null>(null);
  const [visionResult, setVisionResult] = useState<DiagnosticResult | null>(null);
  const [ollamaResult, setOllamaResult] = useState<DiagnosticResult | null>(null);

  const handleTestGemini = async () => {
    setTestingText(true);
    const toastId = showLoading('Testing Gemini Developer API (API Key Auth, non-streaming)...');
    try {
      const res = await aiRouter.testGemini();
      setGeminiResult(res);
      dismissToast(toastId);
      if (res.success) {
        showSuccess(`Gemini Test Passed! Response: ${res.text} (${res.latency_ms}ms)`);
      } else {
        showError(`Gemini error: ${res.error?.message || 'Check GEMINI_API_KEY'}`);
      }
    } catch (err: any) {
      dismissToast(toastId);
      showError(err.message || 'Gemini Test execution failed');
    } finally {
      setTestingText(false);
    }
  };

  const handleTestVision = async () => {
    setTestingVision(true);
    const toastId = showLoading('Testing Gemini Vision Multimodal input...');
    try {
      const res = await aiRouter.testGeminiVision();
      setVisionResult(res);
      dismissToast(toastId);
      if (res.success) {
        showSuccess(`Gemini Vision Passed! (${res.latency_ms}ms)`);
      } else {
        showError(`Vision error: ${res.error?.message || 'Vision failed'}`);
      }
    } catch (err: any) {
      dismissToast(toastId);
      showError(err.message || 'Vision test failed');
    } finally {
      setTestingVision(false);
    }
  };

  const handleTestOllama = async () => {
    setTestingOllama(true);
    try {
      const res = await aiRouter.testOllama();
      setOllamaResult(res);
      if (res.success) {
        showSuccess(`Ollama local instance active! (${res.latency_ms}ms)`);
      } else {
        showError(`Ollama fallback not running locally (${res.error?.message})`);
      }
    } finally {
      setTestingOllama(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8 font-mono">
      <div className="max-w-5xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <Link to="/" className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300">
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <h1 className="text-xl font-bold text-emerald-400 flex items-center gap-2">
                <Server className="w-5 h-5" /> ORCHIA AI / System Diagnostics
              </h1>
            </div>
            <p className="text-xs text-slate-400 pl-11">
              Internal AI Infrastructure Console • Route: /admin/ai-diagnostics
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 p-1.5 rounded-xl text-xs border border-slate-800">
            <span className="px-2 text-slate-400 font-medium">Provider Mode:</span>
            {(['auto', 'gemini', 'ollama', 'mock'] as AIProviderType[]).map((mode) => (
              <button
                key={mode}
                onClick={() => {
                  setProviderMode(mode);
                  aiRouter.setPreference(mode);
                  showSuccess(`Active AI mode: ${mode.toUpperCase()}`);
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

        {/* Security & Config Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1">
            <div className="text-slate-400 flex items-center gap-1.5 font-semibold">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" /> Authentication
            </div>
            <div className="text-emerald-300 font-medium">API Key Mode (GEMINI_API_KEY)</div>
            <div className="text-slate-500 text-[11px]">OAuth/ADC completely disabled</div>
          </div>
          <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1">
            <div className="text-slate-400 flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" /> Model Target
            </div>
            <div className="text-cyan-300 font-medium">gemini-2.5-flash</div>
            <div className="text-slate-500 text-[11px]">Edge proxy via Supabase</div>
          </div>
          <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1">
            <div className="text-slate-400 flex items-center gap-1.5 font-semibold">
              <Cpu className="w-3.5 h-3.5 text-indigo-400" /> Local Fallback
            </div>
            <div className="text-indigo-300 font-medium">Ollama (localhost:11434)</div>
            <div className="text-slate-500 text-[11px]">Tertiary: Deterministic Mock</div>
          </div>
        </div>

        {/* Diagnostic Testing Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          {/* Card 1: Text Test */}
          <Card className="bg-slate-900 border-slate-800 rounded-2xl text-slate-100">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Gemini Text Test
                </CardTitle>
                <Badge variant="secondary" className="bg-slate-800 text-emerald-300 text-[10px]">API Key</Badge>
              </div>
              <CardDescription className="text-xs text-slate-400">
                Non-streaming &quot;Reply with exactly ORCHIA_OK&quot;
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
                Run /api/ai/test-gemini
              </Button>

              {geminiResult && (
                <div className={`p-3 rounded-xl text-xs space-y-1 font-mono ${
                  geminiResult.success ? 'bg-emerald-950/40 text-emerald-200 border border-emerald-500/30' : 'bg-red-950/40 text-red-200 border border-red-500/30'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {geminiResult.success ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
                    {geminiResult.success ? 'PASS (ORCHIA_OK)' : 'FAIL'}
                  </div>
                  <div>Model: {geminiResult.model}</div>
                  {geminiResult.latency_ms && <div>Latency: {geminiResult.latency_ms}ms</div>}
                  {geminiResult.text && <div>Output: &quot;{geminiResult.text}&quot;</div>}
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
                  Gemini Vision Test
                </CardTitle>
                <Badge variant="secondary" className="bg-slate-800 text-cyan-300 text-[10px]">Multimodal</Badge>
              </div>
              <CardDescription className="text-xs text-slate-400">
                Base64 inline photo diagnostic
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
                Run /api/ai/test-gemini-vision
              </Button>

              {visionResult && (
                <div className={`p-3 rounded-xl text-xs space-y-1 font-mono ${
                  visionResult.success ? 'bg-cyan-950/40 text-cyan-200 border border-cyan-500/30' : 'bg-red-950/40 text-red-200 border border-red-500/30'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {visionResult.success ? <CheckCircle2 className="h-4 w-4 text-cyan-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
                    {visionResult.success ? 'VISION PASS' : 'VISION FAIL'}
                  </div>
                  <div>Model: {visionResult.model}</div>
                  {visionResult.text && <div>Response: &quot;{visionResult.text}&quot;</div>}
                  {visionResult.error && (
                    <div className="text-red-300 text-[11px] mt-1 break-all">
                      [{visionResult.error.code}] {visionResult.error.message}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card 3: Ollama Test */}
          <Card className="bg-slate-900 border-slate-800 rounded-2xl text-slate-100">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-indigo-400" />
                  Ollama Local Fallback
                </CardTitle>
                <Badge variant="secondary" className="bg-slate-800 text-indigo-300 text-[10px]">localhost:11434</Badge>
              </div>
              <CardDescription className="text-xs text-slate-400">
                Ping local LLM server
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                size="sm"
                onClick={handleTestOllama}
                disabled={testingOllama}
                variant="outline"
                className="w-full border-slate-700 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-xl text-xs"
              >
                {testingOllama ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-2" /> : <Cpu className="h-3.5 w-3.5 mr-2" />}
                Check Ollama Status
              </Button>

              {ollamaResult && (
                <div className={`p-3 rounded-xl text-xs space-y-1 font-mono ${
                  ollamaResult.success ? 'bg-indigo-950/40 text-indigo-200 border border-indigo-500/30' : 'bg-amber-950/40 text-amber-200 border border-amber-500/30'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {ollamaResult.success ? <CheckCircle2 className="h-4 w-4 text-indigo-400" /> : <AlertTriangle className="h-4 w-4 text-amber-400" />}
                    {ollamaResult.success ? 'OLLAMA ACTIVE' : 'OLLAMA STANDBY / OFFLINE'}
                  </div>
                  <div>Model: {ollamaResult.model}</div>
                  {ollamaResult.error && <div className="text-[11px] text-slate-400">{ollamaResult.error.message}</div>}
                </div>
              )}
            </CardContent>
          </Card>

        </div>

      </div>
    </div>
  );
}