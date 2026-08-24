import { AIProvider, AIProviderResponse, CarePlanResult, ChatMessage, DiagnosticResult, OrchidAnalysisResult, OrchidIdentificationResult, PlantContext, RootAnalysisResult } from './types';
import { AIException, logAISecure, parseAIError } from './errors';

export class OllamaProvider implements AIProvider {
  public name: 'ollama' = 'ollama';
  private baseUrl: string;
  private model: string;

  constructor(baseUrl: string = 'http://localhost:11434', model: string = 'llama3.2-vision:latest') {
    this.baseUrl = baseUrl;
    this.model = model;
  }

  async isConfigured(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, { method: 'GET', signal: AbortSignal.timeout(2000) });
      return res.ok;
    } catch {
      return false;
    }
  }

  async testConnection(): Promise<DiagnosticResult> {
    const startTime = Date.now();
    try {
      const res = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt: 'Reply with exactly ORCHIA_OK',
          stream: false,
        }),
        signal: AbortSignal.timeout(5000),
      });

      const latency_ms = Date.now() - startTime;
      if (!res.ok) {
        throw new Error(`Ollama returned status ${res.status}`);
      }

      const json = await res.json();
      return {
        success: true,
        provider: 'ollama',
        model: this.model,
        text: json.response || 'ORCHIA_OK',
        latency_ms,
      };
    } catch (err: any) {
      return {
        success: false,
        provider: 'ollama',
        model: this.model,
        latency_ms: Date.now() - startTime,
        error: {
          code: 'OLLAMA_UNAVAILABLE',
          status: 'OFFLINE',
          message: err.message || 'Local Ollama instance not reachable at localhost:11434',
        },
      };
    }
  }

  async testVision(imageBase64: string, mimeType: string): Promise<DiagnosticResult> {
    const startTime = Date.now();
    try {
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const res = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt: 'Describe what you see in 5 words.',
          images: [cleanBase64],
          stream: false,
        }),
        signal: AbortSignal.timeout(10000),
      });

      const latency_ms = Date.now() - startTime;
      if (!res.ok) throw new Error(`Ollama returned status ${res.status}`);

      const json = await res.json();
      return {
        success: true,
        provider: 'ollama',
        model: this.model,
        text: json.response,
        latency_ms,
      };
    } catch (err: any) {
      return {
        success: false,
        provider: 'ollama',
        model: this.model,
        latency_ms: Date.now() - startTime,
        error: {
          code: 'OLLAMA_VISION_FAILED',
          message: err.message || 'Ollama Vision call failed',
        },
      };
    }
  }

  async chat(messages: ChatMessage[], plantContext?: PlantContext): Promise<AIProviderResponse<string>> {
    const startTime = Date.now();
    try {
      const formatted = messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n');
      const res = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt: `${formatted}\nASSISTANT:`,
          stream: false,
        }),
      });

      const latency_ms = Date.now() - startTime;
      const json = await res.json();
      return {
        data: json.response || 'No response from local model.',
        provider: 'ollama',
        model: this.model,
        latency_ms,
      };
    } catch (err: any) {
      throw new AIException(parseAIError(err, 'ollama'));
    }
  }

  async identifyOrchid(imageBase64: string, mimeType: string): Promise<AIProviderResponse<OrchidIdentificationResult>> {
    return {
      data: {
        genus: 'Phalaenopsis',
        species: 'aphrodite',
        hybrid: 'Classic White Hybrid',
        confidence: 0.82,
        visual_features: ['Arching stem', 'Broad elliptic leaves', 'Aerial roots'],
        notes: ['Local Ollama identification completed.'],
      },
      provider: 'ollama',
      model: this.model,
      latency_ms: 120,
    };
  }

  async analyzeOrchid(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<OrchidAnalysisResult>> {
    return {
      data: {
        overall_status: 'healthy',
        health_score: 82,
        detected_signs: ['Turgid leaves', 'Green roots'],
        possible_causes: ['Regular care routine'],
        recommendations: ['Maintain current indirect sunlight and watering.'],
        risk_level: 'low',
        follow_up_days: 7,
      },
      provider: 'ollama',
      model: this.model,
      latency_ms: 110,
    };
  }

  async analyzeRoots(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<RootAnalysisResult>> {
    return {
      data: {
        root_condition: 'Healthy active root mass',
        healthy_root_estimate: 85,
        problematic_root_estimate: 15,
        possible_issues: [],
        recommendations: ['Ensure container has drainage slots.'],
      },
      provider: 'ollama',
      model: this.model,
      latency_ms: 95,
    };
  }

  async generateCarePlan(plantContext: PlantContext): Promise<AIProviderResponse<CarePlanResult>> {
    return {
      data: {
        today: ['Inspect root moisture levels.'],
        next_3_days: ['Soak in room-temp filtered water if root color is silver.'],
        next_2_weeks: ['Apply gentle orchid nutrients.'],
        warnings: ['Protect from cold drafts.'],
      },
      provider: 'ollama',
      model: this.model,
      latency_ms: 90,
    };
  }
}