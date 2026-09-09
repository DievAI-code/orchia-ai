#!/usr/bin/env node
// =====================================================================
// ORCHIA AI — M23.5 Safe Orchid Taxonomy Import (TEST/partial import)
// ---------------------------------------------------------------------
// Imports REAL accepted Orchidaceae species (canonical taxa) from GBIF
// (source mirror of the Catalogue of Life backbone / ChecklistBank) into
// the EXISTING `orchid_species` table.
//
// Design guarantees (per M23.5):
//   * Does NOT change Supabase schema, auth, CRUD, Gemini, or AI Doctor.
//   * Does NOT create tables / columns / new constraints.
//   * Does NOT overwrite existing rows.
//   * Dedup is done at the SCRIPT level (normalize + existing lookup),
//     never via a made-up unique constraint on the DB.
//   * Only real accepted species; no fake/demo data. No iNaturalist.
//
// AUTH modes:
//   A) SERVICE_ROLE_KEY (bypasses RLS; the recommended mode for imports)
//        $env:ORCHIA_SUPABASE_SERVICE_ROLE = "sb_secret_..."
//   B) ANON key + a founder JWT (must satisfy is_founder() RLS check)
//        $env:VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
//        $env:ORCHIA_ACCESS_TOKEN = "eyJ... (founder JWT)"
//
// Usage (PowerShell):
//   # Dry-run (no writes): preview what WOULD be inserted.
//   node scripts/import-col-species.mjs --dry-run --limit 100
//
//   # Test batch (~100 real records):
//   $env:ORCHIA_SUPABASE_SERVICE_ROLE = "sb_secret_..."
//   node scripts/import-col-species.mjs --limit 100
//
//   # Full import (only after the test batch passes and you confirm):
//   $env:ORCHIA_SUPABASE_SERVICE_ROLE = "sb_secret_..."
//   node scripts/import-col-species.mjs --limit 400 --sourceLabel "ORCHIA TAXONOMY v1"
//
// Exit codes: 0 ok, 1 error (dry-run never writes).
// =====================================================================

import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// --- load optional .env.local (names only, like scripts/orchia-live-scan.ps1)
function env(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  const envPath = path.resolve(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) return null;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([\w.]+)=(.*)$/);
    if (m && m[1] === key) return m[2].trim().replace(/^["']|["']$/g, '');
  }
  return null;
}

// --- CLI args
const args = process.argv.slice(2);
function flag(name) {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return null;
  const v = args[i + 1];
  return v && !v.startsWith('--') ? v : '';
}
const DRY_RUN = args.includes('--dry-run');
const LIMIT = parseInt(flag('limit') || '100', 10);
const SOURCE_LABEL = flag('sourceLabel') || 'ORCHIA TAXONOMY (GBIF/COL)';
const SOURCE_LICENSE = env('ORCHIA_SOURCE_LICENSE') || 'CC BY 4.0 (GBIF database)';
// Only allow conservative, well-scoped batches. Never allow full auto-run.
const HARD_LIMIT = 1000;
if (!Number.isFinite(LIMIT) || LIMIT < 1) throw new Error('--limit must be a positive integer');
if (LIMIT > HARD_LIMIT) throw new Error(`--limit capped at ${HARD_LIMIT} per run (safe import)`);

// --- config
const SUPABASE_URL = (env('VITE_SUPABASE_URL') || '').replace(/\/$/, '');
const SERVICE_ROLE = env('ORCHIA_SUPABASE_SERVICE_ROLE') || '';
const ANON_KEY = env('VITE_SUPABASE_ANON_KEY') || env('SUPABASE_ANON_KEY') || '';
const ACCESS_TOKEN = env('ORCHIA_ACCESS_TOKEN') || '';
if (!SUPABASE_URL) throw new Error('VITE_SUPABASE_URL required (or set in .env.local)');
if (!SERVICE_ROLE && !(ANON_KEY && ACCESS_TOKEN)) {
  throw new Error('Auth: set ORCHIA_SUPABASE_SERVICE_ROLE (recommended) OR VITE_SUPABASE_ANON_KEY + ORCHIA_ACCESS_TOKEN (founder JWT).');
}

// --- GBIF species search: mirror of COL backbone / ChecklistBank, family Orchidaceae.
const GBIF_API = 'https://api.gbif.org/v1/species/search';
const FAMILY = 'Orchidaceae';

function normalize(s) {
  return String(s || '').trim().toLowerCase();
}

function scientificNameKey(name) {
  return normalize(name).replace(/\s+/g, ' ');
}


// ORCHIDACEAE GBIF usageKey (family node), resolved via /species/match?name=Orchidaceae&rank=FAMILY.
const GBIF_ORCHIDACEAE_KEY = env('GBIF_ORCHIDACEAE_KEY') || '7689';

// Per-request timeout (ms) and pagination batch size for GBIF.
const GBIF_PAGE = 100;
const GBIF_TIMEOUT_MS = 30000;
const GBIF_MAX_RETRIES = 3;

async function gbifFetchWithRetry(url) {
  let attempt = 0;
  for (;;) {
    attempt++;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), GBIF_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'orchia-taxonomy-import/1.0' },
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`GBIF HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (e) {
      if (attempt > GBIF_MAX_RETRIES) {
        throw e;
      }
      const backoffMs = 1000 * Math.pow(2, attempt - 1); // 1s, 2s, 4s
      console.log(`[gbifFetchWithRetry] attempt=${attempt} failed (${e.message}); retry in ${backoffMs}ms`);
      await new Promise((r) => setTimeout(r, backoffMs));
    } finally {
      clearTimeout(timer);
    }
  }
}

async function gbifSearch(limit) {
  const out = [];
  let offset = 0;
  for (;;) {
    const url = `${GBIF_API}?higherTaxonKey=${encodeURIComponent(GBIF_ORCHIDACEAE_KEY)}&taxonomicStatus=ACCEPTED&rank=SPECIES&limit=${GBIF_PAGE}&offset=${offset}`;
    const json = await gbifFetchWithRetry(url);
    const batch = json.results || [];
    out.push(...batch);
    if (batch.length < GBIF_PAGE) break; // last page reached
    offset += GBIF_PAGE;
    if (out.length >= limit) break; // we have enough
  }
  return out.slice(0, limit);
}

function gbifToRecord(r) {
  const canonical = (r.canonicalName || r.scientificName || '').trim();
  if (canonical.split(' ').length < 2) return null; // genus-only, not a species
  const words = canonical.split(' ').filter(Boolean);
  const genus = (r.genus || words[0] || '').trim();
  const speciesName = (words.slice(0, 2).join(' ') || canonical).trim();
  const synonyms = Array.isArray(r.synonyms) && r.synonyms.length
    ? r.synonyms.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20)
    : [];
  return {
    scientific_name: canonical,
    genus: genus || null,
    species_name: speciesName || canonical,
    family: FAMILY,
    synonyms,
    source: SOURCE_LABEL,
    source_license: SOURCE_LICENSE,
  };
}

async function supabaseFetch(pathname, opts) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (SERVICE_ROLE) {
    headers['apikey'] = SERVICE_ROLE;
    headers['Authorization'] = `Bearer ${SERVICE_ROLE}`;
  } else {
    headers['apikey'] = ANON_KEY;
    headers['Authorization'] = `Bearer ${ACCESS_TOKEN}`;
  }
  const res = await fetch(`${SUPABASE_URL}${pathname}`, { ...opts, headers });
  const body = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${res.status} ${pathname} :: ${body.slice(0, 300)}`);
  }
  if (!body) return null;
  return JSON.parse(body);
}

async function existingKeys() {
  const out = new Set();
  let from = 0;
  const PAGE = 1000;
  for (;;) {
    const rows = await supabaseFetch(`/rest/v1/orchid_species?select=scientific_name&limit=${PAGE}&offset=${from}`);
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const r of rows) if (r && r.scientific_name) out.add(scientificNameKey(r.scientific_name));
    if (rows.length < PAGE) break;
    from += PAGE;
    if (from > 20000) break; // safety rail
  }
  return out;
}

async function insertRecord(rec) {
  const payload = {
    scientific_name: rec.scientific_name,
    genus: rec.genus,
    species_name: rec.species_name,
    family: rec.family,
    synonyms: rec.synonyms.length ? rec.synonyms : null,
    source: rec.source,
    source_license: rec.source_license,
  };
  await supabaseFetch('/rest/v1/orchid_species', { method: 'POST', body: JSON.stringify(payload) });
}

// Batch INSERT (array payload) into orchid_species with per-batch timeout + retries.
const INSERT_BATCH_SIZE = 100;
const INSERT_TIMEOUT_MS = 30000;
const INSERT_MAX_RETRIES = 3;

async function insertBatchWithRetry(rows, batchIndex) {
  const body = JSON.stringify(rows);
  let attempt = 0;
  for (;;) {
    attempt++;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), INSERT_TIMEOUT_MS);
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (SERVICE_ROLE) {
      headers['apikey'] = SERVICE_ROLE;
      headers['Authorization'] = `Bearer ${SERVICE_ROLE}`;
    } else {
      headers['apikey'] = ANON_KEY;
      headers['Authorization'] = `Bearer ${ACCESS_TOKEN}`;
    }
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/orchid_species`, {
        method: 'POST',
        headers,
        body,
        signal: ctrl.signal,
      });
      const respBody = await res.text().catch(() => '');
      if (!res.ok) {
        throw new Error(`Supabase HTTP ${res.status} batch=${batchIndex} :: ${respBody.slice(0, 300)}`);
      }
      return;
    } catch (e) {
      if (attempt > INSERT_MAX_RETRIES) {
        console.error(`[insertBatchWithRetry] batch=${batchIndex} FAILED after ${attempt} attempts: ${e.message}`);
        throw e;
      }
      const backoffMs = 1000 * Math.pow(2, attempt - 1); // 1s, 2s, 4s
      console.log(`[insertBatchWithRetry] batch=${batchIndex} attempt=${attempt} failed (${e.message}); retry in ${backoffMs}ms`);
      await new Promise((r) => setTimeout(r, backoffMs));
    } finally {
      clearTimeout(timer);
    }
  }
}


async function main() {
  console.log(`[import-col-species] mode=${DRY_RUN ? 'DRY-RUN (no writes)' : 'LIVE'} limit=${LIMIT} family=${FAMILY}`);
  if (DRY_RUN) console.log('[import-col-species] Running in dry-run: nothing will be written to the database.');

  // 1) Fetch accepted species from source pipeline.
  const raw = await gbifSearch(LIMIT);
  console.log(`[import-col-species] fetched ${raw.length} accepted species from source pipeline`);

  const records = raw.map(gbifToRecord).filter(Boolean);
  console.log(`[import-col-species] usable canonical species records: ${records.length}`);

  // 2) Dedup against existing DB + within batch.
  const existing = await existingKeys();
  const seen = new Set();
  const toInsert = [];
  const dups = { existing: 0, withinBatch: 0 };
  for (const rec of records) {
    const key = scientificNameKey(rec.scientific_name);
    if (!key) continue;
    if (existing.has(key)) { dups.existing++; continue; }
    if (seen.has(key)) { dups.withinBatch++; continue; }
    seen.add(key);
    toInsert.push(rec);
  }
  console.log(`[import-col-species] existing-in-db skipped: ${dups.existing}; within-batch duplicates skipped: ${dups.withinBatch}`);
  console.log(`[import-col-species] will insert: ${toInsert.length}`);

  // 3) Insert (unless dry-run), in batches of INSERT_BATCH_SIZE.
  let inserted = 0;
  if (!DRY_RUN) {
    for (let start = 0; start < toInsert.length; start += INSERT_BATCH_SIZE) {
      const batch = toInsert.slice(start, start + INSERT_BATCH_SIZE);
      const batchIndex = Math.floor(start / INSERT_BATCH_SIZE) + 1;
      try {
        await insertBatchWithRetry(batch, batchIndex);
        inserted += batch.length;
        console.log(`[import-col-species] inserted ${inserted}/${toInsert.length} (batch ${batchIndex})`);
      } catch (e) {
        if (/duplicate key|23505/i.test(String(e && e.message))) {
          // Batch conflicted with existing DB rows: retry row-by-row, keeping duplicate-skip semantics.
          console.log(`[import-col-species] batch ${batchIndex} had duplicate-key conflicts; inserting row-by-row`);
          for (const rec of batch) {
            try {
              await insertRecord(rec);
              inserted++;
            } catch (e2) {
              if (/duplicate key|23505/i.test(String(e2 && e2.message))) { dups.existing++; continue; }
              throw e2;
            }
          }
          console.log(`[import-col-species] inserted ${inserted}/${toInsert.length} (after row-by-row for batch ${batchIndex})`);
          continue;
        }
        console.error(`[import-col-species] batch ${batchIndex}/${Math.ceil(toInsert.length / INSERT_BATCH_SIZE)} final error: ${e && e.message}`);
        throw e;
      }
    }
  } else {
    toInsert.slice(0, 5).forEach((r, i) => {
      console.log(`sample[${i}] scientific_name="${r.scientific_name}" genus="${r.genus}" synonyms=${r.synonyms.length}`);
    });
  }

  console.log('--- RESULT ---');
  console.log(`processed       : ${records.length}`);
  console.log(`duplicates(skip): ${dups.existing + dups.withinBatch}`);
  console.log(`inserted        : ${inserted}${DRY_RUN ? '  (0 — dry-run, no writes)' : ''}`);
  console.log(`source          : ${SOURCE_LABEL}`);
  console.log(`source_license  : ${SOURCE_LICENSE}`);

  if (DRY_RUN) {
    console.log('\n[DRY-RUN PASSED] To run the real TEST BATCH (~100), set the service role key and run:');
    console.log('  node scripts/import-col-species.mjs --limit 100');
  }
}

main().catch((e) => {
  console.error('[import-col-species] FAILED:', e.message);
  process.exit(1);
});

