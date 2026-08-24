import React, { useState } from 'react';
import { aiRouter } from '@/services/ai/aiRouter';
import { DiagnosticResult, AIProviderType, ChatMessage, OrchidIdentificationResult, OrchidAnalysisResult } from '@/services/ai/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { 
  Flower2, 
  Sparkles, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Cpu, 
  Send, 
  Camera, 
  ShieldCheck, 
  RefreshCw, 
  HeartHandshake, 
  Leaf, 
  Activity 
} from 'lucide-react';

export default function Index() {
  const [providerMode, setProviderMode] = useState<AIProviderType>('auto');
  const [testingText, setTestingText] = useState(false);
  const [testingVision, setTestingVision] = useState(false);
  const [testingOllama, setTestingOllama] = useState(false);
  
  const [geminiResult, setGeminiResult] = useState<DiagnosticResult | null>(null);
  const [visionResult, setVisionResult] = useState<DiagnosticResult | null>(null);
  const [ollamaResult, setOllamaResult] = useState<DiagnosticResult | null>(null);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Hello! I am ORCHIA AI. How can I help care for your orchids today?',
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Scan state
  const [scanImage, setScanImage] = useState<string | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanResult, setScanResult] = useState<OrchidAnalysisResult | null>(null);
  const [idResult, setIdResult] = useState<OrchidIdentificationResult | null>(null);

  const handleTestGemini = async () => {
    setTestingText(true);
    const toastId = showLoading('Testing Gemini Developer API (non-streaming)...');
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
    const toastId = showLoading('Testing Gemini Vision input...');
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

  const handleSendMessage = async () => {
    if (!inputText.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: inputText.trim(),
      timestamp: new Date().toLocaleTimeString(),
    };

    const newMsgs = [...messages, userMsg];
    setMessages(newMsgs);
    setInputText('');
    setChatLoading(true);

    try {
      const response = await aiRouter.chat(newMsgs, {
        name: 'Moth Orchid',
        species: 'Phalaenopsis amabilis',
        health_status: 'healthy',
        health_score: 90,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: response.data,
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
    } catch (err: any) {
      showError(err.message || 'Failed to get answer');
    } finally {
      setChatLoading(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setScanImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleScanSample = async () => {
    if (!scanImage) {
      showError('Please select or capture a photo first');
      return;
    }
    setScanLoading(true);
    const toastId = showLoading('Running Orchid AI Diagnostics...');
    try {
      const [analysis, ident] = await Promise.all([
        aiRouter.analyzeOrchid(scanImage),
        aiRouter.identifyOrchid(scanImage),
      ]);
      setScanResult(analysis.data);
      setIdResult(ident.data);
      dismissToast(toastId);
      showSuccess(`Analysis completed via ${analysis.provider} (${analysis.model})`);
    } catch (err: any) {
      dismissToast(toastId);
      showError(err.message || 'Analysis failed');
    } finally {
      setScanLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-500/20">
              <Flower2 className="h-8 w-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight">ORCHIA AI</h1>
                <Badge variant="outline" className="border-emerald-500/30 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40">
                  Gemini SDK 2.5
                </Badge>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Official Google Gemini Developer API (API Key Auth, No OAuth, No OpenRouter)
              </p>
            </div>
          </div>

          {/* Quick Route Status */}
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl text-xs">
            <span className="px-2 text-slate-500 font-medium">Provider:</span>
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
                    ? 'bg-white dark:bg-slate-900 shadow-sm text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Diagnostic Testing Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          {/* Card 1: Text Test */}
          <Card className="border-slate-200 dark:border-slate-800 rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  Gemini Auth & Text Test
                </CardTitle>
                <Badge variant="secondary" className="text-[10px]">Developer API</Badge>
              </div>
              <CardDescription className="text-xs">
                Non-streaming test: &quot;Reply with exactly ORCHIA_OK&quot;
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                size="sm"
                onClick={handleTestGemini}
                disabled={testingText}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
              >
                {testingText ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : <Sparkles className="h-4 w-4 mr-2" />}
                Run /api/ai/test-gemini
              </Button>

              {geminiResult && (
                <div className={`p-3 rounded-xl text-xs space-y-1 ${
                  geminiResult.success ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 border border-emerald-500/20' : 'bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200 border border-red-500/20'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {geminiResult.success ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-red-600" />}
                    {geminiResult.success ? 'PASS (ORCHIA_OK)' : 'FAIL'}
                  </div>
                  <div>Model: {geminiResult.model}</div>
                  {geminiResult.latency_ms && <div>Latency: {geminiResult.latency_ms}ms</div>}
                  {geminiResult.text && <div>Output: &quot;{geminiResult.text}&quot;</div>}
                  {geminiResult.error && (
                    <div className="text-red-700 dark:text-red-300 font-mono text-[11px] mt-1 break-all">
                      [{geminiResult.error.code}] {geminiResult.error.message}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card 2: Vision Test */}
          <Card className="border-slate-200 dark:border-slate-800 rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Camera className="h-4 w-4 text-cyan-500" />
                  Gemini Vision Test
                </CardTitle>
                <Badge variant="secondary" className="text-[10px]">Multimodal</Badge>
              </div>
              <CardDescription className="text-xs">
                Inline base64 image test with generateContent
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                size="sm"
                onClick={handleTestVision}
                disabled={testingVision}
                variant="outline"
                className="w-full border-cyan-500/30 hover:bg-cyan-50 dark:hover:bg-cyan-950/30 text-cyan-700 dark:text-cyan-300 rounded-xl"
              >
                {testingVision ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : <Camera className="h-4 w-4 mr-2" />}
                Run /api/ai/test-gemini-vision
              </Button>

              {visionResult && (
                <div className={`p-3 rounded-xl text-xs space-y-1 ${
                  visionResult.success ? 'bg-cyan-50 dark:bg-cyan-950/30 text-cyan-900 dark:text-cyan-200 border border-cyan-500/20' : 'bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200 border border-red-500/20'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {visionResult.success ? <CheckCircle2 className="h-4 w-4 text-cyan-600" /> : <XCircle className="h-4 w-4 text-red-600" />}
                    {visionResult.success ? 'VISION PASS' : 'VISION FAIL'}
                  </div>
                  <div>Model: {visionResult.model}</div>
                  {visionResult.text && <div>Response: &quot;{visionResult.text}&quot;</div>}
                  {visionResult.error && (
                    <div className="text-red-700 dark:text-red-300 font-mono text-[11px] mt-1 break-all">
                      [{visionResult.error.code}] {visionResult.error.message}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card 3: Ollama Fallback Test */}
          <Card className="border-slate-200 dark:border-slate-800 rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-indigo-500" />
                  Ollama Local Fallback
                </CardTitle>
                <Badge variant="secondary" className="text-[10px]">localhost:11434</Badge>
              </div>
              <CardDescription className="text-xs">
                Checks fallback availability if Gemini is offline
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                size="sm"
                onClick={handleTestOllama}
                disabled={testingOllama}
                variant="outline"
                className="w-full border-indigo-500/30 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 rounded-xl"
              >
                {testingOllama ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : <Cpu className="h-4 w-4 mr-2" />}
                Check Ollama Status
              </Button>

              {ollamaResult && (
                <div className={`p-3 rounded-xl text-xs space-y-1 ${
                  ollamaResult.success ? 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-200 border border-indigo-500/20' : 'bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 border border-amber-500/20'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {ollamaResult.success ? <CheckCircle2 className="h-4 w-4 text-indigo-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}
                    {ollamaResult.success ? 'OLLAMA PASS' : 'OLLAMA STANDBY / OFFLINE'}
                  </div>
                  <div>Model: {ollamaResult.model}</div>
                  {ollamaResult.error && <div className="text-[11px] text-slate-600 dark:text-slate-400">{ollamaResult.error.message}</div>}
                </div>
              )}
            </CardContent>
          </Card>

        </div>

        {/* Main Orchid Features Tabs */}
        <Tabs defaultValue="chat" className="space-y-4">
          <TabsList className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl">
            <TabsTrigger value="chat" className="rounded-lg data-[state=active]:bg-emerald-500 data-[state=active]:text-white">
              <Sparkles className="h-4 w-4 mr-2" /> Orchid Care Chat
            </TabsTrigger>
            <TabsTrigger value="scan" className="rounded-lg data-[state=active]:bg-emerald-500 data-[state=active]:text-white">
              <Camera className="h-4 w-4 mr-2" /> Vision Scan & Health Diagnosis
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Orchid AI Chat */}
          <TabsContent value="chat">
            <Card className="border-slate-200 dark:border-slate-800 rounded-2xl">
              <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-base font-semibold flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <HeartHandshake className="h-5 w-5 text-emerald-600" />
                    Interactive Orchid Expert Chat
                  </div>
                  <Badge variant="outline" className="text-xs">
                    Router: Gemini 2.5 Flash → Ollama → Mock
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                
                {/* Messages Container */}
                <div className="h-80 overflow-y-auto space-y-3 p-2">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl p-3 text-sm leading-relaxed ${
                          m.role === 'user'
                            ? 'bg-emerald-600 text-white rounded-br-none'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-none border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <p className="whitespace-pre-line">{m.content}</p>
                        <span className="text-[10px] opacity-70 block text-right mt-1">
                          {m.timestamp}
                        </span>
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-2xl text-xs flex items-center gap-2 text-slate-500">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ORCHIA AI is thinking...
                      </div>
                    </div>
                  )}
                </div>

                <Separator className="dark:bg-slate-800" />

                {/* Input Area */}
                <div className="flex gap-2">
                  <Input
                    placeholder="Ask about watering, yellow leaves, re-potting substrate, bloom spikes..."
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700"
                  />
                  <Button
                    onClick={handleSendMessage}
                    disabled={chatLoading || !inputText.trim()}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl px-5"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 2: Vision Diagnosis */}
          <TabsContent value="scan">
            <Card className="border-slate-200 dark:border-slate-800 rounded-2xl">
              <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Activity className="h-5 w-5 text-emerald-600" />
                  Multimodal Orchid Health & Species Scanner
                </CardTitle>
                <CardDescription className="text-xs">
                  Upload or snap a photo of flowers, leaves, or roots for AI-powered disease detection.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  
                  {/* Upload column */}
                  <div className="space-y-4">
                    <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center hover:border-emerald-500 transition-colors">
                      {scanImage ? (
                        <div className="space-y-3">
                          <img src={scanImage} alt="Orchid scan preview" className="max-h-60 mx-auto rounded-xl shadow-sm object-cover" />
                          <Button size="sm" variant="outline" onClick={() => setScanImage(null)} className="rounded-xl">
                            Change Image
                          </Button>
                        </div>
                      ) : (
                        <label className="cursor-pointer space-y-3 block">
                          <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-full w-14 h-14 mx-auto flex items-center justify-center">
                            <Camera className="h-6 w-6" />
                          </div>
                          <div>
                            <span className="font-semibold text-sm">Upload an Orchid Photo</span>
                            <p className="text-xs text-slate-500 mt-1">PNG, JPG, WEBP up to 10MB</p>
                          </div>
                          <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                        </label>
                      )}
                    </div>

                    <Button
                      onClick={handleScanSample}
                      disabled={!scanImage || scanLoading}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl py-6 text-base"
                    >
                      {scanLoading ? (
                        <>
                          <RefreshCw className="h-5 w-5 animate-spin mr-2" /> Analyzing Botanical Patterns...
                        </>
                      ) : (
                        <>
                          <Leaf className="h-5 w-5 mr-2" /> Start AI Health Diagnosis
                        </>
                      )}
                    </Button>
                  </div>

                  {/* Results column */}
                  <div className="space-y-4">
                    {scanResult || idResult ? (
                      <div className="space-y-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl">
                        
                        {/* Identification Summary */}
                        {idResult && (
                          <div className="space-y-1">
                            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Identified Specimen</div>
                            <div className="text-lg font-bold">
                              {idResult.genus} {idResult.species} <span className="text-sm font-normal text-slate-500">({idResult.hybrid})</span>
                            </div>
                            <div className="text-xs text-slate-500">Confidence: {(idResult.confidence * 100).toFixed(0)}%</div>
                          </div>
                        )}

                        <Separator className="dark:bg-slate-800" />

                        {/* Health Score */}
                        {scanResult && (
                          <div className="space-y-3">
                            <div className="flex justify-between items-center">
                              <span className="text-xs font-semibold uppercase text-slate-500">Health Index</span>
                              <Badge className={
                                scanResult.overall_status === 'healthy' ? 'bg-emerald-600' :
                                scanResult.overall_status === 'attention' ? 'bg-amber-600' : 'bg-red-600'
                              }>
                                {scanResult.overall_status.toUpperCase()} ({scanResult.health_score}/100)
                              </Badge>
                            </div>

                            <div className="space-y-1 text-xs">
                              <div className="font-medium text-slate-700 dark:text-slate-300">Observed Features:</div>
                              <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                                {scanResult.detected_signs.map((s, idx) => (
                                  <li key={idx}>{s}</li>
                                ))}
                              </ul>
                            </div>

                            <div className="space-y-1 text-xs">
                              <div className="font-medium text-slate-700 dark:text-slate-300">Care Recommendations:</div>
                              <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                                {scanResult.recommendations.map((r, idx) => (
                                  <li key={idx}>{r}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}

                      </div>
                    ) : (
                      <div className="h-full flex items-center justify-center p-12 text-center text-slate-400 border border-slate-200 dark:border-slate-800 rounded-2xl">
                        <div>
                          <Flower2 className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                          <p className="text-sm">No analysis performed yet.</p>
                          <p className="text-xs text-slate-500 mt-1">Upload a photo on the left and run diagnostic.</p>
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

      </div>
    </div>
  );
}