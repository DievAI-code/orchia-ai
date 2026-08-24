export type AIProviderType = 'gemini' | 'ollama' | 'mock' | 'auto';

export interface PlantContext {
  id?: string;
  name: string;
  species?: string;
  variety?: string;
  genus?: string;
  age?: string;
  health_score?: number;
  health_status?: 'healthy' | 'attention' | 'critical' | 'unknown' | string;
  bloom_status?: 'blooming' | 'budding' | 'resting' | 'not_blooming' | string;
  notes?: string;
  environment?: {
    location?: string;
    light?: string;
    temperature_c?: number;
    humidity_percent?: number;
    substrate?: string;
  };
  watering_history?: Array<dyad-write path="src/services/ai/types.ts" description="Unified AI Types and Interfaces for ORCHIA AI">
export type AIProviderType = 'gemini' | 'ollama' | 'mock' | 'auto';

export interface PlantContext {
  id?: string;
  name: string;
  species?: string;
  variety?: string;
  genus?: string;
  age?: string;
  health_score?: number;
  health_status?: 'healthy' | 'attention' | 'critical' | 'unknown' | string;
  bloom_status?: 'blooming' | 'budding' | 'resting' | 'not_blooming' | string;
  notes?: string;
  environment?: {
    location?: string;
    light?: string;
    temperature_c?: number;
    humidity_percent?: number;
    substrate?: string;
  };
  watering_history?: Array<{
    date: string;
    amount_ml?: number;
    fertilizer?: boolean;
    note?: string;
  }>;
  recent_events?: Array<{
    type: string;
    date: string;
    title?: string;
    description?: string;
  }>;
  previous_scans?: Array<{
    date: string;
    health_score?: number;
    status?: string;
    risk_level?: string;
  }>;
}

export interface ChatMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: string;
  attachments?: Array<{
    type: 'image';
    url: string;
    base64?: string;
    mimeType?: string;
  }>;
}

export interface OrchidIdentificationResult {
  genus: string;
  species: string;
  hybrid: string;
  confidence: number;
  visual_features: string[];
  notes: string[];
}

export interface OrchidAnalysisResult {
  overall_status: 'healthy' | 'attention' | 'critical';
  health_score: number;
  detected_signs: string[];
  possible_causes: string[];
  recommendations: string[];
  risk_level: 'low' | 'medium' | 'high';
  follow_up_days: number;
}

export interface RootAnalysisResult {
  root_condition: string;
  healthy_root_estimate: number;
  problematic_root_estimate: number;
  possible_issues: string[];
  recommendations: string[];
}

export interface CarePlanResult {
  today: string[];
  next_3_days: string[];
  next_2_weeks: string[];
  warnings: string[];
}

export interface AIProviderResponse<T> {
  data: T;
  provider: 'gemini' | 'ollama' | 'mock';
  model: string;
  latency_ms: number;
  fallbackUsed?: boolean;
}

export interface DiagnosticResult {
  success: boolean;
  provider: 'gemini' | 'ollama' | 'mock';
  model: string;
  text?: string;
  latency_ms?: number;
  error?: {
    code?: string | number;
    status?: string | number;
    message: string;
    retryable?: boolean;
    raw?: any;
  };
}

export interface AIProvider {
  name: 'gemini' | 'ollama' | 'mock';
  isConfigured(): Promise<boolean>;
  chat(messages: ChatMessage[], plantContext?: PlantContext): Promise<AIProviderResponse<string>>;
  identifyOrchid(imageBase64: string, mimeType: string): Promise<AIProviderResponse<OrchidIdentificationResult>>;
  analyzeOrchid(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<OrchidAnalysisResult>>;
  analyzeRoots(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<RootAnalysisResult>>;
  generateCarePlan(plantContext: PlantContext): Promise<AIProviderResponse<CarePlanResult>>;
  testConnection(): Promise<DiagnosticResult>;
  testVision(imageBase64: string, mimeType: string): Promise<DiagnosticResult>;
}

export interface StructuredAIError {
  provider: 'gemini' | 'ollama' | 'mock' | 'router';
  status?: number | string;
  code?: string;
  message: string;
  retryable: boolean;
  originalError?: any;
}