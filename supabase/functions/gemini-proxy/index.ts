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

const GEMINI_DEFAULT_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.8-flash';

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
    const model = requestedModel || GEMINI_DEFAULT_MODEL;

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


    // Action: M14 single-pass ORCHID SCANNER — one Gemini request, one scan usage.
    if (action === 'orchid-scan') {
      const imageAndContextParts = Array.isArray(contents?.[0]?.parts) ? [...contents[0].parts] : [];
      if (imageAndContextParts.length === 0) {
        throw new Error('Missing orchid image');
      }

      // Live external taxonomy lookup: identify a candidate from the uploaded image,
      // then verify it against GBIF at request time. No admin-managed image catalog is used.
      let externalReferenceContext = '';
      const externalLookupStartedAt = Date.now();
      let candidateScientificName = '';
      const referenceImageParts: JsonRecord[] = [];
      try {
        const identifyPrompt = [
          'Look at the attached plant photo and identify the most likely orchid taxon.',
          'Return JSON only: {"is_orchid": boolean, "scientific_name": string, "genus": string, "confidence": number, "visible_traits": string}.',
          'Use a scientific name only when the visible morphology supports it; otherwise return the best supported genus or an empty name.',
          'Do not diagnose disease or give care advice in this step.',
        ].join(String.fromCharCode(10));
        const identifyEndpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + geminiApiKey;
        const identifyResponse = await fetch(identifyEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(14000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [...imageAndContextParts, { text: identifyPrompt }] }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 180, responseMimeType: 'application/json' },
          }),
        });
        if (identifyResponse.ok) {
          const identifyData = await identifyResponse.json();
          const identifyText = identifyData?.candidates?.[0]?.content?.parts
            ?.map((part: Record<string, unknown>) => typeof part.text === 'string' ? part.text : '')
            .join('') ?? '';
          const identifyStart = identifyText.indexOf('{');
          const identifyEnd = identifyText.lastIndexOf('}');
          if (identifyStart >= 0 && identifyEnd > identifyStart) {
            const candidate = JSON.parse(identifyText.slice(identifyStart, identifyEnd + 1));
            const candidateName = String(candidate?.scientific_name ?? '').trim();
            const candidateGenus = String(candidate?.genus ?? '').trim();
            candidateScientificName = candidateName || candidateGenus;
            if (candidate?.is_orchid !== false && candidateScientificName) {
              const matchUrl = 'https://api.gbif.org/v1/species/match?name=' +
                encodeURIComponent(candidateScientificName) + '&kingdom=Plantae';
              const matchResponse = await fetch(matchUrl, {
                headers: { 'Accept': 'application/json', 'User-Agent': 'OrchiLife/1.0 (orchid identification)' },
                signal: AbortSignal.timeout(6500),
              });
              if (matchResponse.ok) {
                const taxon = await matchResponse.json();
                const family = String(taxon?.family ?? '');
                const taxonKey = Number(taxon?.usageKey);
                if (family.toLowerCase() === 'orchidaceae' && Number.isInteger(taxonKey)) {
                  const occurrenceParams = new URLSearchParams({
                    taxonKey: String(taxonKey),
                    mediaType: 'StillImage',
                    limit: '5',
                  });
                  const occurrenceResponse = await fetch(
                    'https://api.gbif.org/v1/occurrence/search?' + occurrenceParams.toString(),
                    {
                      headers: { 'Accept': 'application/json', 'User-Agent': 'OrchiLife/1.0 (orchid identification)' },
                      signal: AbortSignal.timeout(6500),
                    },
                  );
                  let occurrenceLines = '';
                  if (occurrenceResponse.ok) {
                    const occurrenceData = await occurrenceResponse.json();
                    const records = Array.isArray(occurrenceData?.results) ? occurrenceData.results.slice(0, 5) : [];
                    const mediaCandidates: Array<{ record: Record<string, unknown>; media: Record<string, unknown> }> = [];
                    occurrenceLines = records.map((record: Record<string, unknown>, index: number) => {
                      const mediaList = Array.isArray(record.media) ? record.media as Record<string, unknown>[] : [];
                      for (const media of mediaList) mediaCandidates.push({ record, media });
                      const occurrenceKey = String(record.key ?? '');
                      return [
                        (index + 1) + '. ' + String(record.scientificName ?? taxon.scientificName ?? candidateScientificName),
                        record.countryCode ? 'country=' + String(record.countryCode) : '',
                        record.eventDate ? 'date=' + String(record.eventDate).slice(0, 10) : '',
                        occurrenceKey ? 'record=https://www.gbif.org/occurrence/' + occurrenceKey : '',
                      ].filter(Boolean).join('; ');
                    }).join(String.fromCharCode(10));

                    // Fetch a few genuinely open-licensed GBIF photographs so Gemini can
                    // compare morphology directly, not merely read occurrence metadata.
                    const openMedia = mediaCandidates.filter(({ media }) => {
                      const license = String(media.license ?? '').trim();
                      const creator = String(media.creator ?? media.rightsHolder ?? '').trim();
                      const url = String(media.identifier ?? '').trim();
                      const openLicense = /creativecommons\.org\/publicdomain\/zero|creativecommons\.org\/licenses\/(by|by-sa)\/|publicdomain\/zero|cc0_1_0|^CC0$|^CC BY(?:-SA)?(?: 4\.0)?$/i.test(license);
                      return openLicense && creator && /^https?:\/\//i.test(url);
                    }).slice(0, 3);

                    const downloadedReferences = await Promise.all(openMedia.map(async ({ record, media }) => {
                      try {
                        const imageUrl = String(media.identifier);
                        const response = await fetch(imageUrl, { signal: AbortSignal.timeout(5500) });
                        if (!response.ok) return null;
                        const mimeType = String(response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
                        if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return null;
                        const declaredSize = Number(response.headers.get('content-length') ?? 0);
                        if (declaredSize > 2 * 1024 * 1024) return null;
                        const bytes = new Uint8Array(await response.arrayBuffer());
                        if (!bytes.length || bytes.length > 2 * 1024 * 1024) return null;
                        let binary = '';
                        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
                          binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
                        }
                        const occurrenceKey = String(record.key ?? '');
                        const creator = String(media.creator ?? media.rightsHolder ?? 'Unknown creator').slice(0, 120);
                        const license = String(media.license ?? 'Open license').slice(0, 120);
                        return {
                          mimeType,
                          data: btoa(binary),
                          label: 'GBIF reference photograph of ' + String(record.scientificName ?? taxon.scientificName ?? candidateScientificName) +
                            '; creator: ' + creator + '; license: ' + license +
                            (occurrenceKey ? '; source: https://www.gbif.org/occurrence/' + occurrenceKey : ''),
                        };
                      } catch {
                        return null;
                      }
                    }));
                    for (const reference of downloadedReferences) {
                      if (!reference) continue;
                      referenceImageParts.push(
                        { text: reference.label },
                        { inline_data: { mime_type: reference.mimeType, data: reference.data } },
                      );
                    }
                  }
                  externalReferenceContext = [
                    'Source: GBIF (Global Biodiversity Information Facility), live API lookup.',
                    'GBIF taxonomic match: ' + String(taxon.scientificName ?? candidateScientificName),
                    'Accepted/canonical name: ' + String(taxon.canonicalName ?? taxon.scientificName ?? candidateScientificName),
                    'Family: ' + family + '; genus: ' + String(taxon.genus ?? candidateGenus ?? ''),
                    'Taxonomic rank: ' + String(taxon.rank ?? 'unknown') + '; taxonomic status: ' + String(taxon.status ?? 'unknown'),
                    'GBIF taxon record: https://www.gbif.org/species/' + taxonKey,
                    occurrenceLines ? 'GBIF occurrence records:' + String.fromCharCode(10) + occurrenceLines : 'GBIF returned no image-bearing occurrence records for this taxon.',
                    'Open-licensed GBIF reference photos attached for direct visual comparison: ' + String(referenceImageParts.length / 2) + '.',
                    'GBIF is an external taxonomic/occurrence reference, not a diagnostic authority. Confirm identification from morphology; do not treat occurrence records as proof of disease.',
                  ].join(String.fromCharCode(10));
                }
              }
            }
          }
        }
      } catch (referenceError) {
        const message = referenceError instanceof Error ? referenceError.message : 'external lookup skipped';
        console.warn('[orchid-scan] live_gbif_lookup_skipped:', message.slice(0, 120));
      }
      console.log('[orchid-scan] live_gbif_lookup_ms=' + (Date.now() - externalLookupStartedAt) +
        ' candidate=' + Boolean(candidateScientificName) + ' source_context=' + Boolean(externalReferenceContext));

      // Keep orchid verification and the complete diagnosis in one model request.
      const unifiedPrompt = [
        'ORCHID CHECK — decide from the attached image(s), not from the fact that the user opened this feature.',
        'Set is_orchid=false ONLY if the visible subject is clearly a non-orchid plant or no plant is visible.',
        'If orchid morphology is reasonably compatible, including leaves without flowers, proceed with is_orchid=true. Uncertainty, cropping, angle, imperfect focus, or missing roots/flowers are NOT reasons to reject an orchid.',
        'For multiple plants, proceed if at least one visible plant is reasonably identifiable as an orchid; mention ambiguity in the diagnosis.',
        'If clearly not an orchid, return is_orchid=false with confidence and reason, and omit diagnostic fields.',
        'If it is or may reasonably be an orchid, set is_orchid=true and complete the full visual diagnosis below in the SAME response.',
        '',
        'FULL DIAGNOSTIC INSTRUCTIONS:',
        String(scanPrompt ?? '').slice(0, MAX_PROMPT_LENGTH),
        '',
        'LIVE OPEN-SOURCE BOTANICAL REFERENCE CHECK:',
        'Use this live GBIF taxonomy, occurrence information, and any attached open-licensed reference photographs to cross-check the candidate identification. Compare the user photo against the separately labeled GBIF photographs by visible morphology; they are reference examples, not proof of the exact individual or of disease.',
        externalReferenceContext || 'GBIF could not be reached or did not confirm an Orchidaceae taxon. Be transparent and rely on visible evidence; do not invent source verification.',
        'If GBIF confirms a taxon, mention the accepted scientific name and cite its GBIF species record in the relevant notes.',
        '',
        'REQUIRED RESPONSE LANGUAGE: ' + (String(language ?? '').toLowerCase().startsWith('ru') ? 'RUSSIAN ONLY. Every human-readable value, including all diagnosis, symptoms, possible causes, uncertainty, notes and recommendations, must be written in natural Russian. Keep JSON keys and enum values unchanged.' : 'ENGLISH ONLY. Every human-readable value must be written in natural English. Keep JSON keys and enum values unchanged.'),
        '',
        'FINAL RESPONSE CONTRACT — these rules override any example output format above:',
        'Return exactly ONE valid JSON object, without Markdown fences or prose.',
        'Put these three gate fields at the ROOT: is_orchid (boolean), confidence (number 0-100 for orchid decision), reason (short string).',
        'When is_orchid=true, put the COMPLETE diagnostic object fields at the SAME ROOT level: identification, analysis, color, flower_characteristics, watering_recommendation, light_recommendation, humidity_recommendation, temperature_recommendation. Do NOT nest them under another property.',
        'When is_orchid=false, return only is_orchid, confidence, and reason.',
        'Do not omit diagnostic details for an orchid. Follow the full diagnostic schema and all visual-evidence, uncertainty, and anti-false-healthy rules above.',
      ].join('\\n');

      const requestParts = [...imageAndContextParts, { text: unifiedPrompt }, ...referenceImageParts];
      const requestBody = {
        contents: [{ role: 'user', parts: requestParts }],
        generationConfig: {
          ...(isJsonRecord(generationConfig) ? generationConfig : {}),
          temperature: 0.2,
          maxOutputTokens: 1536,
          responseMimeType: 'application/json',
        },
      };

      const fallbackModel = model === 'gemini-3.6-flash' ? 'gemini-3.5-flash-lite' : 'gemini-3.6-flash';
      const modelsToTry = [model, fallbackModel];
      let activeModel = model;
      let geminiResponse: Response | null = null;
      let rawBody = '';
      let providerData: unknown = null;

      // Sequential failover only: never send the same image to two models concurrently.
      for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
        activeModel = modelsToTry[attempt];
        const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + activeModel + ':generateContent?key=' + geminiApiKey;
        try {
          geminiResponse = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(42_000),
            body: JSON.stringify(requestBody),
          });
          rawBody = await geminiResponse.text();
          providerData = null;
          if (rawBody) {
            try { providerData = JSON.parse(rawBody); } catch { providerData = null; }
          }
        } catch (requestError) {
          if (attempt < modelsToTry.length - 1) {
            console.warn('[orchid-scan] provider_transport_failure; trying sequential fallback model=' + modelsToTry[attempt + 1]);
            continue;
          }
          throw requestError;
        }

        if (geminiResponse.ok) break;

        const retryable = [429, 500, 502, 503, 504].includes(geminiResponse.status);
        if (retryable && attempt < modelsToTry.length - 1) {
          console.warn('[orchid-scan] provider_unavailable status=' + geminiResponse.status + '; trying sequential fallback model=' + modelsToTry[attempt + 1]);
          continue;
        }

        const providerError = isJsonRecord(providerData) && isJsonRecord(providerData.error)
          ? providerData.error
          : null;
        const safeMessage = geminiResponse.status === 429
          ? 'AI usage limit reached'
          : typeof providerError?.message === 'string' && providerError.message.trim()
            ? providerError.message.trim().slice(0, 300)
            : 'AI service temporarily unavailable';
        console.error('[orchid-scan] provider_error status=' + geminiResponse.status + ' model=' + activeModel + ' message=' + safeMessage);
        throw new Error(safeMessage);
      }

      if (!geminiResponse?.ok) {
        throw new Error('AI service temporarily unavailable');
      }

      const candidate = isJsonRecord(providerData) && Array.isArray(providerData.candidates) &&
        isJsonRecord(providerData.candidates[0]) ? providerData.candidates[0] : null;
      const candidateContent = candidate && isJsonRecord(candidate.content) ? candidate.content : null;
      const responseParts = candidateContent && Array.isArray(candidateContent.parts) ? candidateContent.parts : [];
      const rawText = responseParts
        .map((part) => isJsonRecord(part) && typeof part.text === 'string' ? part.text : '')
        .join('')
        .trim();

      // Extract the first balanced JSON object safely (handles braces in strings).
      const extractObject = (value: string): JsonRecord | null => {
        const fence = String.fromCharCode(96).repeat(3);
        const text = value.trim().replace(new RegExp('^' + fence + '(?:json)?\\s*', 'i'), '').replace(new RegExp(fence + '\\s*$'), '');
        const objectStart = text.indexOf('{');
        if (objectStart < 0) return null;
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let i = objectStart; i < text.length; i++) {
          const ch = text[i];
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
                const parsed: unknown = JSON.parse(text.slice(objectStart, i + 1));
                return isJsonRecord(parsed) ? parsed : null;
              } catch { return null; }
            }
          }
        }
        return null;
      };

      const parsed = extractObject(rawText);
      // An inconclusive gate must never discard a potentially valid orchid diagnosis.
      const isOrchid = parsed?.is_orchid !== false;
      const gate = {
        is_orchid: isOrchid,
        confidence: typeof parsed?.confidence === 'number' ? parsed.confidence : 0,
        reason: typeof parsed?.reason === 'string'
          ? parsed.reason
          : 'The orchid check was inconclusive; the full visual assessment was attempted.',
      };

      let scanText: string | null = null;
      if (isOrchid) {
        if (parsed) {
          const diagnostic = { ...parsed };
          delete diagnostic.is_orchid;
          delete diagnostic.confidence;
          delete diagnostic.reason;
          delete diagnostic.diagnosis;
          const nestedDiagnosis = isJsonRecord(parsed.diagnosis) ? parsed.diagnosis : null;
          const hasRootDiagnostic = isJsonRecord(diagnostic.identification) || isJsonRecord(diagnostic.analysis);
          scanText = hasRootDiagnostic
            ? JSON.stringify(diagnostic)
            : nestedDiagnosis
              ? JSON.stringify(nestedDiagnosis)
              : rawText;
        } else {
          // Existing client parser will return its guarded "attention" fallback.
          scanText = rawText;
        }
      }

      console.log('[orchid-scan] mode=single-pass');
      console.log('[orchid-scan] response_text_len=' + rawText.length);
      console.log('[orchid-scan] gate_parse_ok=' + (parsed !== null && typeof parsed.is_orchid === 'boolean'));
      console.log('[orchid-scan] is_orchid=' + gate.is_orchid);
      console.log('[orchid-scan] diagnostic_present=' + Boolean(scanText));

      const latency_ms = Date.now() - startTime;
      return new Response(
        JSON.stringify({
          success: true,
          provider: 'gemini',
          model: activeModel,
          latency_ms,
          gate: JSON.stringify(gate),
          scan: scanText,
        }),
        { headers: buildCorsHeaders() }
      );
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

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
    const requestBody: JsonRecord = { contents };

    if (systemInstruction) {
      requestBody.systemInstruction = {
        parts: [{ text: typeof systemInstruction === 'string' ? systemInstruction.slice(0, MAX_PROMPT_LENGTH) : systemInstruction }],
      };
    }

    if (generationConfig) {
      requestBody.generationConfig = generationConfig;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    const latency_ms = Date.now() - startTime;
    const status = res.status;

    // Safe diagnostics (never prints the API key or the request body).
    console.log(
      `[gemini-proxy] action=${action} hasKey=${Boolean(geminiApiKey)} geminiStatus=${status}`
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
          model,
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

    const outputText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    return new Response(
      JSON.stringify({
        success: true,
        provider: 'gemini',
        model,
        latency_ms,
        text: outputText,
      }),
      { headers: buildCorsHeaders() }
    );
  } catch (error: unknown) {
    const latency_ms = Date.now() - startTime;
    const safeError = error instanceof Error ? `${error.name}: ${error.message}`.replace(/\\s+/g, ' ').slice(0, 240) : 'Unknown runtime error';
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