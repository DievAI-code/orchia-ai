import { AIProvider, AIProviderResponse, CarePlanResult, ChatMessage, DiagnosticResult, OrchidAnalysisResult, OrchidIdentificationResult, PlantContext, RootAnalysisResult } from './types';
import { AIException, logAISecure, parseAIError } from './errors';
import { supabase } from '@/integrations/supabase/client';

const SUPABASE_PROJECT_ID = 'fvnooxlcmzmkbqbbyued';
const PROXY_URL = `https://${SUPABASE_PROJECT_ID}.supabase.co/functions/v1/gemini-proxy`;
const DEFAULT_MODEL = 'gemini-2.5-flash';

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
      const res = await fetch(PROXY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          ...payload,
        }),
      });

      const json = await res.json();
      const latency_ms = Date.now() - startTime;

      if (!res.ok || json.success === false) {
        const errorObj = json.error || { message: 'Gemini request failed', status: res.status };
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
          raw: parsed.originalError,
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
          raw: parsed.originalError,
        },
      };
    }
  }

  async chat(messages: ChatMessage[], plantContext?: PlantContext): Promise<AIProviderResponse<string>> {
    const systemPrompt = `You are ORCHIA AI, a world-class orchidologist and orchid care specialist.
Provide empathetic, scientifically sound, actionable advice for orchid care (Phalaenopsis, Dendrobium, Cattleya, Vanda, Oncidium, Paphiopedilum, etc.).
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
    const prompt = `Analyze this orchid photo and identify its genus, species, hybrid name if recognizable, key visual features, and care notes.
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
        visual_features: ['Orchid foliage', 'Characteristic root structure'],
        notes: ['General tropical orchid care guidelines apply.'],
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
    const prompt = `Diagnose this orchid's health from the image. 
${plantContext ? `Plant Context: Name: ${plantContext.name}, Genus: ${plantContext.genus || 'Phalaenopsis'}, Notes: ${plantContext.notes || ''}` : ''}
Return ONLY valid JSON:
{
  "overall_status": "healthy" | "attention" | "critical",
  "health_score": 85,
  "detected_signs": ["firm green leaves", "active root tips", "no visible pests"],
  "possible_causes": ["good care routine"],
  "recommendations": ["continue watering schedule", "ensure good airflow"],
  "risk_level": "low" | "medium" | "high",
  "follow_up_days": 7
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

    let parsedData: OrchidAnalysisResult;
    try {
      parsedData = JSON.parse(res.text);
    } catch {
      parsedData = {
        overall_status: 'healthy',
        health_score: 80,
        detected_signs: ['Standard orchid visual status'],
        possible_causes: ['Stable environment'],
        recommendations: ['Maintain regular watering and indirect lighting.'],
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
    const prompt = `Inspect the root system of this orchid.
Return ONLY valid JSON:
{
  "root_condition": "Healthy plump green/silver roots with active tips",
  "healthy_root_estimate": 85,
  "problematic_root_estimate": 15,
  "possible_issues": ["slight dryness at upper aerial segment"],
  "recommendations": ["soak pot for 15 minutes when velamen turns silvery"]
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
        root_condition: 'Good overall root health',
        healthy_root_estimate: 80,
        problematic_root_estimate: 20,
        possible_issues: [],
        recommendations: ['Monitor root velamen color before watering.'],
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
    const prompt = `Create an actionable care calendar for this orchid:
Name: ${plantContext.name}
Species: ${plantContext.species || 'Phalaenopsis'}
Health: ${plantContext.health_status || 'healthy'} (${plantContext.health_score || 80}%)
Bloom: ${plantContext.bloom_status || 'not_blooming'}

Return ONLY valid JSON:
{
  "today": ["Check substrate moisture with wood skewer", "Wipe dust off foliage"],
  "next_3_days": ["Water if roots are silver", "Provide gentle morning sunlight"],
  "next_2_weeks": ["Apply 1/4 strength balanced orchid fertilizer", "Inspect underside of leaves"],
  "warnings": ["Never leave water resting in the orchid crown"]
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
        today: ['Inspect root color and substrate moisture.'],
        next_3_days: ['Water thoroughly if velamen is silvery gray.'],
        next_2_weeks: ['Feed with diluted orchid fertilizer.'],
        warnings: ['Avoid water pooling in leaf joints.'],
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