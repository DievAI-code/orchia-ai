import { AIProvider, AIProviderResponse, AIProviderType, CarePlanResult, ChatMessage, DiagnosticResult, OrchidAnalysisResult, OrchidIdentificationResult, PlantContext, RootAnalysisResult } from './types';
import { GeminiProvider } from './geminiProvider';
import { OllamaProvider } from './ollamaProvider';
import { MockProvider } from './mockProvider';
import { logAISecure } from './errors';

export class AIRouter {
  private gemini: GeminiProvider;
  private ollama: OllamaProvider;
  private mock: MockProvider;
  private currentPreference: AIProviderType = 'auto';

  constructor() {
    this.gemini = new GeminiProvider('gemini-2.5-flash');
    this.ollama = new OllamaProvider('http://localhost:11434', 'llama3.2-vision:latest');
    this.mock = new MockProvider();
  }

  setPreference(type: AIProviderType) {
    this.currentPreference = type;
  }

  getPreference(): AIProviderType {
    return this.currentPreference;
  }

  async testGemini(): Promise<DiagnosticResult> {
    return this.gemini.testConnection();
  }

  async testGeminiVision(imageBase64?: string, mimeType?: string): Promise<DiagnosticResult> {
    return this.gemini.testVision(imageBase64, mimeType);
  }

  async testOllama(): Promise<DiagnosticResult> {
    return this.ollama.testConnection();
  }

  private async executeWithFallback<T>(
    operationName: string,
    execute: (provider: AIProvider) => Promise<AIProviderResponse<T>>
  ): Promise<AIProviderResponse<T>> {
    if (this.currentPreference === 'gemini') {
      return execute(this.gemini);
    }
    if (this.currentPreference === 'ollama') {
      return execute(this.ollama);
    }
    if (this.currentPreference === 'mock') {
      return execute(this.mock);
    }

    // Auto strategy: Gemini (primary) -> Ollama (secondary) -> Mock (tertiary fallback)
    try {
      return await execute(this.gemini);
    } catch (geminiError: any) {
      logAISecure({
        provider: 'gemini',
        operation: `${operationName}_FAILED_TRYING_FALLBACK`,
        success: false,
        error: geminiError,
      });

      // Try local Ollama
      try {
        const isOllamaUp = await this.ollama.isConfigured();
        if (isOllamaUp) {
          const res = await execute(this.ollama);
          res.fallbackUsed = true;
          return res;
        }
      } catch (ollamaErr) {
        // Fall through to mock
      }

      // Final deterministic graceful fallback for user UX
      const mockRes = await execute(this.mock);
      mockRes.fallbackUsed = true;
      return mockRes;
    }
  }

  async chat(messages: ChatMessage[], plantContext?: PlantContext): Promise<AIProviderResponse<string>> {
    return this.executeWithFallback('chat', (p) => p.chat(messages, plantContext));
  }

  async identifyOrchid(imageBase64: string, mimeType: string = 'image/jpeg'): Promise<AIProviderResponse<OrchidIdentificationResult>> {
    return this.executeWithFallback('identifyOrchid', (p) => p.identifyOrchid(imageBase64, mimeType));
  }

  async analyzeOrchid(imageBase64: string, mimeType: string = 'image/jpeg', plantContext?: PlantContext): Promise<AIProviderResponse<OrchidAnalysisResult>> {
    return this.executeWithFallback('analyzeOrchid', (p) => p.analyzeOrchid(imageBase64, mimeType, plantContext));
  }

  async analyzeRoots(imageBase64: string, mimeType: string = 'image/jpeg', plantContext?: PlantContext): Promise<AIProviderResponse<RootAnalysisResult>> {
    return this.executeWithFallback('analyzeRoots', (p) => p.analyzeRoots(imageBase64, mimeType, plantContext));
  }

  async generateCarePlan(plantContext: PlantContext): Promise<AIProviderResponse<CarePlanResult>> {
    return this.executeWithFallback('generateCarePlan', (p) => p.generateCarePlan(plantContext));
  }
}

export const aiRouter = new AIRouter();