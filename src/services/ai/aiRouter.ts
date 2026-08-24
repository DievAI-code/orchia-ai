import { AIProvider, AIProviderResponse, AIProviderType, CarePlanResult, ChatMessage, DiagnosticResult, OrchidAnalysisResult, OrchidIdentificationResult, PlantContext, RootAnalysisResult } from './types';
import { GeminiProvider } from './geminiProvider';
import { MockProvider } from './mockProvider';
import { AIException, logAISecure } from './errors';

export class AIRouter {
  private gemini: GeminiProvider;
  private mock: MockProvider;
  private currentPreference: AIProviderType = 'auto';

  constructor() {
    this.gemini = new GeminiProvider('gemini-2.5-flash');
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

  private async executeWithFallback<T>(
    operationName: string,
    execute: (provider: AIProvider) => Promise<AIProviderResponse<T>>
  ): Promise<AIProviderResponse<T>> {
    if (this.currentPreference === 'mock') {
      return execute(this.mock);
    }

    try {
      return await execute(this.gemini);
    } catch (geminiError: any) {
      logAISecure({
        provider: 'gemini',
        operation: `${operationName}_FAILED`,
        success: false,
        error: geminiError,
      });

      // In development mode with explicit mock preference or demo, allow fallback; otherwise surface genuine error
      if (this.currentPreference === 'auto' && (import.meta.env?.DEV || import.meta.env?.VITE_AI_DEBUG === 'true')) {
        const mockRes = await execute(this.mock);
        mockRes.fallbackUsed = true;
        return mockRes;
      }

      throw new AIException({
        provider: 'gemini',
        code: 'AI_UNAVAILABLE',
        message: 'ORCHIA AI is temporarily unavailable. Please try again.',
        retryable: true,
        originalError: geminiError,
      });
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