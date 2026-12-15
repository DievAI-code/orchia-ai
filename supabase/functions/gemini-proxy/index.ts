import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Allowed production and development origins (no wildcard).
const ALLOWED_ORIGINS = new Set([
  'http://localhost:8080',
  'http://localhost:3000',
  'http://127.0.0.1:8080',
  'http://127.0.0.1:3000',
  'https://orchia-ai.vercel.app',
]);

function isAllowedOrchiLifePreviewOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' &&
      /^orchia-ai(?:-[a-z0-9-]+)?-orchiaai\.vercel\.app$/i.test(url.hostname);
  } catch {
    return false;
  }
}

const GEMINI_DEFAULT_MODEL = 'gemini-3.6-flash';

// Strict whitelist of Gemini models allowed through the proxy.
// Keep the previous model temporarily for cached production clients during rollout.
const ALLOWED_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
]);

const MAX_PAYLOAD_SIZE = 10 * 1024 * 1024; // 10MB limit
const MAX_PROMPT_LENGTH = 15000;
type JsonRecord = Record<string, unknown>;
function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

serve(async (req: Request) => {
  const startTime = Date.now();

  // Resolve CORS origin: only allow listed origins (no wildcard).
  const requestOrigin = req.headers.get('Origin');
  const isAllowedOrigin = !requestOrigin || ALLOWED_ORIGINS.has(requestOrigin) || isAllowedOrchiLifePreviewOrigin(requestOrigin);
  const allowOriginHeader = isAllowedOrigin && requestOrigin ? requestOrigin : '';

  function buildCorsHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      ...corsHeaders,
      'Content-Type': 'application/json',
    };
    if (allowOriginHeader) {
      headers['Access-Control-Allow-Origin'] = allowOriginHeader;
    }
    return { ...headers, ...extra };
  }

  if (req.method === 'OPTIONS' && !isAllowedOrigin) {
    // Origin not allowed -> do not reflect CORS headers for preflight.
    return new Response(null, { status: 403 });
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: buildCorsHeaders() });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') || Deno.env.get('GOOGLE_API_KEY');

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            status: 500,
            code: 'AI_UNCONFIGURED',
            message: 'AI service temporarily unavailable.',
          },
        }),
        { status: 500, headers: buildCorsHeaders() }
      );
    }

    // Read payload securely with strict size bounds
    const bodyText = await req.text();
    if (bodyText.length > MAX_PAYLOAD_SIZE) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            status: 413,
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Request too large',
          },
        }),
        { status: 413, headers: buildCorsHeaders() }
      );
    }

    let payload: JsonRecord;
    try {
      const parsed: unknown = JSON.parse(bodyText);
      if (!isJsonRecord(parsed)) throw new Error('invalid payload');
      payload = parsed;
    } catch {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 400, code: 'INVALID_REQUEST', message: 'Invalid request' },
        }),
        { status: 400, headers: buildCorsHeaders() }
      );
    }

    const { action, contents, systemInstruction, generationConfig, gatePrompt, scanPrompt, stream, language } = payload;

    // =====================================================================
    // REQUIRED authentication: no anonymous access to Gemini.
    // Verify the user's access token. The anonymous key is NEVER accepted
    // as a replacement for a user JWT.
    // =====================================================================
    const authHeader = req.headers.get('Authorization');
    const token = authHeader ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';

    if (!authHeader || !token) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 401, code: 'UNAUTHENTICATED', message: 'Authentication required.' },
        }),
        { status: 401, headers: buildCorsHeaders() }
      );
    }

    if (!supabaseUrl) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 500, code: 'SERVER_ERROR', message: 'AI service temporarily unavailable.' },
        }),
        { status: 500, headers: buildCorsHeaders() }
      );
    }

    // Reject the anonymous key explicitly: it is not a user JWT.
    if (supabaseAnonKey && token === supabaseAnonKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 401, code: 'UNAUTHENTICATED', message: 'User authentication required.' },
        }),
        { status: 401, headers: buildCorsHeaders() }
      );
    }

    let authenticatedUser: { id: string } | null = null;
    try {
      const authClient = createClient(supabaseUrl, supabaseAnonKey);
      const { data: { user }, error: authErr } = await authClient.auth.getUser(token);
      if (authErr || !user) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { status: 401, code: 'UNAUTHENTICATED', message: 'Invalid or expired token.' },
          }),
          { status: 401, headers: buildCorsHeaders() }
        );
      }
      authenticatedUser = { id: user.id };
    } catch {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 401, code: 'UNAUTHENTICATED', message: 'Invalid or expired token.' },
        }),
        { status: 401, headers: buildCorsHeaders() }
      );
    }

    // =====================================================================
    // MODEL WHITELIST: never let the client pick an arbitrary model name.
    // =====================================================================
    const requestedModel: string | undefined = typeof payload.model === 'string' ? payload.model : undefined;
    // Older cached clients still send 3.8, which has recently timed out or returned 503.
    // Route those requests to the stable default; keep explicit 3.5 chat requests intact.
    const model = requestedModel === 'gemini-3.8-flash'
      ? GEMINI_DEFAULT_MODEL
      : requestedModel || GEMINI_DEFAULT_MODEL;

    if (!ALLOWED_MODELS.has(model)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 400, code: 'MODEL_NOT_ALLOWED', message: 'Model is not allowed.' },
        }),
        { status: 400, headers: buildCorsHeaders() }
      );
    }

    // =====================================================================
    // AI USAGE LIMIT: atomically reserve one server-side use before Gemini.
    // Free accounts receive a one-time 7-day trial with separate Scanner,
    // Doctor and Assistant caps. Afterward, admin-granted credits can be used.
    // Paid entitlements bypass trial caps for their active 30-day period.
    //   * action === 'test-connection' is free and does NOT consume usage.
    // =====================================================================
    const usageAction: 'scanner' | 'doctor' | 'assistant' | 'unknown' =
      action === 'identify' || action === 'orchid-scan' || action === 'test-vision'
        ? 'scanner'
        : action === 'analyze' || action === 'generate-care-plan' || action === 'watering-recommendation'
          ? 'doctor'
          : action === 'chat' || action === 'generate-content'
            ? 'assistant'
            : 'unknown';

    if (action !== 'test-connection') {
      if (usageAction === 'unknown') {
        // Unknown paid action: reject so it can neither bypass nor abuse the limit.
        return new Response(
          JSON.stringify({
            success: false,
            error: { status: 400, code: 'INVALID_ACTION', message: 'Unsupported AI action.' },
          }),
          { status: 400, headers: buildCorsHeaders() }
        );
      }

      if (!supabaseServiceKey) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { status: 500, code: 'USAGE_CHECK_FAILED', message: 'AI service temporarily unavailable.' },
          }),
          { status: 500, headers: buildCorsHeaders() }
        );
      }

      const adminDb = createClient(supabaseUrl, supabaseServiceKey);

      let usage: { allowed: boolean; remaining: number | null; scan_count: number; chat_count: number; plan: string };
      try {
        const { data, error } = await adminDb.rpc('consume_ai_usage', {
          p_user_id: authenticatedUser.id,
          p_action: usageAction,
        });
        if (error) {
          throw error;
        }
        // Postgres RETURNS TABLE is exposed by supabase-js as an array of rows.
        // Accept the canonical one-row RPC result while validating its shape.
        const usageRow = Array.isArray(data) ? data[0] : data;
        if (!isJsonRecord(usageRow) || typeof usageRow.allowed !== 'boolean') {
          throw new Error('invalid usage response');
        }
        usage = usageRow as typeof usage;
      } catch (rpcErr: unknown) {
        // Safe diagnostics only — never log JWT, access token, API key or secrets.
        // Fail closed: never let an unchecked request consume Gemini quota.
        const rpcRecord = isJsonRecord(rpcErr) ? rpcErr : {};
        const rpcCode = typeof rpcRecord.code === 'string' ? rpcRecord.code : '';
        const rpcMsg =
          typeof rpcRecord.message === 'string'
            ? rpcRecord.message.replace(/\s+/g, ' ').trim().slice(0, 200)
            : '(no message)';
        console.log(
          `[gemini-proxy] usage RPC failed action=${usageAction} userIdPresent=${Boolean(authenticatedUser?.id)} rpcError.code=${rpcCode} rpcError.message=${rpcMsg}`
        );
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              status: 500,
              code: 'USAGE_CHECK_FAILED',
              message: 'AI service temporarily unavailable.',
              detail: rpcCode ? `${rpcCode}: ${rpcMsg}` : rpcMsg,
            },
          }),
          { status: 500, headers: buildCorsHeaders() }
        );
      }

      if (!usage || usage.allowed === false) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              status: 429,
              code: 'LIMIT_REACHED',
              message: 'AI trial or account usage limit reached.',
            },
            usage: {
              plan: usage?.plan ?? null,
              remaining: usage?.remaining ?? 0,
              scan_count: usage?.scan_count ?? 0,
              chat_count: usage?.chat_count ?? 0,
            },
          }),
          { status: 429, headers: buildCorsHeaders() }
        );
      }
    }


    // Orchid diagnostic: one multimodal request with four specialist perspectives.
    // Avoids four simultaneous Gemini calls which can exhaust per-minute quotas.
    if (action === 'orchid-scan') {
      const imageParts = Array.isArray(contents?.[0]?.parts) ? [...contents[0].parts] : [];
      if (imageParts.length === 0) throw new Error('Missing orchid image');

      const requestedLanguage = String(language ?? '').toLowerCase().startsWith('ru') ? 'Russian' : 'English';
      const diagnosticInstructions = String(scanPrompt ?? '').slice(0, MAX_PROMPT_LENGTH);
      const endpointFor = (targetModel: string) =>
        'https://generativelanguage.googleapis.com/v1beta/models/' + targetModel + ':generateContent?key=' + geminiApiKey;

      const extractJsonObject = (value: string): JsonRecord | null => {
        const cleaned = value.trim()
          .replace(new RegExp('^' + String.fromCharCode(96).repeat(3) + '(?:json)?\\s*', 'i'), '')
          .replace(new RegExp('\\s*' + String.fromCharCode(96).repeat(3) + '$'), '');
        const objectStart = cleaned.indexOf('{');
        if (objectStart < 0) return null;
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let i = objectStart; i < cleaned.length; i++) {
          const ch = cleaned[i];
          if (inString) {
            if (escaped) { escaped = false; continue; }
            if (ch.charCodeAt(0) === 92) { escaped = true; continue; }
            if (ch === '"') inString = false;
            continue;
          }
          if (ch === '"') { inString = true; continue; }
          if (ch === '{') depth++;
          if (ch === '}') {
            depth--;
            if (depth === 0) {
              try {
                const parsed: unknown = JSON.parse(cleaned.slice(objectStart, i + 1));
                return isJsonRecord(parsed) ? parsed : null;
              } catch { return null; }
            }
          }
        }
        return null;
      };

      const unifiedPrompt = [
        'You are the primary orchid health diagnostician. Produce an initial evidence-led assessment; independent specialists will review it separately.',
        'Record concrete visible plant traits and symptoms, then make cautious preliminary health hypotheses. Do not simulate or claim independent specialist reviews. Botanical identification is handled only by AI Scanner.',
        'Do not pretend separate AI systems or external databases were called. This is one coordinated expert assessment.',
        'ORCHID GATE: set is_orchid=false ONLY when the visible subject is clearly not an orchid or no plant is visible. Leaves without flowers can still be an orchid. If uncertain but compatible with Orchidaceae, continue with is_orchid=true and state uncertainty.',
        'BOTANICAL SCOPE: do not identify genus, species, hybrid, Grex, cultivar or botanical variety. Do not guess cultivar from colour or pattern. AI Scanner owns all botanical identification.',
        'VISUAL EVIDENCE: list concrete observations from the image. Never infer unseen roots, undersides, pests or symptoms. Distinguish observation from interpretation.',
        'DIAGNOSIS: for each possible cause include likelihood and evidence for/against. Do not diagnose from colour alone. If evidence is insufficient, say what additional photo or care details are needed.',
        'CARE: give safe proportionate actions. Do not prescribe pesticides/fungicides, aggressive treatment, repotting or watering changes without evidence.',
        'GATE CONFIDENCE: provide 0-100 only for the decision that the visible plant is an orchid. Do not use this value as species confidence, health score or disease certainty.',
        'FULL DIAGNOSTIC INSTRUCTIONS AND REQUIRED FIELD SCHEMA:',
        diagnosticInstructions,
        'REQUIRED RESPONSE LANGUAGE: ' + requestedLanguage.toUpperCase() + ' ONLY for every human-readable value. Preserve Latin scientific names. Keep JSON keys and enum values unchanged.',
        'OUTPUT CONTRACT: exactly one valid JSON object, no Markdown fences and no prose.',
        'Root fields: is_orchid (boolean), confidence (number 0-100), reason (string).',
        'When is_orchid=true, include the requested health diagnostic fields at the SAME ROOT level. Keep the compatibility identification object empty and unknown; do not make botanical claims. Do not nest the whole result under diagnosis/result.',
        'If a field cannot be established from the image, explain the limitation and request the relevant view rather than inventing a value.',
      ].join('\n');

      const requestBody = {
        contents: [{ role: 'user', parts: [...imageParts, { text: unifiedPrompt }] }],
        generationConfig: {
          ...(isJsonRecord(generationConfig) ? generationConfig : {}),
          temperature: 0.15,
          maxOutputTokens: 3072,
          responseMimeType: 'application/json',
        },
      };

      const modelCandidates = [model, ...['gemini-3.5-flash-lite', 'gemini-3.6-flash'].filter((candidateModel) => candidateModel !== model)];
      let providerResponse: Response | null = null;
      let providerData: unknown = null;
      let selectedModel = model;
      for (let i = 0; i < modelCandidates.length; i++) {
        selectedModel = modelCandidates[i];
        try {
          providerResponse = await fetch(endpointFor(selectedModel), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(35_000),
            body: JSON.stringify(requestBody),
          });
          const raw = await providerResponse.text();
          try { providerData = raw ? JSON.parse(raw) : null; } catch { providerData = null; }
          if (providerResponse.ok) break;
          if (providerResponse.status !== 429 && providerResponse.status !== 503 && providerResponse.status !== 504) break;
          console.warn('[orchid-scan] provider_retry status=' + providerResponse.status + ' next_model=' + (modelCandidates[i + 1] ?? 'none'));
        } catch (error) {
          console.warn('[orchid-scan] provider_transport_failure model=' + selectedModel + ' error=' + (error instanceof Error ? error.name : 'unknown'));
          providerResponse = null;
          if (i === modelCandidates.length - 1) throw error;
        }
      }

      if (!providerResponse || !providerResponse.ok) {
        const status = providerResponse?.status ?? 503;
        const code = status === 429 ? 'AI_RATE_LIMITED' : 'AI_PROVIDER_UNAVAILABLE';
        const message = status === 429
          ? 'AI provider is temporarily rate-limited. Please try again shortly.'
          : 'AI service temporarily unavailable. Please try again.';
        console.error('[orchid-scan] provider_failed status=' + status + ' model=' + selectedModel);
        return new Response(JSON.stringify({
          success: false,
          provider: 'gemini',
          model: selectedModel,
          latency_ms: Date.now() - startTime,
          error: { status, code, message },
        }), { status, headers: buildCorsHeaders() });
      }

      const candidates = isJsonRecord(providerData) && Array.isArray(providerData.candidates) ? providerData.candidates : [];
      const candidate = isJsonRecord(candidates[0]) ? candidates[0] : null;
      const candidateContent = candidate && isJsonRecord(candidate.content) ? candidate.content : null;
      const responseParts = candidateContent && Array.isArray(candidateContent.parts) ? candidateContent.parts : [];
      const rawText = responseParts.map((part) => isJsonRecord(part) && typeof part.text === 'string' ? part.text : '').join('').trim();
      let parsed = extractJsonObject(rawText);

      if (!parsed) {
        console.warn('[orchid-scan] coordinator_json_invalid; attempting one format-repair pass');
        const repairResponse = await fetch(endpointFor(selectedModel), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(12_000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: [
              'Convert the following orchid diagnostic answer into exactly one valid JSON object. Preserve only supported facts; do not add symptoms, diagnoses, scores or percentages.',
              'Required root fields: is_orchid boolean, confidence number, reason string. Use the same language as the malformed answer.',
              'Required diagnostic schema: ' + diagnosticInstructions,
              'Malformed answer: ' + rawText.slice(0, 12000),
            ].join('\n') }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 3072, responseMimeType: 'application/json' },
          }),
        });
        if (repairResponse.ok) {
          const repairData = await repairResponse.json().catch(() => null);
          const repairParts = repairData?.candidates?.[0]?.content?.parts;
          const repairText = Array.isArray(repairParts)
            ? repairParts.map((part: Record<string, unknown>) => typeof part.text === 'string' ? part.text : '').join('')
            : '';
          parsed = extractJsonObject(repairText);
        }
      }

      if (!parsed || typeof parsed.is_orchid !== 'boolean') {
        console.error('[orchid-scan] final_json_validation_failed');
        return new Response(JSON.stringify({
          success: false,
          provider: 'gemini',
          model: selectedModel,
          latency_ms: Date.now() - startTime,
          error: { status: 502, code: 'AI_INVALID_RESPONSE', message: 'AI could not produce a reliable structured diagnosis. Please retry with a clear photo.' },
        }), { status: 502, headers: buildCorsHeaders() });
      }

      const gate = {
        is_orchid: parsed.is_orchid,
        confidence: typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? Math.max(0, Math.min(100, parsed.confidence)) : 0,
        reason: typeof parsed.reason === 'string' ? parsed.reason : '',
      };

      // Multi-agent consultation: independent pathologist + orchid-care specialist,
      // followed by a coordinator that reconciles their findings with the primary assessment.
      // The whole consultation consumes one scan entitlement (reserved before this block).
      let providerRequests = 1;
      const specialistRoles: string[] = [];
      if (gate.is_orchid) {
        const specialistParts = [...imageParts];
        const requestExpert = async (role: string, instructions: string): Promise<JsonRecord | null> => {
          const expertPrompt = [
            'You are an independent ' + role + ' consulting on orchid health.',
            'Analyze only the supplied orchid photos and user context. Do not identify genus, species, hybrid, Grex, cultivar or variety.',
            'Separate visible observations from hypotheses. Never claim to see hidden roots, pests or lesions.',
            'Be conservative: list evidence for and against each possible cause; do not invent findings.',
            'Return concise JSON only with keys: role, visible_observations (array), possible_causes (array of objects with cause, likelihood low|medium|high, evidence_for array, evidence_against array), safe_actions (array), missing_information (array), risk_level (low|medium|high).',
            'Language: ' + requestedLanguage + '. Preserve Latin names only when necessary.',
            instructions,
          ].join('\n');
          const expertBody = {
            contents: [{ role: 'user', parts: [...specialistParts, { text: expertPrompt }] }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 1100, responseMimeType: 'application/json' },
          };
          // One bounded attempt per specialist. The primary diagnosis already has
          // its own provider fallback; specialist retries multiply traffic during outages.
          const expertModel = selectedModel;
          try {
            providerRequests++;
            const response = await fetch(endpointFor(expertModel), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(18_000),
              body: JSON.stringify(expertBody),
            });
            if (!response.ok) {
              console.warn('[orchid-scan] specialist_unavailable role=' + role + ' status=' + response.status);
              return null;
            }
            const data = await response.json().catch(() => null);
            const parts = data?.candidates?.[0]?.content?.parts;
            const answer = Array.isArray(parts)
              ? parts.map((part: Record<string, unknown>) => typeof part.text === 'string' ? part.text : '').join('')
              : '';
            const expertResult = extractJsonObject(answer);
            if (expertResult) return expertResult;
            console.warn('[orchid-scan] specialist_invalid_json role=' + role);
          } catch (error) {
            console.warn('[orchid-scan] specialist_transport_failure role=' + role + ' model=' + expertModel + ' error=' + (error instanceof Error ? error.name : 'unknown'));
          }
          return null;
        };

        const [pathology, cultivation] = await Promise.all([
          requestExpert('orchid phytopathologist', 'Focus on fungal/bacterial disease, pests and physiological disorders. Do not recommend chemicals without strong evidence.'),
          requestExpert('orchid cultivation specialist', 'Focus on roots, substrate, watering, light, temperature, humidity and recovery steps. Recommend low-risk actions first.'),
        ]);
        if (pathology) specialistRoles.push('phytopathologist');
        if (cultivation) specialistRoles.push('cultivation_specialist');

        if (pathology || cultivation) {
          const coordinatorPrompt = [
            'You are the lead AI Doctor coordinating an orchid consultation.',
            'Reconcile the primary assessment and independent specialist opinions below. Treat disagreement as uncertainty, not as a reason to invent certainty.',
            'The image evidence is included again so you can reject unsupported claims. Do not identify botanical taxonomy.',
            'Return exactly one JSON object with is_orchid (boolean), confidence (0-100 for orchid gate only), reason (string), and every diagnostic field required by the schema below.',
            'Required diagnostic schema: ' + diagnosticInstructions,
            'Keep all human-readable values in ' + requestedLanguage + '. Preserve enum values and JSON keys. Do not nest the result.',
            'Primary assessment: ' + JSON.stringify(parsed).slice(0, 9000),
            'Phytopathologist opinion: ' + JSON.stringify(pathology).slice(0, 5000),
            'Cultivation specialist opinion: ' + JSON.stringify(cultivation).slice(0, 5000),
            'Safety: include a cause only when supported by visible evidence or clearly label it as a possibility. No aggressive treatment or medication recommendation without evidence.',
          ].join('\n');
          try {
            providerRequests++;
            const coordinatedResponse = await fetch(endpointFor(selectedModel), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(22_000),
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [...imageParts, { text: coordinatorPrompt }] }],
                generationConfig: { temperature: 0.1, maxOutputTokens: 3072, responseMimeType: 'application/json' },
              }),
            });
            if (coordinatedResponse.ok) {
              const coordinatedData = await coordinatedResponse.json().catch(() => null);
              const parts = coordinatedData?.candidates?.[0]?.content?.parts;
              const answer = Array.isArray(parts)
                ? parts.map((part: Record<string, unknown>) => typeof part.text === 'string' ? part.text : '').join('')
                : '';
              const coordinated = extractJsonObject(answer);
              if (coordinated && typeof coordinated.is_orchid === 'boolean') {
                parsed = { ...parsed, ...coordinated, is_orchid: gate.is_orchid, confidence: gate.confidence, reason: gate.reason };
                specialistRoles.push('coordinator');
              } else {
                console.warn('[orchid-scan] coordinator_invalid_json');
              }
            } else {
              console.warn('[orchid-scan] coordinator_failed status=' + coordinatedResponse.status);
            }
          } catch (error) {
            console.warn('[orchid-scan] coordinator_transport_failure error=' + (error instanceof Error ? error.name : 'unknown'));
          }
        }
      }

      let scanText: string | null = null;
      if (gate.is_orchid) {
        const diagnostic = { ...parsed };
        delete diagnostic.is_orchid;
        delete diagnostic.confidence;
        delete diagnostic.reason;
        delete diagnostic.diagnosis;
        // AI Doctor returns health information only. Preserve an empty
        // identification object for older clients, without making taxonomy claims.
        diagnostic.identification = {
          genus: null,
          species: null,
          hybrid: null,
          taxonomic_rank: 'unknown',
          grex: null,
          cultivar: null,
          variety: null,
          hybrid_parentage: [],
          candidate_names: [],
          identification_limitations: [],
          confidence: 0,
          common_name: null,
          uncertainty: 'not_applicable',
          visual_features: [],
          notes: [],
        };
        scanText = JSON.stringify(diagnostic);
      }

      console.log('[orchid-scan] mode=multi-agent-consultation specialists=' + specialistRoles.join(',') + ' requests=' + providerRequests + ' model=' + selectedModel);
      console.log('[orchid-scan] gate_parse_ok=true is_orchid=' + gate.is_orchid + ' diagnostic_present=' + Boolean(scanText));
      return new Response(JSON.stringify({
        success: true,
        provider: 'gemini',
        model: selectedModel,
        latency_ms: Date.now() - startTime,
        gate: JSON.stringify(gate),
        scan: scanText,
        diagnostics_meta: { specialist_perspectives: specialistRoles.includes('coordinator') ? 4 : specialistRoles.length + 1, provider_requests: providerRequests, specialist_roles: specialistRoles },
      }), { headers: buildCorsHeaders() });
    }

    // Action 1: Diagnostic test
    if (action === 'test-connection') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply with exactly ORCHIA_OK' }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 20 },
        }),
      });

      const latency_ms = Date.now() - startTime;
      const data = await res.json();

      if (!res.ok) {
        return new Response(
          JSON.stringify({
            success: false,
            provider: 'gemini',
            model,
            latency_ms,
            error: {
              status: res.status,
              code: `HTTP_${res.status}`,
              message: 'AI service temporarily unavailable',
            },
          }),
          { status: 200, headers: buildCorsHeaders() }
        );
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      return new Response(
        JSON.stringify({
          success: true,
          provider: 'gemini',
          model,
          latency_ms,
          text,
          response: text,
        }),
        { headers: buildCorsHeaders() }
      );
    }

    // Action 2: Vision test
    if (action === 'test-vision') {
      const { imageBase64, mimeType = 'image/jpeg' } = contents || {};
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
      const sampleImage = imageBase64 || 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { inline_data: { mime_type: mimeType, data: sampleImage.replace(/^data:image\/\w+;base64,/, '') } },
                { text: 'Describe what you see in 5 words.' },
              ],
            },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: 60 },
        }),
      });

      const latency_ms = Date.now() - startTime;
      const data = await res.json();

      if (!res.ok) {
        return new Response(
          JSON.stringify({
            success: false,
            provider: 'gemini',
            model,
            latency_ms,
            error: {
              status: res.status,
              code: `HTTP_${res.status}`,
              message: 'Vision processing failed',
            },
          }),
          { headers: buildCorsHeaders() }
        );
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      return new Response(
        JSON.stringify({
          success: true,
          provider: 'gemini',
          model,
          latency_ms,
          text,
          response: text,
        }),
        { headers: buildCorsHeaders() }
      );
    }

    // Action 3: General generateContent (Text / Multimodal Vision / JSON)
    if (!contents || (Array.isArray(contents) && contents.length === 0)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 400, code: 'EMPTY_PROMPT', message: 'Invalid request' },
        }),
        { status: 400, headers: buildCorsHeaders() }
      );
    }

    if (action === 'chat' && stream === true) {
      const streamEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${geminiApiKey}`;
      const streamBody: JsonRecord = { contents };
      if (systemInstruction) {
        streamBody.systemInstruction = { parts: [{ text: typeof systemInstruction === 'string' ? systemInstruction.slice(0, MAX_PROMPT_LENGTH) : systemInstruction }] };
      }
      if (generationConfig) streamBody.generationConfig = generationConfig;

      const streamStartedAt = Date.now();
      let firstChunkAt: number | null = null;
      let streamRes: Response | null = null;
      try {
        streamRes = await fetch(streamEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(streamBody),
        });
      } catch {
        // A transient stream transport failure can still be recovered by generateContent below.
      }

      if (streamRes?.ok && streamRes.body) {
        const streamHeaders = buildCorsHeaders({
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'X-Accel-Buffering': 'no',
        });
        const upstreamBody = streamRes.body;
        const encoder = new TextEncoder();
        const recoveredStream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const reader = upstreamBody.getReader();
            const decoder = new TextDecoder();
            let pending = '';
            let finishReason: string | null = null;
            let streamFailed = false;
            let recoveryMs = 0;
            let recoveryStatus = 'not-needed';

            const inspectEvents = (text: string) => {
              const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
              for (const event of normalized.split('\n\n')) {
                for (const line of event.split('\n')) {
                  if (!line.startsWith('data:')) continue;
                  const raw = line.slice(5).trim();
                  if (!raw || raw === '[DONE]') continue;
                  try {
                    const item: unknown = JSON.parse(raw);
                    if (!isJsonRecord(item)) continue;
                    const candidates = Array.isArray(item.candidates) ? item.candidates : [];
                    const candidate = isJsonRecord(candidates[0]) ? candidates[0] : null;
                    if (typeof candidate?.finishReason === 'string') finishReason = candidate.finishReason;
                  } catch {
                    // Ignore incomplete SSE frames; the browser parser handles the same frames.
                  }
                }
              }
            };

            try {
              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                if (value) {
                  if (firstChunkAt === null) firstChunkAt = Date.now();
                  controller.enqueue(value);
                  pending += decoder.decode(value, { stream: true });
                  const frames = pending.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n\n');
                  pending = frames.pop() || '';
                  inspectEvents(frames.join('\n\n'));
                }
              }
              pending += decoder.decode();
              if (pending.trim()) inspectEvents(pending);
            } catch (streamErr) {
              streamFailed = true;
              console.log('[gemini-proxy] chat stream interrupted before completion');
            }

            // A stream is complete only when Gemini explicitly reports STOP.
            // MAX_TOKENS and missing finishReason can otherwise leave a convincing but truncated answer.
            if (streamFailed || finishReason === 'MAX_TOKENS' || finishReason === null) {
              const recoveryStartedAt = Date.now();
              recoveryStatus = 'failed';
              const originalMaxOutputTokens = isJsonRecord(generationConfig) && typeof generationConfig.maxOutputTokens === 'number'
                ? generationConfig.maxOutputTokens
                : 0;
              const retryConfig = {
                ...(isJsonRecord(generationConfig) ? generationConfig : {}),
                maxOutputTokens: Math.max(4096, originalMaxOutputTokens),
              };
              const retryBody: JsonRecord = { ...streamBody, generationConfig: retryConfig };
              const retryModels = [...new Set([
                model,
                ...(model === 'gemini-3.5-flash-lite'
                  ? ['gemini-3.6-flash', 'gemini-3.8-flash']
                  : [model === 'gemini-3.6-flash' ? 'gemini-3.8-flash' : 'gemini-3.6-flash']),
              ])];
              let recovered: { text: string; model: string } | null = null;

              for (const retryModel of retryModels) {
                try {
                  const retryEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${retryModel}:generateContent?key=${geminiApiKey}`;
                  const retryResponse = await fetch(retryEndpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(retryBody),
                  });
                  const raw = await retryResponse.text();
                  let parsed: unknown = null;
                  try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
                  if (!retryResponse.ok) {
                    console.log(`[gemini-proxy] completion recovery failed model=${retryModel} status=${retryResponse.status}`);
                    continue;
                  }
                  const candidates = isJsonRecord(parsed) && Array.isArray(parsed.candidates) ? parsed.candidates : [];
                  const candidate = isJsonRecord(candidates[0]) ? candidates[0] : null;
                  const content = candidate && isJsonRecord(candidate.content) ? candidate.content : null;
                  const parts = content && Array.isArray(content.parts) ? content.parts : [];
                  const text = parts.map((part) => isJsonRecord(part) && typeof part.text === 'string' ? part.text : '').join('');
                  if (text.trim()) {
                    recovered = { text, model: retryModel };
                    break;
                  }
                } catch {
                  console.log(`[gemini-proxy] completion recovery transport failed model=${retryModel}`);
                }
              }

              if (recovered) {
                recoveryStatus = 'success';
                // Client replaces the partial stream with the recovered complete answer.
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ orchilifeReplaceText: recovered.text })}\n\n`));
                console.log(`[gemini-proxy] chat completion recovered model=${recovered.model} originalFinishReason=${finishReason ?? 'missing'}`);
              } else {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ orchilifeIncomplete: true })}\n\n`));
                console.log(`[gemini-proxy] chat completion recovery unavailable finishReason=${finishReason ?? 'missing'}`);
              }
              recoveryMs = Date.now() - recoveryStartedAt;
            }
            const streamMs = Date.now() - streamStartedAt - recoveryMs;
            console.log(`[gemini-proxy] chat stream metrics model=${model} firstChunkMs=${firstChunkAt === null ? -1 : firstChunkAt - streamStartedAt} streamMs=${streamMs} recoveryMs=${recoveryMs} totalMs=${Date.now() - streamStartedAt} finishReason=${finishReason ?? 'missing'} streamFailed=${streamFailed} recovery=${recoveryStatus}`);
            controller.close();
          },
          cancel() {
            void upstreamBody.cancel();
          },
        });
        return new Response(recoveredStream, { status: 200, headers: streamHeaders });
      }

      const streamStatus = streamRes?.status ?? 503;
      const rawStreamError = streamRes ? await streamRes.text() : '';
      let streamErrorData: unknown = null;
      try { streamErrorData = rawStreamError ? JSON.parse(rawStreamError) : null; } catch { streamErrorData = null; }
      const streamGeminiError = isJsonRecord(streamErrorData) && isJsonRecord(streamErrorData.error) ? streamErrorData.error : null;
      const streamReason = typeof streamGeminiError?.message === 'string'
        ? streamGeminiError.message.replace(/\s+/g, ' ').trim().slice(0, 200)
        : 'stream transport unavailable';

      console.log(`[gemini-proxy] chat stream unavailable status=${streamStatus} code=${streamGeminiError?.status ?? ''} message=${streamReason}`);

      // Do not retry quota, authentication, or malformed-request errors.
      // For transient upstream failures, fall back to the non-streaming endpoint.
      if ([502, 503, 504].includes(streamStatus)) {
        const requestGenerateContent = async (targetModel: string): Promise<{ text: string; model: string } | null> => {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${geminiApiKey}`;
          try {
            const response = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(streamBody),
            });
            const raw = await response.text();
            let parsed: unknown = null;
            try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
            if (!response.ok) {
              const error = isJsonRecord(parsed) && isJsonRecord(parsed.error) ? parsed.error : null;
              const code = typeof error?.status === 'string' || typeof error?.status === 'number' ? error.status : '';
              const message = typeof error?.message === 'string' ? error.message.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
              console.log(`[gemini-proxy] chat fallback failed model=${targetModel} status=${response.status} code=${code} message=${message}`);
              return null;
            }
            const candidates = isJsonRecord(parsed) && Array.isArray(parsed.candidates) ? parsed.candidates : [];
            const candidate = isJsonRecord(candidates[0]) ? candidates[0] : null;
            const content = candidate && isJsonRecord(candidate.content) ? candidate.content : null;
            const parts = content && Array.isArray(content.parts) ? content.parts : [];
            const text = parts
              .map((part) => isJsonRecord(part) && typeof part.text === 'string' ? part.text : '')
              .join('');
            if (!text.trim()) {
              console.log(`[gemini-proxy] chat fallback returned empty text model=${targetModel}`);
              return null;
            }
            return { text, model: targetModel };
          } catch {
            console.log(`[gemini-proxy] chat fallback transport failed model=${targetModel}`);
            return null;
          }
        };

        // Prefer the alternate stable Flash model before retrying Gemini 3.8,
        // which has recently returned repeated 503/high-demand errors.
        const fallbackModels = model === 'gemini-3.5-flash-lite' || model === 'gemini-3.8-flash'
          ? ['gemini-3.6-flash', 'gemini-3.8-flash']
          : [model, 'gemini-3.8-flash'];
        let fallback: { text: string; model: string } | null = null;
        for (const fallbackModel of [...new Set(fallbackModels)]) {
          fallback = await requestGenerateContent(fallbackModel);
          if (fallback) break;
        }
        if (fallback) {
          const latency_ms = Date.now() - startTime;
          console.log(`[gemini-proxy] chat fallback succeeded model=${fallback.model} latency_ms=${latency_ms}`);
          return new Response(JSON.stringify({
            success: true,
            provider: 'gemini',
            model: fallback.model,
            latency_ms,
            text: fallback.text,
          }), { status: 200, headers: buildCorsHeaders() });
        }
      }

      const errorStatus = streamStatus >= 500 ? 503 : streamStatus;
      return new Response(JSON.stringify({
        success: false,
        provider: 'gemini',
        model,
        error: {
          status: errorStatus,
          code: errorStatus === 429 ? 'RATE_LIMITED' : 'AI_ERROR',
          message: streamReason === 'stream transport unavailable' ? 'AI service temporarily unavailable' : streamReason,
        },
      }), { status: errorStatus, headers: buildCorsHeaders() });
    }

    const requestBody: JsonRecord = { contents };

    if (systemInstruction) {
      requestBody.systemInstruction = {
        parts: [{ text: typeof systemInstruction === 'string' ? systemInstruction.slice(0, MAX_PROMPT_LENGTH) : systemInstruction }],
      };
    }

    if (generationConfig) {
      requestBody.generationConfig = generationConfig;
    }

    // Scanner identification and the legacy Doctor analyze action use this route.
    // Retry transient provider overload/timeouts on the stable Flash models.
    const fallbackModels = [...new Set([model, 'gemini-3.6-flash', 'gemini-3.5-flash-lite'])];
    let selectedModel = model;
    let res: Response | null = null;
    let lastRetryableResponse: Response | null = null;
    let lastRetryableModel: string | null = null;

    for (let attempt = 0; attempt < fallbackModels.length; attempt++) {
      selectedModel = fallbackModels[attempt];
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${geminiApiKey}`;
      try {
        const candidateResponse = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(25_000),
          body: JSON.stringify(requestBody),
        });

        if (candidateResponse.ok || ![429, 503, 504].includes(candidateResponse.status) || attempt === fallbackModels.length - 1) {
          res = candidateResponse;
          break;
        }

        const retryBody = await candidateResponse.text();
        lastRetryableResponse = new Response(retryBody, {
          status: candidateResponse.status,
          headers: candidateResponse.headers,
        });
        lastRetryableModel = selectedModel;
        console.warn(`[gemini-proxy] provider_retry action=${action} status=${candidateResponse.status} next_model=${fallbackModels[attempt + 1]}`);
      } catch (error) {
        console.warn(`[gemini-proxy] provider_transport_failure action=${action} model=${selectedModel} error=${error instanceof Error ? error.name : 'unknown'}`);
      }
    }

    if (!res) {
      if (lastRetryableResponse) {
        res = lastRetryableResponse;
        selectedModel = lastRetryableModel ?? selectedModel;
      } else {
        res = new Response(JSON.stringify({
        error: { status: 503, code: 'AI_PROVIDER_UNAVAILABLE', message: 'AI provider timed out or is unavailable.' },
        }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      }
    }

    const latency_ms = Date.now() - startTime;
    const status = res.status;

    // Safe diagnostics (never prints the API key or the request body).
    console.log(
      `[gemini-proxy] action=${action} model=${selectedModel} hasKey=${Boolean(geminiApiKey)} geminiStatus=${status}`
    );

    // Parse Gemini body defensively: an error may be empty or non-JSON
    // (e.g. an HTML gateway page). Never let res.json() throw past this point
    // into the generic catch and turn a specific error into an opaque 500.
    const rawBody = await res.text();
    let data: unknown = null;
    if (rawBody) {
      try {
        data = JSON.parse(rawBody);
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      const gErr = (data && (data.error || {})) || null;
      console.log(
        `[gemini-proxy] gemini error action=${action} status=${status} code=${gErr?.code ?? ''} message=${typeof gErr?.message === 'string' ? gErr.message.slice(0, 200) : ''}`
      );
      // Surface the specific, safe reason (if any) so it is visible in the browser.
      // Never leak the API key; the Gemini error body does not contain it.
      const safeReason =
        typeof gErr?.message === 'string' && gErr.message.trim()
          ? gErr.message.trim().slice(0, 300)
          : status === 429
            ? 'AI usage limit reached'
            : 'AI service temporarily unavailable';
      return new Response(
        JSON.stringify({
          success: false,
          provider: 'gemini',
          model: selectedModel,
          latency_ms,
          error: {
            status,
            code:
              status === 429
                ? 'RATE_LIMITED'
                : typeof gErr?.code === 'string' && gErr.code
                  ? gErr.code
                  : 'AI_ERROR',
            message: safeReason,
          },
        }),
        {
          status,
          headers: buildCorsHeaders(),
        }
      );
    }

    const outputText = isJsonRecord(data)
      && Array.isArray(data.candidates)
      && isJsonRecord(data.candidates[0])
      && isJsonRecord(data.candidates[0].content)
      && Array.isArray(data.candidates[0].content.parts)
      ? data.candidates[0].content.parts.map((part) => isJsonRecord(part) && typeof part.text === 'string' ? part.text : '').join('')
      : '';

    let responseText = outputText;
    if (action === 'identify' && outputText.trim()) {
      try {
        const identification = JSON.parse(outputText) as JsonRecord;
        const genus = typeof identification.genus === 'string' ? identification.genus.trim() : '';
        const species = typeof identification.species === 'string' ? identification.species.trim() : '';
        const taxonName = [genus, species].filter(Boolean).join(' ');
        const references: JsonRecord[] = [];
        const fetchJson = async (url: string): Promise<unknown> => {
          try {
            const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(1800) });
            return response.ok ? await response.json() : null;
          } catch { return null; }
        };
        if (taxonName && /^[A-Z][A-Za-z-]+(?:\s+[a-z][A-Za-z-]+)?$/.test(taxonName)) {
          const [gbif, powo] = await Promise.all([
            fetchJson('https://api.gbif.org/v1/species/match?name=' + encodeURIComponent(taxonName) + '&strict=true'),
            fetchJson('https://powo.science.kew.org/api/2/search?q=' + encodeURIComponent(taxonName) + '&perPage=5'),
          ]);
          if (isJsonRecord(gbif) && gbif.family === 'Orchidaceae'
              && typeof gbif.scientificName === 'string'
              && typeof gbif.confidence === 'number' && gbif.confidence >= 80) {
            const key = typeof gbif.acceptedUsageKey === 'number' ? gbif.acceptedUsageKey : gbif.usageKey;
            references.push({
              source: 'GBIF',
              url: typeof key === 'number' ? 'https://www.gbif.org/species/' + key : 'https://www.gbif.org/species/search?q=' + encodeURIComponent(taxonName),
              scientific_name: gbif.scientificName,
              rank: typeof gbif.rank === 'string' ? gbif.rank : undefined,
              confidence: gbif.confidence,
              verification_status: 'matched',
            });
          }
          const results = Array.isArray(powo) ? powo : isJsonRecord(powo) && Array.isArray(powo.results) ? powo.results : [];
          const exact = results.find((item) => isJsonRecord(item) && typeof item.name === 'string' && item.name.toLowerCase() === taxonName.toLowerCase());
          if (isJsonRecord(exact) && typeof exact.name === 'string') {
            references.push({
              source: 'Plants of the World Online (Kew)',
              url: 'https://powo.science.kew.org/search?q=' + encodeURIComponent(taxonName),
              scientific_name: exact.name,
              rank: typeof exact.rank === 'string' ? exact.rank : undefined,
              taxonomic_status: typeof exact.taxonomicStatus === 'string' ? exact.taxonomicStatus : undefined,
              verification_status: 'matched',
            });
          }
        }
        const grex = typeof identification.grex === 'string' ? identification.grex.trim() : '';
        if (grex) {
          references.push({
            source: 'RHS International Orchid Register',
            url: 'https://apps.rhs.org.uk/horticulturaldatabase/orchidregister/orchidresults.asp',
            scientific_name: grex,
            verification_status: 'search_link_only',
          });
        }
        identification.reference_sources = references.slice(0, 3);
        responseText = JSON.stringify(identification);
      } catch {
        // Preserve the model response if structured identification JSON is malformed.
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        provider: 'gemini',
        model: selectedModel,
        latency_ms,
        text: responseText,
      }),
      { headers: buildCorsHeaders() }
    );
  } catch (error: unknown) {
    const latency_ms = Date.now() - startTime;
    const safeError = error instanceof Error ? `${error.name}: ${error.message}`.replace(/\s+/g, ' ').slice(0, 240) : 'Unknown runtime error';
    console.error(`[gemini-proxy] unhandled request error latency_ms=${latency_ms} error=${safeError}`);
    return new Response(
      JSON.stringify({
        success: false,
        provider: 'gemini',
        latency_ms,
        error: {
          status: 500,
          code: 'SERVER_ERROR',
          message: 'AI service temporarily unavailable',
        },
      }),
      {
        status: 500,
        headers: buildCorsHeaders(),
      }
    );
  }
});