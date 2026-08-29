import { AIProvider, AIProviderResponse, CarePlanResult, ChatMessage, DiagnosticResult, OrchidAnalysisResult, OrchidIdentificationResult, OrchidScanResult, PlantContext, RootAnalysisResult, WateringAISuggestion } from './types';
import { AIException, logAISecure, parseAIError } from './errors';
import { supabase } from '@/integrations/supabase/client';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const PROXY_URL = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/gemini-proxy` : '';
const DEFAULT_MODEL = 'gemini-3.6-flash';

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
${plantContext ? `Current Orchid Context:\nName: ${plantContext.name}\nSpecies: ${plantContext.species || 'Orchid'}\nHealth: ${plantContext.health_status || 'Unknown'} (${plantContext.health_score || 0}%)\nBloom: ${plantContext.bloom_status || 'unknown'}` : ''}
${plantContext?.orchidKnowledge ? `\nUse the following curated botanical facts only when relevant to the question:\n${plantContext.orchidKnowledge}` : ''}`;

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
      action: 'chat',
      systemInstruction: systemPrompt,
      contents: formattedContents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 2048,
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

  async scanOrchid(imageBase64: string, mimeType: string): Promise<AIProviderResponse<OrchidScanResult>> {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const langNote = getLanguageInstruction();
    const prompt = `Analyze this single orchid photo and return BOTH botanical identification AND a health diagnosis in ONE structured JSON object.

## VISUAL DIAGNOSTIC PROTOCOL
You MUST first perform a careful visual observation of the photo, then decide on health. Do not jump to a verdict.

LEAVES: green / yellow / pale / brown / black; count clearly discolored leaves if visible; spots (brown, black, yellow), wet-looking lesions, dry lesions; wilting, wrinkling, curling, soft tissue, necrosis, abnormal yellowing, sunburn, mechanical damage, leaf loss.
ROOTS: healthy green/silver roots, brown/black/mushy/dry roots, visible root rot, root loss, or roots NOT visible.
STEM / CROWN: healthy, damaged, dark, soft, rot signs, wounds, discoloration.
FLOWERS / BUDS: healthy, wilting, spots, abnormal dropping, abnormal development.
PESTS: scale, mealybugs, mites, visible insects, webbing.
Possible underlying stresses to CONSIDER (as hypotheses only): overwatering, underwatering, root problems, nutrient deficiency, sunburn, fungal-like signs, bacterial-like signs, pests, mechanical damage, natural aging.

Distinguish a VISUALLY DETECTED SIGN from a PRESUMED CAUSE. Never state a presumed cause as a fact.

## HONESTY RULES
- Identification: use the photo as the ONLY source. Do NOT invent a species.
- If the photo is blurry, cropped, dark, or the flower/keys are not clearly visible, set low confidence and explain why in "uncertainty".
- "genus"/"species" may be generic (e.g. "Orchidaceae", "species uncertain") when confident identification is not possible.
- "common_name" is optional; omit or leave empty if unknown.
- Health: this is a VISUAL assessment, not a medical diagnosis. Use cautious wording: "possible", "likely", "signs consistent with". Do NOT present findings as confirmed facts.

## ANTI-FALSE-HEALTHY RULES
RULE A: If at least one clearly problem sign is visible (yellow leaf, brown/black lesion, severe wilting, obvious rot, obvious pest infestation, major dehydration), you MUST NOT return "healthy"; lower health_score and set analysis.overall_status="attention" or "critical", and explain the sign in detected_signs.
RULE B: If a yellow leaf is visible, set visual_observations.yellow_leaves=true and estimate yellow_leaf_count when possible.
RULE C: If the cause cannot be confirmed from the photo, do NOT invent one. Say the sign is visible and list possible causes, e.g. "visible yellowing; possible causes include natural aging, watering stress, root issues, or nutrient imbalance — cannot be confirmed from this image alone."
RULE D: If roots are not visible, do NOT imply they are healthy; set visual_observations.roots_visible=false and do not claim roots are fine.
RULE E: health_score must be consistent with what you actually observe: no visible problems -> high (85-100); minor cosmetic issues -> moderate reduction; notable symptoms -> substantial reduction; severe rot/pests/dehydration -> low (<=70).
RULE F: Prefer the cautious wording for every finding you are not certain about.

${langNote}
Return ONLY valid JSON matching this schema:
{
  "identification": {
    "genus": "Phalaenopsis",
    "species": "amabilis",
    "hybrid": "Harlequin",
    "confidence": 0.94,
    "common_name": "Moon Orchid",
    "uncertainty": "low" ,
    "visual_features": ["mottled leaves", "white-purple flowers with dark lip", "healthy aerial roots"],
    "notes": ["Requires bright indirect light", "Water when roots turn silvery-gray"]
  },
  "analysis": {
    "overall_status": "healthy",
    "health_score": 85,
    "detected_signs": ["плотные зеленые листья", "активные кончики корней", "нет вредителей"],
    "possible_causes": ["правильный полив и освещение"],
    "recommendations": ["поддерживать текущий график полива", "обеспечить циркуляцию воздуха"],
    "risk_level": "low",
    "follow_up_days": 7,
    "visual_observations": {
      "yellow_leaves": false,
      "yellow_leaf_count": 0,
      "brown_spots": false,
      "black_spots": false,
      "wilting": false,
      "wrinkling": false,
      "root_rot_visible": false,
      "roots_visible": true,
      "pests_visible": false,
      "sunburn_signs": false,
      "fungal_like_signs": false,
      "bacterial_like_signs": false,
      "dehydration_signs": false,
      "overwatering_signs": false,
      "overall_visual_condition": "healthy"
    }
  },
  "color": "white with purple lip",
  "flower_characteristics": ["multi-flowered arching spike", "waxy petals"],
  "watering_recommendation": "Water when roots turn silvery-gray",
  "light_recommendation": "Bright indirect light",
  "humidity_recommendation": "Maintain 50-70% ambient humidity",
  "temperature_recommendation": "18-24°C with slight night drop"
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
      // NOTE: gemini-3.6-flash does not accept responseMimeType: application/json
      // together with an inline image (it requires a responseSchema and rejects
      // JSON mode for vision) -> Gemini would return HTTP 400. We keep the prompt's
      // "Return ONLY valid JSON" instruction and parse the text response below.
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2048,
      },
    });

    let parsed: OrchidScanResult;
    try {
      const raw = JSON.parse(res.text);
      const rawAnalysis = raw.analysis || {};
      const rawVisuals = raw.visual_observations || rawAnalysis.visual_observations || null;
      parsed = {
        identification: raw.identification || {},
        analysis: {
          overall_status: ['healthy', 'attention', 'critical'].includes(rawAnalysis.overall_status)
            ? rawAnalysis.overall_status
            : 'healthy',
          health_score: typeof rawAnalysis.health_score === 'number' ? rawAnalysis.health_score : 80,
          detected_signs: Array.isArray(rawAnalysis.detected_signs) ? rawAnalysis.detected_signs : [],
          possible_causes: Array.isArray(rawAnalysis.possible_causes) ? rawAnalysis.possible_causes : [],
          recommendations: Array.isArray(rawAnalysis.recommendations) ? rawAnalysis.recommendations : [],
          risk_level: ['low', 'medium', 'high'].includes(rawAnalysis.risk_level) ? rawAnalysis.risk_level : 'low',
          follow_up_days: typeof rawAnalysis.follow_up_days === 'number' ? rawAnalysis.follow_up_days : 7,
          visual_observations: rawVisuals
            ? (Object.keys(rawVisuals).length ? rawVisuals : undefined)
            : undefined,
        } as OrchidAnalysisResult,
        color: raw.color,
        flower_characteristics: raw.flower_characteristics,
        watering_recommendation: raw.watering_recommendation,
        light_recommendation: raw.light_recommendation,
        humidity_recommendation: raw.humidity_recommendation,
        temperature_recommendation: raw.temperature_recommendation,
      } as OrchidScanResult;
    } catch {
      parsed = {
        identification: {
          genus: 'Phalaenopsis',
          species: 'Orchidaceae sp.',
          hybrid: 'Hybrid',
          confidence: 0.85,
          visual_features: ['Листва орхидеи', 'Характерная корневая система'],
          notes: ['Применяйте общие правила ухода за тропическими орхидеями.'],
        },
        analysis: {
          overall_status: 'healthy',
          health_score: 80,
          detected_signs: ['Стабильное визуальное состояние орхидеи'],
          possible_causes: ['Благоприятный микроклимат'],
          recommendations: ['Соблюдайте регулярный полив и яркий рассеянный свет.'],
          risk_level: 'low',
          follow_up_days: 7,
        },
      };
    }

    return {
      data: parsed,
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

  async recommendWatering(plantContext: PlantContext, recommendation?: { minIntervalDays: number; maxIntervalDays: number }): Promise<AIProviderResponse<WateringAISuggestion>> {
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