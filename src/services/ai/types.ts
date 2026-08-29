export type AIProviderType = 'gemini' | 'mock' | 'auto';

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
  current_interval_days?: number | null;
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
  /** Optional ORCHIA Knowledge Base retrieval context injected into the prompt. */
  orchidKnowledge?: string;
}

export interface ChatMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: string;
  attachments?: Array<{
    type: 'image';
    url?: string;
    base64?: string;
    mimeType?: string;
  }>;
}

export interface OrchidIdentificationResult {
  genus: string;
  species: string;
  hybrid: string;
  confidence: number;
  common_name?: string;
  uncertainty?: string;
  visual_features: string[];
  notes: string[];
}

export interface OrchidVisualObservations {
  yellow_leaves?: boolean;
  yellow_leaf_count?: number;
  brown_spots?: boolean;
  black_spots?: boolean;
  wilting?: boolean;
  wrinkling?: boolean;
  root_rot_visible?: boolean;
  roots_visible?: boolean;
  pests_visible?: boolean;
  sunburn_signs?: boolean;
  fungal_like_signs?: boolean;
  bacterial_like_signs?: boolean;
  dehydration_signs?: boolean;
  overwatering_signs?: boolean;
  overall_visual_condition?: 'healthy' | 'mild_concern' | 'moderate_concern' | 'severe_concern' | 'uncertain';
}

export interface OrchidAnalysisResult {
  overall_status: 'healthy' | 'attention' | 'critical';
  health_score: number;
  detected_signs: string[];
  possible_causes: string[];
  recommendations: string[];
  risk_level: 'low' | 'medium' | 'high';
  follow_up_days: number;
  /** Optional structured visual observations captured by the Vision protocol. */
  visual_observations?: OrchidVisualObservations;
}

export interface RootAnalysisResult {
  root_condition: string;
  healthy_root_estimate: number;
  problematic_root_estimate: number;
  possible_issues: string[];
  recommendations: string[];
}

/**
 * Combined result of a single Orchid Scanner vision request.
 * One scan == one AI request == one 'scan' usage action.
 * Contains identification, health analysis and care recommendations together.
 */
export interface OrchidScanResult {
  identification: OrchidIdentificationResult;
  analysis: OrchidAnalysisResult;
  // Additional structured care fields returned by the same request.
  color?: string;
  flower_characteristics?: string[];
  watering_recommendation?: string;
  light_recommendation?: string;
  humidity_recommendation?: string;
  temperature_recommendation?: string;
}

/**
 * Structured result produced by the watering-recommendation AI action.
 * The AI only ever fills in the free-form reason + suggested numbers; the
 * scheduler clamps everything to a safe ([min, max]) window.
 */
export interface WateringAISuggestion {
  recommended_interval_days: number;
  min_interval_days: number;
  max_interval_days: number;
  confidence: 'low' | 'medium' | 'high';
  reason: string;
}

export interface CarePlanResult {
  today: string[];
  next_3_days: string[];
  next_2_weeks: string[];
  warnings: string[];
}

export interface AIProviderResponse<T> {
  data: T;
  provider: 'gemini' | 'mock';
  model: string;
  latency_ms: number;
  fallbackUsed?: boolean;
}

export interface DiagnosticResult {
  success: boolean;
  provider: 'gemini' | 'mock';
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
  name: 'gemini' | 'mock';
  isConfigured(): Promise<boolean>;
  chat(messages: ChatMessage[], plantContext?: PlantContext): Promise<AIProviderResponse<string>>;
  identifyOrchid(imageBase64: string, mimeType: string): Promise<AIProviderResponse<OrchidIdentificationResult>>;
  analyzeOrchid(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<OrchidAnalysisResult>>;
  scanOrchid(imageBase64: string, mimeType: string): Promise<AIProviderResponse<OrchidScanResult>>;
  analyzeRoots(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<RootAnalysisResult>>;
  generateCarePlan(plantContext: PlantContext): Promise<AIProviderResponse<CarePlanResult>>;
  recommendWatering(plantContext: PlantContext, recommendation?: { minIntervalDays: number; maxIntervalDays: number }): Promise<AIProviderResponse<WateringAISuggestion>>;
  testConnection(): Promise<DiagnosticResult>;
  testVision(imageBase64: string, mimeType: string): Promise<DiagnosticResult>;
}

export interface StructuredAIError {
  provider: 'gemini' | 'mock' | 'router';
  status?: number | string;
  code?: string;
  message: string;
  retryable: boolean;
  originalError?: any;
}