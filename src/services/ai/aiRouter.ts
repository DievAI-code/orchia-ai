import { AIProvider, AIProviderResponse, AIProviderType, CarePlanResult, ChatMessage, DiagnosticResult, DoctorConsultContext, OrchidAnalysisResult, OrchidIdentificationResult, OrchidScanPipelineResult, OrchidScanResult, PlantContext, RootAnalysisResult, ScanImageInput, WateringAISuggestion } from './types';
import { GeminiProvider } from './geminiProvider';
import { MockProvider } from './mockProvider';
import { AIException, logAISecure } from './errors';

export class AIRouter {
  private gemini: GeminiProvider;
  private mock: MockProvider;
  private currentPreference: AIProviderType = 'auto';

  constructor() {
    this.gemini = new GeminiProvider('gemini-3.6-flash');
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

  async chat(messages: ChatMessage[], plantContext?: PlantContext, language?: string): Promise<AIProviderResponse<string>> {
    return this.executeWithFallback('chat', (p) => p.chat(messages, plantContext));
  }

  async identifyOrchid(imageBase64: string, mimeType: string = 'image/jpeg', language?: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidIdentificationResult>> {
    return this.executeWithFallback('identifyOrchid', (p) => p.identifyOrchid(imageBase64, mimeType, knowledgeContext));
  }

  async analyzeOrchid(imageBase64: string, mimeType: string = 'image/jpeg', plantContext?: PlantContext, language?: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidAnalysisResult>> {
    return this.executeWithFallback('analyzeOrchid', (p) => p.analyzeOrchid(imageBase64, mimeType, plantContext, knowledgeContext));
  }

  async scanOrchid(imageBase64: string, mimeType: string = 'image/jpeg', language?: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanResult>> {
    return this.executeWithFallback('scanOrchid', (p) => p.scanOrchid(imageBase64, mimeType, knowledgeContext));
  }

  async scanOrchidWithGate(imageBase64: string, mimeType: string = 'image/jpeg', language?: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanPipelineResult>> {
    return this.executeWithFallback('scanOrchidWithGate', (p) => p.scanOrchidWithGate(imageBase64, mimeType, language, knowledgeContext));
  }

  /**
   * M16 — multi-photo AI Doctor consultation. All images + optional user
   * description + selected plant are analyzed in ONE request (Gate + diagnostic).
   * `knowledgeContext` (optional) feeds the existing Knowledge Base retrieval
   * layer into the Stage-2 diagnostic as reference material — FAIL-OPEN.
   */
  async scanOrchidWithGateMulti(images: ScanImageInput[], language?: string, consult?: DoctorConsultContext, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanPipelineResult>> {
    return this.executeWithFallback('scanOrchidWithGateMulti', (p) => p.scanOrchidWithGateMulti(images, language, consult, knowledgeContext));
  }

  async analyzeRoots(imageBase64: string, mimeType: string = 'image/jpeg', plantContext?: PlantContext, language?: string): Promise<AIProviderResponse<RootAnalysisResult>> {
    return this.executeWithFallback('analyzeRoots', (p) => p.analyzeRoots(imageBase64, mimeType, plantContext));
  }

  async generateCarePlan(plantContext: PlantContext, language?: string): Promise<AIProviderResponse<CarePlanResult>> {
    return this.executeWithFallback('generateCarePlan', (p) => p.generateCarePlan(plantContext));
  }

  async recommendWatering(plantContext: PlantContext, recommendation?: { minIntervalDays: number; maxIntervalDays: number }, knowledgeContext?: string): Promise<AIProviderResponse<WateringAISuggestion>> {
    return this.executeWithFallback('recommendWatering', (p) => p.recommendWatering(plantContext, recommendation, knowledgeContext));
  }
}

export const aiRouter = new AIRouter();