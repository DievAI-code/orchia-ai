import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const allowedOrigins = new Set([
  'https://orchia-ai.vercel.app',
  'http://localhost:8080',
  'http://localhost:3000',
  'http://127.0.0.1:8080',
  'http://127.0.0.1:3000',
]);
const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-admin-grant',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200, origin = '') {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      ...(origin ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {}),
    },
  });
}

function isAllowedPreview(origin: string) {
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' && /^orchia-ai(?:-[a-z0-9-]+)?-orchiaai\.vercel\.app$/i.test(url.hostname);
  } catch {
    return false;
  }
}

const encoder = new TextEncoder();
async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function normalizeLicense(value: unknown): { code: string; url: string } | null {
  const raw = String(value ?? '').trim();
  const normalized = raw.toLowerCase().replace(/legalcode\/?$/, '').replace(/ deed\/?$/, '');
  if (/publicdomain\/zero|creativecommons\.org\/publicdomain\/zero|cc0_1_0/i.test(raw)) {
    return { code: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' };
  }
  const match = normalized.match(/creativecommons\.org\/licenses\/(by-sa|by)\/(4\.0|3\.0|2\.5|2\.0)/i);
  if (!match) return null;
  const kind = match[1].toLowerCase() === 'by-sa' ? 'CC-BY-SA' : 'CC-BY';
  const version = match[2];
  return { code: version === '4.0' ? kind + '-4.0' : kind, url: `https://creativecommons.org/licenses/${match[1].toLowerCase()}/${version}/` };
}


function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

async function createImageEmbedding(
  imageUrl: string,
  scientificName: string,
  genus: string,
  description: string,
  apiKey: string,
): Promise<number[] | null> {
  const imageResponse = await fetch(imageUrl, { signal: AbortSignal.timeout(12000) });
  if (!imageResponse.ok) return null;
  const mimeType = (imageResponse.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (!['image/jpeg', 'image/png'].includes(mimeType)) return null;
  const declaredSize = Number(imageResponse.headers.get('content-length') ?? 0);
  if (declaredSize > 3 * 1024 * 1024) return null;
  const bytes = new Uint8Array(await imageResponse.arrayBuffer());
  if (!bytes.length || bytes.length > 3 * 1024 * 1024) return null;

  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      content: {
        parts: [
          { text: `task: search result | title: ${scientificName} | text: orchid botanical reference photograph; genus ${genus}; ${description.slice(0, 300)}` },
          { inline_data: { mime_type: mimeType, data: bytesToBase64(bytes) } },
        ],
      },
      outputDimensionality: 768,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) return null;
  const data = await response.json();
  const values = data?.embedding?.values;
  if (!Array.isArray(values) || values.length !== 768 || !values.every((v: unknown) => typeof v === 'number' && Number.isFinite(v))) return null;
  return values as number[];
}

function getCreator(media: Record<string, unknown>, occurrence: Record<string, unknown>) {
  const creator = String(media.creator ?? media.rightsHolder ?? occurrence.recordedBy ?? '').trim();
  return creator.slice(0, 300);
}

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get('Origin') ?? '';
  const allowed = !requestOrigin || allowedOrigins.has(requestOrigin) || isAllowedPreview(requestOrigin);
  if (!allowed) return json({ error: 'Origin not allowed' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { headers: { ...corsHeaders, ...(requestOrigin ? { 'Access-Control-Allow-Origin': requestOrigin } : {}) } });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, requestOrigin);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: 'Knowledge sync is not configured' }, 503, requestOrigin);

    const authHeader = req.headers.get('Authorization') ?? '';
    const accessToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    const adminGrant = req.headers.get('x-admin-grant') ?? '';
    if (!accessToken || !adminGrant) return json({ error: 'Admin session required' }, 401, requestOrigin);

    const service = createClient(supabaseUrl, serviceKey);
    const { data: { user }, error: authError } = await service.auth.getUser(accessToken);
    if (authError || !user) return json({ error: 'Authentication required' }, 401, requestOrigin);

    const tokenHash = await sha256(adminGrant);
    const { data: grant, error: grantError } = await service
      .from('admin_grants')
      .select('id')
      .eq('user_id', user.id)
      .eq('token_hash', tokenHash)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    if (grantError || !grant) return json({ error: 'Valid admin session required' }, 403, requestOrigin);

    const body = await req.json().catch(() => ({}));
    const requestedLimit = Number(body?.limit ?? 50);
    const requestedOffset = Number(body?.offset ?? 0);
    const limit = Number.isInteger(requestedLimit) ? Math.min(100, Math.max(10, requestedLimit)) : 50;
    const offset = Number.isInteger(requestedOffset) ? Math.min(100000, Math.max(0, requestedOffset)) : 0;

    // Resolve the current GBIF family key instead of relying on a hard-coded taxon id.
    const taxonResponse = await fetch('https://api.gbif.org/v1/species/match?name=Orchidaceae&rank=FAMILY&kingdom=Plantae', {
      headers: { 'Accept': 'application/json', 'User-Agent': 'OrchiLife-Knowledge/1.0 (orchid reference catalog)' },
      signal: AbortSignal.timeout(12000),
    });
    if (!taxonResponse.ok) throw new Error(`GBIF taxonomy lookup failed: HTTP ${taxonResponse.status}`);
    const taxon = await taxonResponse.json();
    const taxonKey = Number(taxon?.usageKey);
    if (!Number.isInteger(taxonKey) || taxon?.rank !== 'FAMILY') throw new Error('GBIF did not return a valid Orchidaceae family key');

    const params = new URLSearchParams({
      taxonKey: String(taxonKey),
      mediaType: 'StillImage',
      limit: String(limit),
      offset: String(offset),
    });
    // Use living observations and living specimens, excluding herbarium-only material.
    params.append('basisOfRecord', 'HUMAN_OBSERVATION');
    params.append('basisOfRecord', 'LIVING_SPECIMEN');
    const gbifResponse = await fetch(`https://api.gbif.org/v1/occurrence/search?${params.toString()}`, {
      headers: { 'Accept': 'application/json', 'User-Agent': 'OrchiLife-Knowledge/1.0 (orchid reference catalog)' },
      signal: AbortSignal.timeout(20000),
    });
    if (!gbifResponse.ok) throw new Error(`GBIF occurrence search failed: HTTP ${gbifResponse.status}`);
    const result = await gbifResponse.json();
    const rows: Record<string, unknown>[] = [];
    let skippedNoLicense = 0;
    let skippedNoCreator = 0;

    for (const occurrence of (Array.isArray(result?.results) ? result.results : []) as Record<string, unknown>[]) {
      const scientificName = String(occurrence.scientificName ?? '').trim();
      const rank = String(occurrence.taxonRank ?? '').toUpperCase();
      if (!scientificName || rank === 'FAMILY' || rank === 'ORDER' || rank === 'CLASS') continue;
      const mediaList = Array.isArray(occurrence.media) ? occurrence.media as Record<string, unknown>[] : [];
      for (let index = 0; index < mediaList.length; index++) {
        const media = mediaList[index];
        const imageUrl = String(media.identifier ?? '').trim();
        if (!/^https?:\/\//i.test(imageUrl) || !/image\//i.test(String(media.format ?? 'image/'))) continue;
        const license = normalizeLicense(media.license);
        if (!license) { skippedNoLicense++; continue; }
        const creator = getCreator(media, occurrence);
        if (!creator) { skippedNoCreator++; continue; }
        const occurrenceKey = String(occurrence.key ?? '');
        const datasetName = String(occurrence.datasetName ?? occurrence.datasetKey ?? 'GBIF dataset');
        const recordId = `${occurrenceKey}:${index}`;
        const attribution = license.code === 'CC0'
          ? `${creator}; CC0; via GBIF — ${datasetName}`
          : `${creator}; ${license.code}; via GBIF — ${datasetName}`;
        rows.push({
          source_name: 'GBIF Orchidaceae',
          source_record_id: recordId,
          source_page_url: `https://www.gbif.org/occurrence/${occurrenceKey}`,
          image_url: imageUrl,
          thumbnail_url: imageUrl,
          scientific_name: scientificName,
          genus: occurrence.genus ? String(occurrence.genus) : scientificName.split(/\s+/)[0],
          family: 'Orchidaceae',
          plant_organ: null,
          description: String(media.title ?? media.description ?? '').slice(0, 1000) || null,
          observed_country: occurrence.countryCode ? String(occurrence.countryCode) : null,
          observed_at: occurrence.eventDate ? String(occurrence.eventDate).slice(0, 10) : null,
          creator_name: creator,
          license_code: license.code,
          license_url: license.url,
          attribution_text: attribution,
          metadata: {
            gbifOccurrenceKey: occurrenceKey,
            gbifTaxonKey: occurrence.taxonKey ?? taxonKey,
            taxonRank: rank,
            datasetKey: occurrence.datasetKey ?? null,
            datasetName,
            publisher: occurrence.publishingOrg ?? null,
            rightsHolder: media.rightsHolder ?? null,
            mediaTitle: media.title ?? null,
            mediaDescription: media.description ?? null,
            originalLicense: media.license ?? null,
            retrievedAt: new Date().toISOString(),
          },
          review_status: 'approved',
          commercial_use_allowed: true,
        });
      }
    }

    let imported = 0;
    if (rows.length) {
      const { data, error } = await service
        .from('orchid_reference_images')
        .upsert(rows, { onConflict: 'source_name,source_record_id' })
        .select('id');
      if (error) throw new Error(`Database upsert failed: ${error.message}`);
      imported = data?.length ?? rows.length;
    }

    // Pre-compute a small batch of visual vectors once. The user photo can then
    // be matched against this catalog without re-embedding reference images.
    const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? Deno.env.get('GOOGLE_API_KEY') ?? '';
    let embeddedImages = 0;
    let embeddingSkipped = 0;
    if (geminiKey) {
      const { data: pending, error: pendingError } = await service
        .from('orchid_reference_images')
        .select('id,image_url,scientific_name,genus,description')
        .eq('review_status', 'approved')
        .is('embedding', null)
        .order('created_at', { ascending: true })
        .limit(8);
      if (pendingError) throw new Error(`Embedding queue query failed: ${pendingError.message}`);

      const queue = (pending ?? []) as Array<{
        id: string; image_url: string; scientific_name: string | null;
        genus: string | null; description: string | null;
      }>;
      const results = await Promise.all(queue.map(async (item) => {
        try {
          const values = await createImageEmbedding(
            item.image_url,
            item.scientific_name ?? 'Orchidaceae',
            item.genus ?? 'Orchidaceae',
            item.description ?? '',
            geminiKey,
          );
          if (!values) return false;
          const { error } = await service.from('orchid_reference_images')
            .update({ embedding: values, embedding_model: 'gemini-embedding-2:768', embedded_at: new Date().toISOString() })
            .eq('id', item.id);
          if (error) throw error;
          return true;
        } catch (error) {
          const message = error instanceof Error ? error.message : 'embedding failed';
          console.warn('[orchid-knowledge-sync] image embedding skipped:', message.slice(0, 120));
          return false;
        }
      }));
      embeddedImages = results.filter(Boolean).length;
      embeddingSkipped = results.length - embeddedImages;
    }

    return json({
      success: true,
      source: 'GBIF',
      family: 'Orchidaceae',
      taxonKey,
      requested: limit,
      offset,
      totalMatchingOccurrences: Number(result.count ?? 0),
      scannedOccurrences: Array.isArray(result.results) ? result.results.length : 0,
      importedImages: imported,
      embeddedImages,
      embeddingSkipped,
      embeddingModel: geminiKey ? 'gemini-embedding-2:768' : 'not_configured',
      skippedNoLicense,
      skippedNoCreator,
      nextOffset: offset + (Array.isArray(result.results) ? result.results.length : 0),
      endOfRecords: Boolean(result.endOfRecords),
    }, 200, requestOrigin);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Knowledge sync failed';
    console.error('[orchid-knowledge-sync]', message.slice(0, 240));
    return json({ error: 'Unable to synchronize orchid reference images', detail: message.slice(0, 180) }, 502, requestOrigin);
  }
});
