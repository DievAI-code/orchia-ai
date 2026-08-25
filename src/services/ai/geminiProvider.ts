import { AIProvider, AIProviderResponse, CarePlanResult, ChatMessage, DiagnosticResult, OrchidAnalysisResult, OrchidIdentificationResult, PlantContext, RootAnalysisResult } from './types';
import { AIException, logAISecure, parseAIError } from './errors';
import { supabase } from '@/integrations/supabase/client';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const PROXY_URL = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/gemini-proxy` : '';
const DEFAULT_MODEL = 'gemini-2.5-flash';

function getLanguageInstruction(lang?: string): string {
  const isRu = lang === 'ru' || (!lang && typeof localStorage !== 'undefined' && localStorage.getItem('orchia-language') !== 'en');
  return isRu 
    ? 'IMPORTANT: The user interface is in Russian. Respond and write all analyses, advice, and recommendations in fluent, natural Russian.'
    : 'IMPORTANT: The user interface is in English. Respond in clear, natural English.';
}

export class GeminiProvider implements AIProvider {
  public name: 'gemini' = 'gemini';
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

  private async callProxy(payload: any): Promise<any> {
    const startTime = Date.now();
    try {
      // Get current Supabase session token if available
      let authHeaderValue = '';
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          authHeaderValue = `Bearer ${session.access_token}`;
        }
      } catch {
        // Fallback to anon mode
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (authHeaderValue) {
        headers['Authorization'] = authHeaderValue;
      }

      const res = await fetch(PROXY_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: this.model,
          ...payload,
        }),
      });

      const json = await res.json();
      const latency_ms = Date.now() - startTime;

      if (!res.ok || json.success === false) {
        const errorObj = json.error || { message: 'AI service temporarily unavailable', status: res.status };
        const parsed = parseAIError(errorObj, 'gemini');
        logAISecure({
          provider: 'gemini',
          operation: payload.action || 'generateContent',
          model: this.model,
          latency_ms,
          success: false,
          error: parsed,
        });
        throw new AIException(parsed);
      }

      logAISecure({
        provider: 'gemini',
        operation: payload.action || 'generateContent',
        model: this.model,
        latency_ms,
        success: true,
      });

      return { ...json, latency_ms };
    } catch (err: any) {
      if (err instanceof AIException) throw err;
      const parsed = parseAIError(err, 'gemini');
      logAISecure({
        provider: 'gemini',
        operation: payload.action || 'generateContent',
        model: this.model,
        latency_ms: Date.now() - startTime,
        success: false,
        error: parsed,
      });
      throw new AIException(parsed);
    }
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
    } catch (err: any) {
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
    } catch (err: any) {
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

  async chat(messages: ChatMessage[], plantContext?: PlantContext): Promise<AIProviderResponse<string>> {
    const langNote = getLanguageInstruction();
    const systemPrompt = `You are ORCHIA AI, a world-class orchidologist and orchid care specialist.
Provide empathetic, scientifically sound, actionable advice for orchid care (Phalaenopsis, Dendrobium, Cattleya, Vanda, Oncidium, Paphiopedilum, etc.).
${langNote}
${plantContext ? `Current Orchid Context:\nName: ${plantContext.name}\nSpecies: ${plantContext.species || 'Orchid'}\nHealth: ${plantContext.health_status || 'Unknown'} (${plantContext.health_score || 0}%)\nBloom: ${plantContext.bloom_status || 'unknown'}` : ''}`;

    const formattedContents = messages.map((m) => {
      const parts: any[] = [];
      if (m.attachments) {
        for (const att of m.attachments) {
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
      parts.push({ text: m.content });
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const res = await this.callProxy({
      systemInstruction: systemPrompt,
      contents: formattedContents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1024,
      },
    });

    return {
      data: res.text,
      provider: 'gemini',
      model: this.model,
      latency_ms: res.latency_ms,
    };
  }

  async identifyOrchid(imageBase64: string, mimeType: string): Promise<AIProviderResponse<OrchidIdentificationResult>> {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const langNote = getLanguageInstruction();
    const prompt = `Analyze this orchid photo and identify its genus, species, hybrid name if recognizable, key visual features, and care notes.
${langNote}
Return ONLY valid JSON matching this schema:
{
  "genus": "Phalaenopsis",
  "species": "amabilis",
  "hybrid": "Harlequin",
  "confidence": 0.94,
  "visual_features": ["mottled leaves", "white-purple flowers with dark lip", "healthy aerial roots"],
  "notes": ["Requires bright indirect light", "Water when roots turn silvery-gray"]
}`;

    const res = await this.callProxy({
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
      parsedData = JSON.parse(res.text);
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

  async analyzeOrchid(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<OrchidAnalysisResult>> {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const langNote = getLanguageInstruction();
    const prompt = `Diagnose this orchid's health from the image.
${langNote}
${plantContext ? `Plant Context: Name: ${plantContext.name}, Genus: ${plantContext.genus || 'Phalaenopsis'}, Notes: ${plantContext.notes || ''}` : ''}
Return ONLY valid JSON:
{
  "overall_status": "healthy" | "attention" | "critical",
  "health_score": 85,
  "detected_signs": ["плотные зеленые листья", "активные кончики корней", "нет вредителей"],
  "possible_causes": ["правильный полив и освещение"],
  "recommendations": ["поддерживать текущий график полива", "обеспечить циркуляцию воздуха"],
  "risk_level": "low" | "medium" | "high",
  "follow_up_days": 7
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

    let parsedData: OrchidAnalysisResult;
    try {
      parsedData = JSON.parse(res.text);
    } catch {
      parsedData = {
        overall_status: 'healthy',
        health_score: 80,
        detected_signs: ['Стабильное визуальное состояние орхидеи'],
        possible_causes: ['Благоприятный микроклимат'],
        recommendations: ['Соблюдайте регулярный полив и яркий рассеянный свет.'],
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
}