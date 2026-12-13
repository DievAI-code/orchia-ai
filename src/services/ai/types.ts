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

export interface OrchidIdentificationCandidate {
  name: string;
  rank: string;
  confidence: number;
  basis: string;
}

export interface OrchidIdentificationResult {
  is_orchid?: boolean;
  reason?: string;
  genus: string;
  species: string;
  hybrid: string;
  /** Botanical rank actually supported by the available visual evidence. */
  taxonomic_rank?: 'genus' | 'species' | 'hybrid' | 'grex' | 'cultivar' | 'variety' | 'unknown';
  /** Registered hybrid grex name, when visually supportable. */
  grex?: string | null;
  /** Named cultivar / clonal selection, never guessed from colour alone. */
  cultivar?: string | null;
  /** Botanical variety (var.) or horticultural variety, when distinguishable. */
  variety?: string | null;
  /** Parent species or grex names only when supported by reliable evidence. */
  hybrid_parentage?: string[];
  /** Up to three clearly labelled alternatives when exact identification is uncertain. */
  candidate_names?: OrchidIdentificationCandidate[];
  identification_limitations?: string[];
  /** Independent confidence per taxonomic rank; values may be fractions or percentages. */
  rank_confidence?: Partial<Record<'genus' | 'species' | 'hybrid' | 'grex' | 'cultivar' | 'variety', number>>;
  /** Confidence for taxonomic_rank only; never reuse it for a more specific rank. */
  confidence: number;
  common_name?: string;
  uncertainty?: string;
  visual_features: string[];
  notes: string[];
  /** Source matches returned by the authenticated Scanner proxy. */
  reference_sources?: OrchidTaxonomyReference[];
}

export interface OrchidVisualObservations {
  yellow_leaves?: boolean;
  yellow_leaf_count?: number | null;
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
  // M14 deep visual diagnostic fields
  leaves_abnormal?: boolean;
  leaves_wrinkled?: boolean;
  necrosis_visible?: boolean;
  root_condition?: string;
  crown_visible?: boolean;
  crown_abnormal?: boolean;
  stem_pseudobulbs_abnormal?: boolean;
  flower_issues?: boolean;
  buds_abnormal?: boolean;
  substrate_visible?: boolean;
  substrate_abnormal?: boolean;
  image_quality?: 'high' | 'medium' | 'low' | 'poor';
  uncertainty_reasons?: string[];
  overall_visual_condition?: 'healthy' | 'good_with_minor_concern' | 'mild_issue' | 'moderate_issue' | 'severe_issue' | 'critical' | 'mild_concern' | 'moderate_concern' | 'severe_concern' | 'uncertain';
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
 * Stage 1 — ORCHID GATE result.
 * A short, independent vision check that decides ONLY whether the photographed
 * plant is an orchid. It never identifies species, never uses the Knowledge Base,
 * and never runs health analysis. confidence refers to THIS gate decision.
 */
export interface OrchidGateResult {
  is_orchid: boolean;
  confidence: number;
  reason: string;
}

/**
 * Combined result of the two-stage Orchid Scanner pipeline:
 *   Stage 1 (ORCHID GATE) + Stage 2 (full diagnostic) — one 'scan' usage.
 * When the plant is NOT an orchid, `scan` is null and Stage 2 was not run.
 */
export interface OrchidScanPipelineResult {
  gate: OrchidGateResult;
  scan: OrchidScanResult | null;
}

/**
 * M16 — one photo of a single plant. Multiple photos are treated as
 * complementary views of the SAME plant and analyzed together in one request.
 */
export interface ScanImageInput {
  base64: string;
  mimeType?: string;
}

/**
 * Lightweight plant handle passed along the AI Doctor consultation so the model
 * knows which orchid in the user's collection is being analyzed.
 */
export interface DoctorPlantHandle {
  id: string;
  name?: string;
  species?: string | null;
  genus?: string | null;
  notes?: string | null;
}

/**
 * Context for an AI Doctor consultation used by scanOrchidWithGateMulti.
 * userDescription = free-form text the owner typed ("what bothers you").
 * plant = the selected collection plant, if the request came from Plant Detail.
 */
export interface DoctorConsultContext {
  userDescription?: string;
  plant?: DoctorPlantHandle;
}

/**
 * Combined result of a single Orchid Scanner vision request.
 * One scan == one AI request == one 'scan' usage action.
 * Contains identification, health analysis and care recommendations together.
 */
export interface OrchidTaxonomyReference {
  source: string;
  url: string;
  scientific_name: string;
  rank?: string;
  confidence?: number;
  taxonomic_status?: string;
  common_name?: string;
  /** "matched" is an exact taxonomic source match; RHS links are search-only. */
  verification_status?: 'matched' | 'search_link_only';
}

export interface OrchidScanResult {
  identification: OrchidIdentificationResult;
  analysis: OrchidAnalysisResult;
  // Live external taxonomy references, when an exact cross-check is available.
  reference_sources?: OrchidTaxonomyReference[];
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
    raw?: unknown;
  };
}

export interface AIProvider {
  name: 'gemini' | 'mock';
  isConfigured(): Promise<boolean>;
  chat(messages: ChatMessage[], plantContext?: PlantContext, onChunk?: (chunk: string, replace?: boolean) => void): Promise<AIProviderResponse<string>>;
  identifyOrchid(imageBase64: string, mimeType: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidIdentificationResult>>;
  analyzeOrchid(imageBase64: string, mimeType: string, plantContext?: PlantContext, knowledgeContext?: string): Promise<AIProviderResponse<OrchidAnalysisResult>>;
  scanOrchid(imageBase64: string, mimeType: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanResult>>;
  /** Two-stage pipeline: ORCHID GATE (is_orchid?) → full diagnostic. One 'scan' usage. */
  scanOrchidWithGate(imageBase64: string, mimeType: string, language?: string, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanPipelineResult>>;
  /**
   * M16 — multi-photo AI Doctor consultation. All images are analyzed in ONE
   * request (Gate + diagnostic), with the user's free-text description and
   * optional plant context. One 'scan' usage for the whole consultation.
   * `knowledgeContext` (optional) is reference material from the ORCHIA Knowledge
   * Base to improve identification/care/diagnosis accuracy — FAIL-OPEN.
   */
  scanOrchidWithGateMulti(
    images: ScanImageInput[],
    language?: string,
    consult?: DoctorConsultContext,
    knowledgeContext?: string
  ): Promise<AIProviderResponse<OrchidScanPipelineResult>>;
  analyzeRoots(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<RootAnalysisResult>>;
  generateCarePlan(plantContext: PlantContext): Promise<AIProviderResponse<CarePlanResult>>;
  recommendWatering(plantContext: PlantContext, recommendation?: { minIntervalDays: number; maxIntervalDays: number }, knowledgeContext?: string): Promise<AIProviderResponse<WateringAISuggestion>>;
  testConnection(): Promise<DiagnosticResult>;
  testVision(imageBase64: string, mimeType: string): Promise<DiagnosticResult>;
}

export interface StructuredAIError {
  provider: 'gemini' | 'mock' | 'router';
  status?: number | string;
  code?: string;
  message: string;
  retryable: boolean;
  originalError?: unknown;
}