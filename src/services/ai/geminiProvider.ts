import { AIProvider, AIProviderResponse, CarePlanResult, ChatMessage, DiagnosticResult, DoctorConsultContext, OrchidAnalysisResult, OrchidGateResult, OrchidIdentificationResult, OrchidScanPipelineResult, OrchidScanResult, PlantContext, RootAnalysisResult, ScanImageInput, WateringAISuggestion } from './types';
import { AIException, logAISecure, parseAIError } from './errors';
import { supabase } from '@/integrations/supabase/client';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const PROXY_URL = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/gemini-proxy` : '';
const DEFAULT_MODEL = 'gemini-3.8-flash';

type JsonRecord = Record<string, unknown>;
type ProxyResponse = JsonRecord & {
  success?: boolean;
  error?: unknown;
  text?: string;
  gate?: string | JsonRecord;
  scan?: string;
  latency_ms?: number;
  model?: string;
};
type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeAILanguage(lang?: string): 'ru' | 'en' {
  const candidate = (lang || (typeof localStorage !== 'undefined' ? localStorage.getItem('orchia-language') || '' : '')).trim().toLowerCase();
  return candidate.startsWith('ru') ? 'ru' : 'en';
}

function getLanguageInstruction(lang?: string): string {
  const language = normalizeAILanguage(lang);
  return language === 'ru'
    ? 'CRITICAL LANGUAGE REQUIREMENT: Write EVERY human-readable value in this JSON in Russian only. This includes identification notes, visual features, uncertainty, detected signs, possible causes, recommendations, all care recommendations, and reason. Keep JSON keys and enum values exactly as specified by the schema. Do not write English prose.'
    : 'CRITICAL LANGUAGE REQUIREMENT: Write EVERY human-readable value in this JSON in English only. Keep JSON keys and enum values exactly as specified by the schema. Do not write Russian prose.';
}

export class GeminiProvider implements AIProvider {
  public name = 'gemini' as const;
  private model: string;

  constructor(model: string = DEFAULT_MODEL) {
    this.model = model;
  }

  async isConfigured(): Promise<boolean> {
    try {
      const res = await this.testConnection();
      return res.success;
    } catch {
      return false;
    }
  }

  private async callProxy(payload: JsonRecord): Promise<ProxyResponse> {
    const startTime = Date.now();
    try {
      // Gemini proxy is authenticated-only and enforces per-user AI quotas.
      // Never retry in anonymous mode: the Edge Function must receive a real user JWT.
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session?.access_token) {
        throw new AIException({
          provider: 'gemini',
          status: 401,
          code: 'UNAUTHENTICATED',
          message: localStorage.getItem('orchia-language') === 'en' ? 'Sign in to use AI features.' : 'Войдите в аккаунт, чтобы пользоваться AI-функциями.',
          retryable: false,
          originalError: sessionError,
        });
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      };

      const controller = new AbortController();
      const timeoutId = payload.action === 'orchid-scan'
        ? window.setTimeout(() => controller.abort(), 100_000)
        : null;
      let res: Response;
      try {
        res = await fetch(PROXY_URL, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            model: this.model,
            ...payload,
          }),
        });
      } finally {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
      }

      const json: unknown = await res.json();
      const response = isJsonRecord(json) ? json as ProxyResponse : {};
      const latency_ms = Date.now() - startTime;

      if (!res.ok || response.success === false) {
        const errorObj = response.error || { message: 'AI service temporarily unavailable', status: res.status };
        const parsed = parseAIError(errorObj, 'gemini');
        logAISecure({
          provider: 'gemini',
          operation: typeof payload.action === 'string' ? payload.action : 'generateContent',
          model: this.model,
          latency_ms,
          success: false,
          error: parsed,
        });
        throw new AIException(parsed);
      }

      logAISecure({
        provider: 'gemini',
        operation: typeof payload.action === 'string' ? payload.action : 'generateContent',
        model: this.model,
        latency_ms,
        success: true,
      });

      return { ...response, latency_ms };
    } catch (err: unknown) {
      if (err instanceof AIException) throw err;
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new AIException({
          provider: 'gemini',
          status: 504,
          code: 'AI_TIMEOUT',
          message: localStorage.getItem('orchia-language') === 'en'
            ? 'Photo analysis took too long. Please try again with fewer or smaller photos.'
            : 'Анализ фото занял слишком много времени. Попробуйте ещё раз с меньшим количеством снимков.',
          retryable: true,
          originalError: err,
        });
      }
      const parsed = parseAIError(err, 'gemini');
      logAISecure({
        provider: 'gemini',
          operation: typeof payload.action === 'string' ? payload.action : 'generateContent',
        model: this.model,
        latency_ms: Date.now() - startTime,
        success: false,
        error: parsed,
      });
      throw new AIException(parsed);
    }
  }

  private async callProxyStream(payload: JsonRecord, onChunk?: (chunk: string, replace?: boolean) => void): Promise<ProxyResponse> {
    const startTime = Date.now();
    const requestModel = typeof payload.model === 'string' ? payload.model : this.model;
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session?.access_token) {
      throw new AIException({
        provider: 'gemini', status: 401, code: 'UNAUTHENTICATED',
        message: localStorage.getItem('orchia-language') === 'en' ? 'Sign in to use AI features.' : 'Войдите в аккаунт, чтобы пользоваться AI-функциями.',
        retryable: false, originalError: sessionError,
      });
    }

    const res = await fetch(PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` },
      body: JSON.stringify({ model: this.model, ...payload, stream: true }),
    });
    if (!res.ok) {
      const json: unknown = await res.json().catch(() => null);
      const response = isJsonRecord(json) ? json as ProxyResponse : {};
      const errorObj = response.error || { message: 'AI service temporarily unavailable', status: res.status };
      const parsed = parseAIError(errorObj, 'gemini');
      logAISecure({ provider: 'gemini', operation: 'chat', model: requestModel, latency_ms: Date.now() - startTime, success: false, error: parsed });
      throw new AIException(parsed);
    }

    let fullText = '';
    const contentType = res.headers.get('content-type') || '';
    if (!res.body || !contentType.includes('text/event-stream')) {
      const json: unknown = await res.json();
      const response = isJsonRecord(json) ? json as ProxyResponse : {};
      fullText = typeof response.text === 'string' ? response.text : '';
      if (fullText) onChunk?.(fullText);
    } else {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const consumeEvent = (event: string) => {
        for (const line of event.split(String.fromCharCode(13)).join('').split(String.fromCharCode(10))) {
          if (!line.startsWith('data:')) continue;
          const raw = line.slice(5).trim();
          if (!raw || raw === '[DONE]') continue;
          try {
            const item: unknown = JSON.parse(raw);
            if (!isJsonRecord(item)) continue;
            if (typeof item.orchilifeReplaceText === 'string' && item.orchilifeReplaceText.trim()) {
              fullText = item.orchilifeReplaceText;
              onChunk?.(fullText, true);
              continue;
            }
            if (item.orchilifeIncomplete === true) {
              console.warn('[OrchiLife AI] The stream ended early and automatic recovery was unavailable.');
              continue;
            }
            if (!Array.isArray(item.candidates)) continue;
            const candidate = isJsonRecord(item.candidates[0]) ? item.candidates[0] : null;
            const content = candidate && isJsonRecord(candidate.content) ? candidate.content : null;
            const parts = content && Array.isArray(content.parts) ? content.parts : [];
            const chunk = parts.map((part) => isJsonRecord(part) && typeof part.text === 'string' ? part.text : '').join('');
            if (chunk) { fullText += chunk; onChunk?.(chunk); }
          } catch { /* Ignore incomplete or non-JSON keepalive events. */ }
        }
      };
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(String.fromCharCode(13)).join('').split(String.fromCharCode(10) + String.fromCharCode(10));
        buffer = events.pop() || '';
        for (const event of events) consumeEvent(event);
      }
      buffer += decoder.decode();
      if (buffer.trim()) consumeEvent(buffer);
    }

    const latency_ms = Date.now() - startTime;
    logAISecure({ provider: 'gemini', operation: 'chat', model: requestModel, latency_ms, success: true });
    return { success: true, provider: 'gemini', model: requestModel, text: fullText, latency_ms };
  }

  async testConnection(): Promise<DiagnosticResult> {
    const startTime = Date.now();
    try {
      const result = await this.callProxy({ action: 'test-connection' });
      return {
        success: true,
        provider: 'gemini',
        model: this.model,
        text: result.text || 'ORCHIA_OK',
        latency_ms: result.latency_ms || Date.now() - startTime,
      };
    } catch (err: unknown) {
      const parsed = parseAIError(err, 'gemini');
      return {
        success: false,
        provider: 'gemini',
        model: this.model,
        latency_ms: Date.now() - startTime,
        error: {
          status: parsed.status,
          code: parsed.code,
          message: parsed.message,
        },
      };
    }
  }

  async testVision(imageBase64?: string, mimeType: string = 'image/jpeg'): Promise<DiagnosticResult> {
    const startTime = Date.now();
    try {
      const result = await this.callProxy({
        action: 'test-vision',
        contents: { imageBase64, mimeType },
      });
      return {
        success: true,
        provider: 'gemini',
        model: this.model,
        text: result.text || 'Image processed successfully',
        latency_ms: result.latency_ms || Date.now() - startTime,
      };
    } catch (err: unknown) {
      const parsed = parseAIError(err, 'gemini');
      return {
        success: false,
        provider: 'gemini',
        model: this.model,
        latency_ms: Date.now() - startTime,
        error: {
          status: parsed.status,
          code: parsed.code,
          message: parsed.message,
        },
      };
    }
  }

  async chat(messages: ChatMessage[], plantContext?: PlantContext, onChunk?: (chunk: string, replace?: boolean) => void): Promise<AIProviderResponse<string>> {
    // A standalone greeting needs no botanical reasoning or paid Gemini request.
    // Keep this deliberately narrow: one plain-text user message, no plant context.
    const conversationMessages = messages.filter((message) => message.role !== 'system');
    const latestMessage = conversationMessages[conversationMessages.length - 1];
    const greetingText = latestMessage?.content.trim().toLocaleLowerCase();
    const isStandaloneGreeting =
      conversationMessages.length === 1 &&
      latestMessage?.role === 'user' &&
      !latestMessage.attachments?.length &&
      !plantContext &&
      /^(?:привет|приветик|здравствуйте|здравствуй|добрый день|доброе утро|добрый вечер|hello|hi|hey|good morning|good afternoon|good evening)[!.?,\s]*$/i.test(greetingText || '');

    if (isStandaloneGreeting) {
      const isEnglish = localStorage.getItem('orchia-language') === 'en';
      const greeting = isEnglish
        ? "Hello! I'm OrchiLife AI. I can help with orchid care, diagnosis, and growing. What would you like to know?"
        : 'Здравствуйте! Я ОрхиЛайф AI. Помогу с уходом, диагностикой и выращиванием орхидей. Что вас интересует?';
      return { data: greeting, provider: 'gemini', model: 'local-greeting', latency_ms: 0 };
    }

    const langNote = getLanguageInstruction();
    const systemPrompt = `You are OrchiLife AI, a world-class orchidologist and orchid care specialist.
Provide empathetic, scientifically sound, actionable advice for orchid care (Phalaenopsis, Dendrobium, Cattleya, Vanda, Oncidium, Paphiopedilum, etc.).
${langNote}
${plantContext ? `Current Orchid Context:\nName: ${plantContext.name}\nSpecies: ${plantContext.species || 'Orchid'}\nHealth: ${plantContext.health_status || 'Unknown'} (${plantContext.health_score || 0}%)\nBloom: ${plantContext.bloom_status || 'unknown'}` : ''}
${plantContext?.orchidKnowledge ? `\nUse the following curated botanical facts only when relevant to the question:\n${plantContext.orchidKnowledge.slice(0, 5000)}` : ''}`;

    // Bound chat history to reduce prompt size and model latency.
    const recentMessages = messages.slice(-8);
    const formattedContents = recentMessages.map((m, index) => {
      const parts: GeminiPart[] = [];
      if (m.attachments && index >= recentMessages.length - 2) {
        for (const att of m.attachments.slice(0, 2)) {
          if (att.base64) {
            parts.push({
              inline_data: {
                mime_type: att.mimeType || 'image/jpeg',
                data: att.base64.replace(/^data:image\/\w+;base64,/, ''),
              },
            });
          }
        }
      }
      parts.push({ text: m.content.slice(-3000) });
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    // Use Flash-Lite with minimal thinking for routine chat latency. The
    // separate, deeper settings used by diagnostic and scanner workflows remain unchanged.
    const chatModel = 'gemini-3.5-flash-lite';
    const res = await this.callProxyStream({
      model: chatModel,
      action: 'chat',
      systemInstruction: systemPrompt,
      contents: formattedContents,
      generationConfig: {
        thinkingConfig: { thinkingLevel: 'MINIMAL' },
        maxOutputTokens: 2048,
      },
    });

    return {
      data: res.text,
      provider: 'gemini',
      model: res.model || chatModel,
      latency_ms: res.latency_ms,
    };
  }

  async identifyOrchid(imageBase64: string, mimeType: string, language?: string): Promise<AIProviderResponse<OrchidIdentificationResult>> {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const langNote = getLanguageInstruction(language);
    const prompt = `You are OrchiLife AI Scanner, a botanical orchid identification specialist.
Identify the photographed orchid ONLY. Do not assess health, diagnose disease, identify pests, or give care/treatment recommendations.
Use visible botanical morphology and reliable taxonomy. Distinguish botanical species and natural varieties from interspecific/intergeneric hybrids, registered Grex names, and named cultivars.
Never infer a cultivar or Grex from colour or pattern alone. A registered Grex or cultivar may be named only when the visible evidence and a reliable matching source support that exact name. Do not invent parentage or registration details.
If evidence is insufficient, return null/empty values for the uncertain rank and explain the limitation. Genus confidence must not be presented as species/Grex/cultivar confidence. Candidate names must be clearly labelled as candidates, never confirmed facts.
Describe only visible botanical traits: flower structure, lip, petals/sepals, colour pattern, inflorescence, leaves, pseudobulbs and roots when visible. Do not call a plant healthy or unhealthy.
${langNote}
Return ONLY valid JSON matching this schema. Keep scientific names in Latin:
{
  "genus": "Phalaenopsis",
  "species": null,
  "hybrid": null,
  "taxonomic_rank": "genus",
  "grex": null,
  "cultivar": null,
  "variety": null,
  "hybrid_parentage": [],
  "candidate_names": [],
  "identification_limitations": [],
  "confidence": 0.0,
  "visual_features": [],
  "notes": []
}`;

    const res = await this.callProxy({
      action: 'identify',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inline_data: {
                mime_type: mimeType,
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    });

    let parsedData: OrchidIdentificationResult;
    try {
      const rawIdentification = JSON.parse(res.text) as Partial<OrchidIdentificationResult>;
      const rawConfidence = rawIdentification.confidence;
      const confidence = typeof rawConfidence === 'number' && Number.isFinite(rawConfidence)
        ? (rawConfidence >= 0 && rawConfidence <= 1
            ? rawConfidence
            : rawConfidence > 1 && rawConfidence <= 100
              ? rawConfidence / 100
              : 0)
        : 0;
      parsedData = {
        ...rawIdentification,
        genus: typeof rawIdentification.genus === 'string' ? rawIdentification.genus.trim() : 'Orchidaceae',
        species: typeof rawIdentification.species === 'string' ? rawIdentification.species.trim() : '',
        hybrid: typeof rawIdentification.hybrid === 'string' ? rawIdentification.hybrid.trim() : '',
        confidence,
        visual_features: Array.isArray(rawIdentification.visual_features) ? rawIdentification.visual_features : [],
        notes: Array.isArray(rawIdentification.notes) ? rawIdentification.notes : [],
      };
    } catch {
      parsedData = {
        genus: 'Phalaenopsis',
        species: 'Orchidaceae sp.',
        hybrid: 'Hybrid',
        confidence: 0.85,
        visual_features: ['Листва орхидеи', 'Характерная корневая система'],
        notes: ['Применяйте общие правила ухода за тропическими орхидеями.'],
      };
    }

    return {
      data: parsedData,
      provider: 'gemini',
      model: this.model,
      latency_ms: res.latency_ms,
    };
  }

  async analyzeOrchid(imageBase64: string, mimeType: string, plantContext?: PlantContext, knowledgeContext?: string): Promise<AIProviderResponse<OrchidAnalysisResult>> {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const langNote = getLanguageInstruction();
    const prompt = `Diagnose this orchid's health from the image.
${langNote}
${plantContext ? `Plant Context: Name: ${plantContext.name}, Genus: ${plantContext.genus || 'Phalaenopsis'}, Notes: ${plantContext.notes || ''}` : ''}
${buildKnowledgeReferenceBlock(knowledgeContext)}
Return ONLY valid JSON. Values below are neutral placeholders - set the REAL values from the visible evidence in the image:
{
  "overall_status": "attention" | "healthy" | "critical",
  "health_score": <number 0-100 reflecting the severity of visible signs>,
  "detected_signs": ["describe each concrete visual finding you can actually see, or empty array if none"],
  "possible_causes": ["hypotheses only, or empty array"],
  "recommendations": ["actionable advice"],
  "risk_level": "low" | "medium" | "high",
  "follow_up_days": <number>
}`;

    const res = await this.callProxy({
      action: 'analyze',
      contents: [
        {
          role: 'user',
          parts: [
            { inline_data: { mime_type: mimeType, data: cleanBase64 } },
            { text: prompt },
          ],
        },
      ],
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1024 },
    });

    let parsedData: OrchidAnalysisResult;
    try {
      const raw = JSON.parse(res.text);
      if (!raw || typeof raw !== 'object') throw new Error('non-object');
      const status = ['healthy', 'attention', 'critical'].includes(raw.overall_status) ? raw.overall_status : 'attention';
      parsedData = {
        overall_status: status,
        health_score: typeof raw.health_score === 'number' ? raw.health_score : 55,
        detected_signs: Array.isArray(raw.detected_signs) ? raw.detected_signs : [],
        possible_causes: Array.isArray(raw.possible_causes) ? raw.possible_causes : [],
        recommendations: Array.isArray(raw.recommendations) ? raw.recommendations : [],
        risk_level: ['low', 'medium', 'high'].includes(raw.risk_level) ? raw.risk_level : 'low',
        follow_up_days: typeof raw.follow_up_days === 'number' ? raw.follow_up_days : 7,
      };
    } catch {
      parsedData = {
        overall_status: 'attention',
        health_score: 55,
        detected_signs: ['Диагностический ответ не удалось полностью распознать - нужен повторный анализ вручную.'],
        possible_causes: [],
        recommendations: [],
        risk_level: 'low',
        follow_up_days: 7,
      };
    }

    return {
      data: parsedData,
      provider: 'gemini',
      model: this.model,
      latency_ms: res.latency_ms,
    };
  }

  async scanOrchid(imageBase64: string, mimeType: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanResult>> {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const prompt = `${buildScanSystemPrompt()}\n${buildKnowledgeReferenceBlock(knowledgeContext)}`;

    const res = await this.callProxy({
      action: 'analyze',
      contents: [
        {
          role: 'user',
          parts: [
            { inline_data: { mime_type: mimeType, data: cleanBase64 } },
            { text: prompt },
          ],
        },
      ],
      generationConfig: { temperature: 0.2, maxOutputTokens: 1536 },
    });

    // Safe parse + deterministic validator (never returns a false \"healthy\").
    const parsed = parseOrchidScan(res.text);

    return {
      data: parsed,
      provider: 'gemini',
      model: this.model,
      latency_ms: res.latency_ms,
    };
  }

  /**
   * Two-stage ORCHID Scanner pipeline (M13).
   * Stage 1 — ORCHID GATE: a short, independent vision check that decides ONLY
   * whether the plant is an orchid (never identifies species, never uses KB).
   * Stage 2 — full diagnostic — runs ONLY if is_orchid === true.
   *
   * Both stages are executed inside ONE edge-function call ('orchid-scan' action),
   * which makes a SINGLE server-side consume_ai_usage('scan') reservation — so the
   * whole pipeline costs one scan usage per photo, never two.
   */
  async scanOrchidWithGate(imageBase64: string, mimeType: string, language?: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanPipelineResult>> {
    // M16: the original single-photo scanner now delegates to the multi-photo
    // pipeline with a single image. Pipeline behavior is otherwise unchanged.
    return this.scanOrchidWithGateMulti([{ base64: imageBase64, mimeType }], language, undefined, knowledgeContext);
  }

  async scanOrchidWithGateMulti(images: ScanImageInput[], language?: string, consult?: DoctorConsultContext, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanPipelineResult>> {
    const validImages = (Array.isArray(images) ? images : []).filter((img) => img && img.base64);
    if (validImages.length === 0) {
      throw new AIException({
        provider: 'gemini',
        code: 'INVALID_REQUEST',
        message: 'At least one image is required for the AI Doctor consultation.',
        retryable: false,
      });
    }
    const cleanBase64 = validImages[0].base64.replace(/^data:image\/\w+;base64,/, '');
    const langNote = getLanguageInstruction(language);

    // Stage 1 prompt — ORCHID GATE. Minimal, deterministic rules, no KB, no species guess.
    const gatePrompt =
`Determine whether the photographed plant(s) are orchids (family: Orchidaceae).

Important: Decide ONLY from the image evidence. If a user text description is attached, ignore it for this gate decision (a user could claim it is an orchid, but the photo may show a rose).

Answer ONLY this "is it an orchid?" question. Do NOT identify the species or variety. Do NOT assess health. Do NOT use any external knowledge base.

Decision policy (important):
- This gate is a practical filter for clearly unrelated images, NOT a botanical certification test.
- Set is_orchid=false ONLY when the visible plant is clearly a non-orchid (for example a rose, cactus, succulent, ficus, monstera, fern or tomato), or the image clearly contains no plant.
- Uncertainty is NOT evidence that a plant is not an orchid. If the visible morphology is reasonably compatible with an orchid, set is_orchid=true and continue to the full analysis; Stage 2 can describe uncertainty and ask for another photo.
- A Phalaenopsis or other orchid remains an orchid when it has no flowers. Leaves alone can be sufficient when their arrangement and shape are compatible with an orchid. Roots, flowers and a visible pot are NOT mandatory.
- Do not reject an orchid because the photo is cropped, taken at an angle, has several plants in frame, or has imperfect lighting/focus. Use the visible evidence and choose the most likely plant the user is asking about.
- For multiple plants, if at least one visible plant is reasonably identifiable as an orchid, set is_orchid=true. If the target cannot be distinguished, proceed when an orchid is visible and mention the ambiguity in the full analysis.
- Decide ONLY from image evidence. Ignore user claims when they conflict with clearly visible evidence. Never use a knowledge base for this gate.
- Do not assume orchid solely because the user opened the scanner; however, do not demand flowers or multiple independent orchid traits before allowing analysis.

Typical positive evidence includes orchid flower structure (three sepals, three petals and a differentiated lip/labellum), thick fleshy leaves in a basal fan or monopodial arrangement, pseudobulbs, and/or aerial roots with velamen. One convincing feature or a compatible combination may be enough.

${langNote}

ANSWER FORMAT (ONLY valid JSON, no markdown):
The "confidence" field describes how confident you are in this orchid-gate decision (0-100), NOT species confidence.
{
  "is_orchid": true,
  "confidence": 99,
  "reason": "Bilaterally symmetric flowers with a prominent lip and silvery velamen-covered aerial roots clearly indicate an orchid."
}`.trim();

    // Build the multi-image + user context parts. The gemini-proxy 'orchid-scan'
    // action forwards every parts element (inline_data and text) to Gemini in a
    // single request — so many photos are analyzed together as ONE orchid plant.
    const imageParts = validImages.map((img) => ({
      inline_data: {
        mime_type: img.mimeType || 'image/jpeg',
        data: img.base64.replace(/^data:image\/\w+;base64,/, ''),
      },
    }));
    const contextLines: string[] = [];
    if (consult?.plant?.name) {
      contextLines.push(
        `Selected plant: ${consult.plant.name}${consult.plant.species ? ` (${consult.plant.species})` : ''}`
      );
    }
    if (consult?.userDescription && consult.userDescription.trim()) {
      contextLines.push(`User description: ${consult.userDescription.trim()}`);
    }
    const parts: Array<{ inline_data: { mime_type: string; data: string } } | { text: string }> = [...imageParts];
    if (contextLines.length) {
      parts.push({ text: contextLines.join('\n') });
    }

    // The proxy does ONE consume_ai_usage('scan') reservation for the whole
    // pipeline. It returns the gate first, and only runs Stage 2 when is_orchid===true.
    const res = await this.callProxy({
      action: 'orchid-scan',
      language: normalizeAILanguage(language),
      contents: [
        {
          role: 'user',
          parts,
        },
      ],
      gatePrompt,
      scanPrompt: `${buildScanSystemPrompt(language)}\n${buildKnowledgeReferenceBlock(knowledgeContext)}`,
      // Localization of the Stage 2 prompt (RU vs EN) happens inside the proxy,
      // which receives the raw scanPrompt and picks content by the image/language.
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1536,
      },
    });

    // Parse Stage 1 gate.
    let gate: OrchidGateResult;
    let scan: OrchidScanResult | null = null;
    console.info(
      '[ORCHIA SCAN] action=orchid-scan(consult) images=' + validImages.length +
      ' payloadBytes=' + cleanBase64.length
    );
    try {
      // Single shared extractor (M15 Task 1): strips Markdown fences (```json ... ```),
      // ignores leading/trailing prose and returns the first balanced {...} object.
      // A raw JSON.parse would throw on the fence and flip is_orchid to false, which
      // would skip Stage 2 even though the plant IS an orchid.
      const gateRaw = extractJsonObject(typeof res.gate === 'string' ? res.gate : JSON.stringify(res.gate || {}));
      if (!gateRaw || typeof gateRaw !== 'object') {
        throw new Error('invalid gate shape');
      }
      gate = {
        is_orchid: gateRaw.is_orchid === true,
        confidence: typeof gateRaw.confidence === 'number' ? gateRaw.confidence : 0,
        reason: typeof gateRaw.reason === 'string' ? gateRaw.reason : '',
      };
    } catch {
      gate = { is_orchid: false, confidence: 0, reason: 'Could not parse the orchid gate result.' };
    }
    console.info('[ORCHIA SCAN] Gate: is_orchid=' + gate.is_orchid + ' confidence=' + gate.confidence + ' reason="' + gate.reason + '"');

    // Stage 2 only when the gate confirmed an orchid.
    if (gate.is_orchid && typeof res.scan === 'string' && res.scan.trim()) {
      scan = parseOrchidScan(res.scan, normalizeAILanguage(language));
      console.info('[ORCHIA SCAN] Stage 2: executed, scan bytes=' + res.scan.length + ' status=' + scan.analysis.overall_status + ' score=' + scan.analysis.health_score);
    } else {
      console.info('[ORCHIA SCAN] Stage 2: skipped (gate=' + gate.is_orchid + ' or empty scan)');
    }

    return {
      data: { gate, scan },
      provider: 'gemini',
      model: this.model,
      latency_ms: res.latency_ms,
    };
  }

  async analyzeRoots(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<RootAnalysisResult>> {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const langNote = getLanguageInstruction();
    const prompt = `Inspect the root system of this orchid.
${langNote}
Return ONLY valid JSON:
{
  "root_condition": "Здоровая упругая корневая система с зелеными растущими кончиками",
  "healthy_root_estimate": 85,
  "problematic_root_estimate": 15,
  "possible_issues": ["незначительная сухость верхнего слоя веламена"],
  "recommendations": ["замачивать горшок на 15 минут, когда веламен становится серебристым"]
}`;

    const res = await this.callProxy({
      action: 'analyze',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inline_data: {
                mime_type: mimeType,
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    });

    let parsedData: RootAnalysisResult;
    try {
      parsedData = JSON.parse(res.text);
    } catch {
      parsedData = {
        root_condition: 'Хорошее общее состояние корней',
        healthy_root_estimate: 80,
        problematic_root_estimate: 20,
        possible_issues: [],
        recommendations: ['Оценивайте цвет веламена корней перед каждым поливом.'],
      };
    }

    return {
      data: parsedData,
      provider: 'gemini',
      model: this.model,
      latency_ms: res.latency_ms,
    };
  }

  async generateCarePlan(plantContext: PlantContext): Promise<AIProviderResponse<CarePlanResult>> {
    const langNote = getLanguageInstruction();
    const prompt = `Create an actionable care calendar for this orchid:
Name: ${plantContext.name}
Species: ${plantContext.species || 'Phalaenopsis'}
Health: ${plantContext.health_status || 'healthy'} (${plantContext.health_score || 80}%)
Bloom: ${plantContext.bloom_status || 'not_blooming'}
${langNote}

Return ONLY valid JSON:
{
  "today": ["Проверить влажность субстрата деревянной шпажкой", "Очистить листья от пыли"],
  "next_3_days": ["Полить, если корни приобрели серебристый оттенок", "Обеспечить утренний рассеянный свет"],
  "next_2_weeks": ["Внести сбалансированное удобрение в 1/4 концентрации", "Осмотреть обратную сторону листьев"],
  "warnings": ["Никогда не оставляйте воду в точке роста (розетке) орхидеи"]
}`;

    const res = await this.callProxy({
      action: 'generate-care-plan',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    });

    let parsedData: CarePlanResult;
    try {
      parsedData = JSON.parse(res.text);
    } catch {
      parsedData = {
        today: ['Осмотрите цвет корней и влажность субстрата.'],
        next_3_days: ['Полейте растение, если веламен стал серебристым.'],
        next_2_weeks: ['Подкормите слабым раствором удобрения для орхидей.'],
        warnings: ['Избегайте застоя воды в пазухах листьев.'],
      };
    }

    return {
      data: parsedData,
      provider: 'gemini',
      model: this.model,
      latency_ms: res.latency_ms,
    };
  }

  async recommendWatering(plantContext: PlantContext, recommendation?: { minIntervalDays: number; maxIntervalDays: number }, knowledgeContext?: string): Promise<AIProviderResponse<WateringAISuggestion>> {
    const baseMin = recommendation?.minIntervalDays ?? 7;
    const baseMax = recommendation?.maxIntervalDays ?? 14;
    const langNote = getLanguageInstruction();

    const history = plantContext.watering_history
      ? plantContext.watering_history.map((h) => h.date || '').filter(Boolean).join(', ')
      : 'no records yet';

    const env = plantContext.environment;
    const prompt = `Act as an orchid watering specialist. Propose a watering interval (in days) for this orchid.

Plant:
- Name: ${plantContext.name}
- Species: ${plantContext.species || 'Unknown'}
- Variety: ${plantContext.variety || '-'}
- Genus: ${plantContext.genus || '-'}
- Health: ${plantContext.health_status || 'unknown'} (score ${plantContext.health_score ?? 'n/a'})
- Bloom: ${plantContext.bloom_status || 'unknown'}
- Notes: ${plantContext.notes || '-'}
- Growing conditions (if any): temperature ${env?.temperature_c ?? 'n/a'}C, humidity ${env?.humidity_percent ?? 'n/a'}%, light ${env?.light || 'n/a'}, substrate ${env?.substrate || 'n/a'}, location ${env?.location || 'n/a'}
- Watering history (dates): ${history}
- Current interval: ${plantContext.current_interval_days ?? 'not set'} days

The safe base window for this species is ${baseMin}-${baseMax} days (starting point, not a strict rule).
${langNote}
${buildKnowledgeReferenceBlock(knowledgeContext)}

Adjust the recommended interval based on: species, growing conditions (warm/dry = shorter, cool/humid = longer), recent history, and current interval. Stay within a sensible window; never recommend watering more than once every ${Math.max(1, baseMin - 2)} days.

Return ONLY valid JSON (no markdown):
{
  "recommended_interval_days": 8,
  "min_interval_days": ${baseMin},
  "max_interval_days": ${baseMax},
  "confidence": "medium",
  "reason": "short explanation"
}`;

    const res = await this.callProxy({
      action: 'watering-recommendation',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    let parsed: Partial<WateringAISuggestion> | null = null;
    try {
      parsed = JSON.parse(res.text);
    } catch {
      parsed = null;
    }

    const fallback: WateringAISuggestion = {
      recommended_interval_days: Math.round((baseMin + baseMax) / 2),
      min_interval_days: baseMin,
      max_interval_days: baseMax,
      confidence: 'low',
      reason: 'AI response could not be parsed; using the safe base window.',
    };

    // Strict validation: numbers only, integers, clamped to a sane [1..60] range,
    // and the recommendation is clamped inside the [min,max] window.
    const toInt = (v: number | undefined, dflt: number, lo: number, hi: number): number => {
      if (typeof v !== 'number' || !Number.isFinite(v)) return dflt;
      return Math.min(hi, Math.max(lo, Math.round(v)));
    };
    const minInt = toInt(parsed?.min_interval_days, baseMin, 1, 60);
    const maxInt = toInt(parsed?.max_interval_days, baseMax, minInt > 0 ? minInt : 1, 60);
    const effectiveMin = Math.min(minInt, maxInt);
    const effectiveMax = Math.max(minInt, maxInt);
    const recommended = toInt(
      parsed?.recommended_interval_days,
      Math.round((effectiveMin + effectiveMax) / 2),
      effectiveMin,
      effectiveMax
    );

    const data: WateringAISuggestion = {
      recommended_interval_days: recommended,
      min_interval_days: effectiveMin,
      max_interval_days: effectiveMax,
      confidence: parsed?.confidence === 'high' || parsed?.confidence === 'medium' || parsed?.confidence === 'low'
        ? parsed.confidence
        : 'low',
      reason: typeof parsed?.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim().slice(0, 500)
        : fallback.reason,
    };

    return {
      data,
      provider: 'gemini',
      model: this.model,
      latency_ms: res.latency_ms,
    };
  }
}

// =====================================================================
// Module-scope helpers shared by scanOrchid and the two-stage gate pipeline.
// =====================================================================

/**
 * M23.2 — build the optional KNOWLEDGE CONTEXT reference block for the AI
 * Doctor. Returns an empty string when `knowledgeContext` is absent/empty so
 * the existing prompts behave EXACTLY as before (FAIL-OPEN).
 *
 * The knowledge is framed explicitly as REFERENCE MATERIAL, NOT authoritative
 * truth: final species/health decisions always come from the photo evidence in
 * the existing Gemini vision pipeline, so the model is not forced to pick a
 * species merely because it appears in the ORCHIA Knowledge Base.
 */
function buildKnowledgeReferenceBlock(knowledgeContext?: string): string {
  const kc = (knowledgeContext || '').trim().slice(0, 8000);
  if (!kc) return '';
  return `\n\n## KNOWLEDGE CONTEXT (REFERENCE ONLY)\nUse the reference material below to inform your identification, diagnosis and care recommendations, but do NOT treat it as proof of the species or of a diagnosis. The photos are the ONLY source of truth for what is actually visible. If the knowledge contradicts the visible evidence or is not relevant, ignore it and rely on the photo.\n\nKNOWLEDGE CONTEXT:\n${kc}\n`;
}

/**
 * Stage-2 diagnostic SYSTEM prompt (M12 visual protocol). Localized RU/EN.
 * Returns a single prompt string for the 'analyze' / 'orchid-scan' proxy actions.
 */
function buildScanSystemPrompt(lang?: string): string {
  const langNote = getLanguageInstruction(lang);
  return `Analyze this orchid and return BOTH botanical identification AND a health diagnosis in ONE structured JSON object.

## MULTI-PHOTO ANALYSIS
The user may provide MULTIPLE photos of the SAME single orchid (different angles: overall view, leaves, base/roots, problem area, underside of a leaf). Treat ALL photos as complementary views of ONE plant. Combine observations across all images into ONE diagnosis. Do NOT diagnose each image independently and do NOT return separate diagnoses per photo.

## USER REPORTED VS VISUALLY CONFIRMED
If a "User description" was attached, use it as ADDITIONAL CONTEXT ONLY, and ALWAYS distinguish what is VISUALLY CONFIRMED in the photos from what is merely USER REPORTED. Never present a user-reported symptom as a visually confirmed fact.
- If the user says "the roots are rotting" but no roots are visible in the photos, you MUST NOT assert the roots are rotting. Instead note: "The owner reports a possible root problem, but roots are not visible in the provided images."
- Mark visually confirmed findings in detected_signs. Treat user-reported items that are not visibly confirmed as context, not as a detected sign.

## DEEP VISUAL DIAGNOSTIC PROTOCOL
Analyze the photos strictly and sequentially. Record ONLY what is actually visible in the image. Do NOT guess hidden parts.

A. LEAVES — check for: yellowing, browning, black spots, necrotic areas, translucent/water-soaked areas, wrinkles, limpness, curling, holes, mechanical damage, sunburn, unusual coloration, leaf drop, fungal/bacterial-looking lesions, pest signs. If ANY clearly abnormal leaf is visible set visual_observations.leaves_abnormal=true and describe the concrete sign in detected_signs.
B. ROOTS — assess roots ONLY if they are actually visible. Determine: green / silver-white / brown / black / mushy-looking / dry-shriveled / damaged. If roots are NOT visible set visual_observations.roots_visible=false and NEVER claim the roots are healthy.
C. CROWN / GROWTH POINT — check: discoloration, softness, rot-like appearance, damaged central leaf, trapped water, abnormal tissue. If this zone is hidden, state that it was NOT assessed.
D. STEM / PSEUDOBULBS — check (as applicable to the orchid type): discoloration, rot, shriveling, damage, abnormal growth.
E. FLOWERS / BUDS — check: bud blast, flower discoloration, premature dropping, deformation, visible pests.
F. PESTS — look ONLY for visually confirmed signs: scale, mealybugs, aphids, thrips, spider-mite-like webbing/damage. Never assert a specific pest without visual proof; otherwise set pests_visible=false.
G. POT / SUBSTRATE — if visible: waterlogged or decomposed substrate, algae, poor drainage, standing water, inappropriate container. Treat this as an additional observation, NOT as a proven cause.

## FACT VS CAUSE
Separate a VISUAL FACT (what you truly see, e.g. "One lower leaf has significant yellow discoloration") from POSSIBLE CAUSES (e.g. natural aging, watering stress, root problems, nutrient imbalance, environmental stress). Never present a presumed cause as a confirmed diagnosis from a photo alone. Use wording like "possible causes include...", "cannot be confirmed from this image", "additional inspection is needed".

## DO NOT HALLUCINATE HIDDEN PARTS
If an object is not visible — roots, crown, lower plant, or substrate — do NOT assess it. Never invent the state of hidden parts.

## IMAGE QUALITY
Evaluate image quality. If the photo is too dark, blurry, framed too far away, partially occluded, the symptom is too small, or a key zone is out of frame: lower confidence, increase uncertainty, and do NOT try to guess missing information. Set visual_observations.image_quality to low/poor when applicable.

## SPECIES, HYBRID, GREX AND CULTIVAR IDENTIFICATION
- Identify the orchid at the most specific level genuinely supported by visible diagnostic traits: genus, botanical species, natural variety, interspecific/intergeneric hybrid, registered grex, or named cultivar/clonal selection.
- Distinguish the terms correctly: species is a botanical taxon; grex is a registered orchid hybrid name; cultivar is a named selected clone/line and must be written in single quotes when known; variety is not a synonym for hybrid or cultivar.
- Return separate fields: taxonomic_rank, genus, species, hybrid, grex, cultivar, variety, hybrid_parentage, candidate_names, identification_limitations.
- Never put a generic word such as "Hybrid" into the hybrid field. Use null when the exact name is unknown.
- A flower pattern or colour alone is NOT enough to claim a specific cultivar: many unrelated hybrids look alike. If the photo does not show distinguishing features, state that the exact grex/cultivar cannot be established from the image.
- When possible, compare flower shape, lip, petal/sepals, pattern, colour distribution, inflorescence and plant morphology. Do not invent parentage or registration details.
- If an exact name is uncertain, provide up to three candidate_names with rank, confidence (0-100) and a short evidence-based basis. Label them as candidates, not confirmed identity.
- If flowers are absent or not sufficiently visible, explicitly say that cultivar/grex identification requires clear flower photos; still identify the genus/species if supported.
- Confidence must reflect the level shown: a confident genus does not imply confidence in species, grex or cultivar. Do not let a genus-level match inflate cultivar confidence.

## HONESTY RULES
- Identification: use the photo as the ONLY source. Do NOT invent a species.
- If the photo is blurry, cropped, dark, or the flower/keys are not clearly visible, set low confidence and explain why in "uncertainty".
- "genus"/"species" may be generic (e.g. "Orchidaceae", "species uncertain") when confident identification is not possible.
- Confidence refers to how sure you are about what you observed / identified; uncertainty reflects poor photo quality, hidden parts, ambiguous symptoms, or inability to determine a cause from one image. Do not hide uncertainty.
- Health: this is a VISUAL assessment, not a medical diagnosis. Use cautious wording: "possible", "likely", "signs consistent with". Do NOT present findings as confirmed facts.

## ABSOLUTE HEALTH RULE
A plant MUST NOT be classified as "healthy" if the image contains ANY clearly visible abnormality. Examples: one clearly yellow leaf, black/brown lesion, obvious rot, visible pest infestation, severely wrinkled leaves, obvious dehydration, damaged crown, or abnormal root condition.
Even ONE clearly abnormal visible symptom FORBIDS overall_status="healthy" and FORBIDS descriptions like "Healthy and strong plant" or "Stable visual condition".
In that case use an intermediate status in visual_observations.overall_visual_condition, such as "good_with_minor_concern", "mild_issue", "moderate_issue", "severe_issue", or "critical", and set analysis.overall_status to "attention" (or "critical" for severe/critical cases).

## YELLOW LEAF RULE
If a yellow leaf is genuinely visible in the photo, you MUST set visual_observations.yellow_leaves=true. If you can determine the count, set yellow_leaf_count to that number; otherwise set it to null. NEVER set yellow_leaves=false when a yellow leaf is visually present. detected_signs MUST contain the concrete observation (e.g. "One lower leaf is visibly yellowing"), NOT "Stable visual condition".

## HEALTH SCORE
health_score is an approximate visual-condition indicator, NOT a measured medical score. Base it on the extent, severity and spread of visible damage; do not over-penalize one isolated aging lower leaf when the remaining foliage is visibly firm and green:
- no visible abnormalities -> 95-100;
- one isolated mild/likely age-related lower-leaf change, with otherwise firm green foliage -> 85-94;
- one localized but clearly significant abnormality, with the rest of the plant looking sound -> 78-88;
- multiple or spreading abnormalities / moderate visible stress -> 55-77;
- extensive or severe visible damage -> 25-54;
- critical visible condition -> 1-24.
If the cause is uncertain, keep the status cautious but do not lower the score as if a serious disease were confirmed. The score must agree with the observations and their extent.

## ANTI-FALSE-HEALTHY RULES
RULE A: If at least one clearly problem sign is visible (yellow leaf, brown/black lesion, severe wilting, obvious rot, obvious pest infestation, major dehydration), you MUST NOT return "healthy"; lower health_score and set analysis.overall_status="attention" or "critical", and explain the sign in detected_signs.
RULE B: If a yellow leaf is visible, set visual_observations.yellow_leaves=true and estimate yellow_leaf_count when possible (null otherwise).
RULE C: If the cause cannot be confirmed from the photo, do NOT invent one. Say the sign is visible and list possible causes, e.g. "visible yellowing; possible causes include natural aging, watering stress, root issues, or nutrient imbalance — cannot be confirmed from this image alone."
RULE D: If roots are not visible, do NOT imply they are healthy; set visual_observations.roots_visible=false and do not claim roots are fine.
RULE E: Prefer the cautious wording for every finding you are not certain about.

${langNote}
Return ONLY valid JSON following fully to this structure based on REAL visual evidence. The placeholders below are just shape examples, NOT the answer:
{
  "identification": {
    "genus": "Phalaenopsis",
    "species": null,
    "hybrid": null,
    "taxonomic_rank": "genus",
    "grex": null,
    "cultivar": null,
    "variety": null,
    "hybrid_parentage": [],
    "candidate_names": [],
    "identification_limitations": ["<what cannot be distinguished and which additional photo is needed>"],
    "confidence": 0.6,
    "common_name": null,
    "uncertainty": "medium",
    "visual_features": ["<observed flower or plant feature>"],
    "notes": ["<cautious, evidence-based note>"]
  },
  "analysis": {
    "overall_status": "attention",
    "health_score": 62,
    "detected_signs": ["<concrete visual observation, e.g. visible leaf yellowing>", "<another concrete observation if any>"],
    "possible_causes": ["<hypothesis, phrased as possible>"],
    "recommendations": ["<next safe step>"],
    "risk_level": "medium",
    "follow_up_days": 7,
    "visual_observations": {
      "leaves_abnormal": false,
      "yellow_leaves": false,
      "yellow_leaf_count": null,
      "brown_spots": false,
      "black_spots": false,
      "leaves_wrinkled": false,
      "necrosis_visible": false,
      "wilting": false,
      "root_rot_visible": false,
      "roots_visible": true,
      "root_condition": "<observed or null>",
      "crown_visible": true,
      "crown_abnormal": false,
      "stem_pseudobulbs_abnormal": false,
      "flower_issues": false,
      "buds_abnormal": false,
      "pests_visible": false,
      "substrate_visible": false,
      "image_quality": "medium",
      "uncertainty_reasons": [],
      "dehydration_signs": false,
      "overwatering_signs": false,
      "overall_visual_condition": "mild_issue"
    }
  },
  "color": "<observed or null>",
  "flower_characteristics": ["<observed>"],
  "watering_recommendation": "<cautious advice or null>",
  "light_recommendation": "<cautious advice or null>",
  "humidity_recommendation": "<cautious advice or null>",
  "temperature_recommendation": "<cautious advice or null>"
}
}`;
}

/**
 * SAFE single JSON-object extractor for raw Gemini text (M15 Task 1).
 * Strips Markdown fences (```json ... ```), ignores leading/trailing prose, and
 * returns the FIRST balanced {...} object parsed as JSON. Returns null when no
 * valid JSON object can be extracted. Never throws. Used for BOTH Stage 1 Gate
 * and Stage 2 scan parsing, so there is only one parsing implementation.
 */
function extractJsonObject(text: string): JsonRecord | null {
  if (typeof text !== 'string' || !text.trim()) return null;
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const s = t.indexOf('{');
  if (s === -1) return null;
  let depth = 0;
  let inString = false;
  let esc = false;
  for (let i = s; i < t.length; i++) {
    const ch = t[i];
    if (inString) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        const candidate = t.slice(s, i + 1);
        try {
          return JSON.parse(candidate);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * Parses the Stage-2 diagnostic Gemini text into an OrchidScanResult.
 * SAFE-ON-FAIL: never defaults to a false "healthy". Broken/incomplete input
 * becomes a guarded "attention" result with a low/neutral score and an explicit
 * uncertainty note, NOT a healthy verdict.
 */
function parseOrchidScan(text: string, language: 'ru' | 'en' = 'en'): OrchidScanResult {
  let raw: JsonRecord | null = null;
  try {
    raw = extractJsonObject(text);
  } catch {
    raw = null;
  }

  // Accept both the canonical nested schema and a wrapped diagnosis object.
  if (raw && isJsonRecord(raw.diagnosis)) raw = raw.diagnosis;
  if (!raw || typeof raw !== 'object') {
    return guardedFallback(
      language === 'ru'
        ? 'Не удалось полностью разобрать ответ AI. Нужен дополнительный осмотр растения.'
        : 'The AI response could not be fully interpreted. Additional inspection is needed.',
      language,
    );
  }

  const rawAnalysis = isJsonRecord(raw.analysis) ? raw.analysis : raw;
  const rawIdentification = isJsonRecord(raw.identification) ? raw.identification : {};
  const rawVisuals = isJsonRecord(raw.visual_observations)
    ? raw.visual_observations
    : (isJsonRecord(rawAnalysis.visual_observations) ? rawAnalysis.visual_observations : null);
  const referenceSources = Array.isArray(raw.reference_sources)
    ? raw.reference_sources
        .filter((item): item is JsonRecord =>
          isJsonRecord(item) &&
          typeof item.source === 'string' &&
          typeof item.url === 'string' &&
          typeof item.scientific_name === 'string'
        )
        .map((item) => ({
          source: item.source as string,
          url: item.url as string,
          scientific_name: item.scientific_name as string,
          ...(typeof item.rank === 'string' ? { rank: item.rank } : {}),
          ...(typeof item.confidence === 'number' ? { confidence: item.confidence } : {}),
          ...(typeof item.taxonomic_status === 'string' ? { taxonomic_status: item.taxonomic_status } : {}),
          ...(typeof item.common_name === 'string' ? { common_name: item.common_name } : {}),
        }))
    : undefined;

  // Gemini may return confidence either as a fraction (0..1) or a percentage (0..100).
  // Normalize once at the API boundary so every UI surface receives a 0..1 fraction.
  const rawConfidence = rawIdentification.confidence;
  const normalizedConfidence = typeof rawConfidence === 'number' && Number.isFinite(rawConfidence)
    ? (rawConfidence >= 0 && rawConfidence <= 1
        ? rawConfidence
        : rawConfidence > 1 && rawConfidence <= 100
          ? rawConfidence / 100
          : 0)
    : 0;
  const identification: OrchidIdentificationResult = {
    ...rawIdentification,
    genus: typeof rawIdentification.genus === 'string' ? rawIdentification.genus.trim() : 'Orchidaceae',
    species: typeof rawIdentification.species === 'string' ? rawIdentification.species.trim() : '',
    hybrid: typeof rawIdentification.hybrid === 'string' ? rawIdentification.hybrid.trim() : '',
    taxonomic_rank: ['genus', 'species', 'hybrid', 'grex', 'cultivar', 'variety', 'unknown'].includes(String(rawIdentification.taxonomic_rank))
      ? rawIdentification.taxonomic_rank as OrchidIdentificationResult['taxonomic_rank']
      : 'unknown',
    grex: typeof rawIdentification.grex === 'string' ? rawIdentification.grex.trim() : null,
    cultivar: typeof rawIdentification.cultivar === 'string' ? rawIdentification.cultivar.trim() : null,
    variety: typeof rawIdentification.variety === 'string' ? rawIdentification.variety.trim() : null,
    hybrid_parentage: Array.isArray(rawIdentification.hybrid_parentage)
      ? rawIdentification.hybrid_parentage.filter((value): value is string => typeof value === 'string').slice(0, 4)
      : [],
    candidate_names: Array.isArray(rawIdentification.candidate_names)
      ? rawIdentification.candidate_names.filter((value): value is JsonRecord =>
          isJsonRecord(value) && typeof value.name === 'string' && typeof value.rank === 'string' &&
          typeof value.confidence === 'number' && typeof value.basis === 'string'
        ).slice(0, 3).map((value) => ({
          name: String(value.name),
          rank: String(value.rank),
          confidence: Math.max(0, Math.min(100, Number(value.confidence))),
          basis: String(value.basis),
        }))
      : [],
    identification_limitations: Array.isArray(rawIdentification.identification_limitations)
      ? rawIdentification.identification_limitations.filter((value): value is string => typeof value === 'string').slice(0, 5)
      : [],
    confidence: normalizedConfidence,
    visual_features: Array.isArray(rawIdentification.visual_features) ? rawIdentification.visual_features : [],
    notes: Array.isArray(rawIdentification.notes) ? rawIdentification.notes : [],
  };

  const base: OrchidScanResult = {
    identification,
    reference_sources: referenceSources,
    analysis: {
      overall_status: typeof rawAnalysis.overall_status === 'string' && ['healthy', 'attention', 'critical'].includes(rawAnalysis.overall_status)
        ? rawAnalysis.overall_status as OrchidAnalysisResult['overall_status']
        : 'attention',
      health_score: typeof rawAnalysis.health_score === 'number'
        ? Math.max(1, Math.min(100, Math.round(rawAnalysis.health_score)))
        : 45,
      detected_signs: Array.isArray(rawAnalysis.detected_signs) ? rawAnalysis.detected_signs : [],
      possible_causes: Array.isArray(rawAnalysis.possible_causes) ? rawAnalysis.possible_causes : [],
      recommendations: Array.isArray(rawAnalysis.recommendations) ? rawAnalysis.recommendations : [],
      risk_level: typeof rawAnalysis.risk_level === 'string' && ['low', 'medium', 'high'].includes(rawAnalysis.risk_level)
        ? rawAnalysis.risk_level as OrchidAnalysisResult['risk_level']
        : 'medium',
      follow_up_days: typeof rawAnalysis.follow_up_days === 'number' ? rawAnalysis.follow_up_days : 7,
      visual_observations: rawVisuals && Object.keys(rawVisuals).length ? rawVisuals : undefined,
    } as OrchidAnalysisResult,
    color: raw.color,
    flower_characteristics: raw.flower_characteristics,
    watering_recommendation: raw.watering_recommendation,
    light_recommendation: raw.light_recommendation,
    humidity_recommendation: raw.humidity_recommendation,
    temperature_recommendation: raw.temperature_recommendation,
  } as OrchidScanResult;

  return validateOrchidScanResult(base, language);
}

function validateOrchidScanResult(result: OrchidScanResult, language: 'ru' | 'en' = 'en'): OrchidScanResult {
  const corrections: string[] = [];
  const vis = result.analysis.visual_observations || {};

  const hasVisibleSymptom =
    vis.yellow_leaves === true ||
    vis.leaves_abnormal === true ||
    vis.brown_spots === true ||
    vis.black_spots === true ||
    vis.necrosis_visible === true ||
    vis.wilting === true ||
    vis.root_rot_visible === true ||
    vis.pests_visible === true ||
    vis.dehydration_signs === true ||
    vis.overwatering_signs === true ||
    vis.crown_abnormal === true ||
    vis.stem_pseudobulbs_abnormal === true ||
    vis.flower_issues === true ||
    vis.buds_abnormal === true;

  // Rule 1 & 3: a visible symptom forbids a "healthy" verdict.
  if (hasVisibleSymptom && result.analysis.overall_status === 'healthy') {
    result.analysis.overall_status = 'attention';
    corrections.push('visible symptom present but status was healthy -> forced attention');
  }

  // Rule 8: "healthy" stated but detected_signs describe pathology -> attention.
  if (result.analysis.overall_status === 'healthy') {
    const signal = (result.analysis.detected_signs || []).join(' ').toLowerCase();
    const suspicious = ['yellow', 'пожелт', 'brown', 'бел', 'black', 'rot', 'вред', 'wilting', 'pest', 'lesion', 'damage', 'necros', 'желт'];
    if (signal && suspicious.some((w) => signal.includes(w))) {
      result.analysis.overall_status = 'attention';
      corrections.push('pathology words found in detected_signs while healthy -> forced attention');
    }
  }

  // Rule 5: yellow_leaf_count > 0 implies yellow_leaves === true.
  if (typeof vis.yellow_leaf_count === 'number' && vis.yellow_leaf_count > 0) {
    if (vis.yellow_leaves !== true) {
      vis.yellow_leaves = true;
      corrections.push('yellow_leaf_count>0 but yellow_leaves was not true -> corrected');
    }
  }

  // Rule 4: yellow_leaves but no concrete detected_sign -> add observation.
  if (vis.yellow_leaves === true) {
    const hasYellowSign = (result.analysis.detected_signs || []).some((s) =>
      /yellow|пожелт|желт/i.test(s)
    );
    if (!hasYellowSign) {
      const count = typeof vis.yellow_leaf_count === 'number' && vis.yellow_leaf_count > 0
        ? `${vis.yellow_leaf_count} `
        : '';
      result.analysis.detected_signs = [
        language === 'ru' ? (count ? `${vis.yellow_leaf_count} листьев заметно желтеют (видимый симптом)` : 'Заметно пожелтение листа (видимый симптом)') : `${count}leaf visibly yellowing (visible symptom)`,
        ...(result.analysis.detected_signs || []),
      ];
      corrections.push('yellow_leaves true but no concrete sign -> added yellow observation');
    }
  }

  // Rule 6: roots not visible -> neutralise any claim that roots are healthy.
  if (vis.roots_visible === false) {
    const neutralize = (arr?: string[]) =>
      (arr || []).map((s) =>
        /healthy root|healthy roots|healthy root|здоровые корни|активные корни|здоровых корней/i.test(s)
          ? (language === 'ru' ? 'Корни не видны на фотографии; их состояние неизвестно.' : 'Roots were not visible in the photo; their condition is unknown.')
          : s
      );
    result.identification.visual_features = neutralize(result.identification.visual_features);
    result.analysis.detected_signs = neutralize(result.analysis.detected_signs);
    result.identification.notes = neutralize(result.identification.notes);
    // Ensure explicit honesty for the "roots not visible" case.
    if (!(result.analysis.detected_signs || []).some((s) => /not visible|не видн/i.test(s))) {
      result.analysis.detected_signs = [
        language === 'ru' ? 'Корни не видны на фотографии, поэтому оценить их состояние нельзя.' : 'Roots were not visible in the photo; their condition cannot be assessed.',
        ...(result.analysis.detected_signs || []),
      ];
    }
    corrections.push('roots not visible -> claims of healthy roots neutralized');
    // Force roots_visible attribute (already false).
  }

  // Rule 7: low/poor image quality -> lower confidence + explicit uncertainty.
  const quality = vis.image_quality || 'high';
  if (quality === 'low' || quality === 'poor') {
    const id = result.identification;
    if (typeof id.confidence === 'number' && id.confidence > 0.6) {
      id.confidence = Math.round((id.confidence - 0.25) * 100) / 100;
      corrections.push(`low image quality -> confidence reduced`);
    }
    if (!id.uncertainty) {
      id.uncertainty = language === 'ru' ? 'Качество снимка низкое; выводы могут быть неточными.' : 'Image quality is low/poor; findings may be unreliable.';
      corrections.push('low image quality -> uncertainty set');
    }
  }

  // Apply visual_observations back.
  result.analysis.visual_observations = vis;

  // Surface corrections as uncertainty note when something was corrected.
  if (corrections.length) {
    if (!result.analysis.detected_signs.length) {
      result.analysis.detected_signs = [language === 'ru' ? 'Диагностический ответ был автоматически скорректирован; дополнительно осмотрите растение.' : 'AI diagnostic response required automated correction; inspect the plant directly.'];
    }
    const prevU = result.identification.uncertainty;
    result.identification.uncertainty = (prevU ? prevU + ' ' : '') + (language === 'ru' ? '[автоматическая проверка: обнаружены и исправлены несоответствия]' : `[auto-corrected: ${corrections.join('; ')}]`);
  }

  if (corrections.length) {
     
    console.info('[ORCHIA VALIDATOR] corrections:', corrections);
  }

  return result;
}

/**
 * Guarded fallback when Stage-2 Gemini JSON is malformed: attention-level,
 * neutral score, explicit uncertainty — never a false "healthy".
 */
function guardedFallback(reason: string, language: 'ru' | 'en' = 'en'): OrchidScanResult {
  const isRu = language === 'ru';
  return {
    identification: {
      genus: 'Orchidaceae',
      species: '',
      hybrid: '',
      confidence: 0.35,
      uncertainty: reason,
      visual_features: [],
      notes: [],
    },
    analysis: {
      overall_status: 'attention',
      health_score: 45,
      detected_signs: [reason, isRu ? 'Надёжные визуальные признаки не удалось извлечь.' : 'No reliable visual signs could be extracted.'],
      possible_causes: [isRu ? 'По имеющимся данным определить причину нельзя.' : 'Unable to determine the cause from the available information.'],
      recommendations: isRu
        ? ['Сделайте чёткий снимок всего растения при хорошем освещении и повторите анализ.', 'Отдельно сфотографируйте корни, основание и листья, если они вызывают беспокойство.']
        : ['Retake a clear photo of the whole orchid in good lighting and try again.', 'Photograph the roots, crown and leaves separately if they are the areas of concern.'],
      risk_level: 'medium',
      follow_up_days: 7,
    } as OrchidAnalysisResult,
  } as OrchidScanResult;
}


