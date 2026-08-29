# =====================================================================
# ORCHIA AI — Live two-stage Orchid Scanner test (M13/M14)
# ---------------------------------------------------------------------
# Securely calls the deployed `gemini-proxy` edge function with action
# `orchid-scan` using YOUR real photo of an orchid.
#
# Usage (PowerShell):
#   $env:ORCHIA_EMAIL = "you@example.com"
#   $env:ORCHIA_PASSWORD = "your-app-password"
#   .\scripts\orchia-live-scan.ps1 -Image "C:\path\to\sick-orchid.jpg"
#
# Or, if you already have a valid Supabase access_token (JWT):
#   $env:ORCHIA_TOKEN = "eyJ..."
#   .\scripts\orchia-live-scan.ps1 -Image "C:\path\to\sick-orchid.jpg"
#
# Never logs: GEMINI_API_KEY, Supabase service key, access_token, or the
# full image base64. Only prints the Gate result + a truncated Stage-2 text.
# =====================================================================
param(
  [Parameter(Mandatory = $true)][string]$Image,
  [ValidateSet('ru', 'en')][string]$Language = 'ru'
)

$ErrorActionPreference = 'Stop'

# --- load env (names only) ------------------------------------------
function Get-EnvFileValue($name) {
  if (-not (Test-Path '.env.local')) { return $null }
  foreach ($line in Get-Content '.env.local') {
    if ($line -match ('^{0}=(.*)$' -f $name)) { return $Matches[1].Trim() }
  }
  return $null
}

$SUPABASE_URL = "https://fvnooxlcmzmkbqbbyued.supabase.co"

$SUPABASE_ANON_KEY = ((Get-Content ".env.local" |
  Where-Object { $_ -match '^\s*VITE_SUPABASE_ANON_KEY\s*=' }) |
  Select-Object -First 1 |
  ForEach-Object {
    ($_ -split '=', 2)[1].Trim().Trim('"').Trim("'")
  })

if (-not $SUPABASE_URL -or -not $SUPABASE_ANON_KEY) {
  Write-Error 'VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not found in .env.local'
  exit 1
}

# --- image file check ------------------------------------------------
if (-not (Test-Path $Image)) { Write-Error "Image not found: $Image"; exit 1 }
$mime = switch ([System.IO.Path]::GetExtension($Image).ToLower()) {
  '.png'  { 'image/png' }
  '.webp' { 'image/webp' }
  default { 'image/jpeg' }
}
$bytes = [System.IO.File]::ReadAllBytes((Resolve-Path $Image).Path)
$b64 = [System.Convert]::ToBase64String($bytes)
Write-Host "[ORCHIA SCAN] image=$Image size=$($bytes.Length) bytes mime=$mime"

# --- auth: token OR email/password -----------------------------------
$accessToken = $env:ORCHIA_TOKEN
if (-not $accessToken) {
  $email = $env:ORCHIA_EMAIL
  $password = $env:ORCHIA_PASSWORD
  if (-not $email -or -not $password) {
    Write-Error 'Set $env:ORCHIA_TOKEN OR ($env:ORCHIA_EMAIL + $env:ORCHIA_PASSWORD).'
    exit 1
  }
  $authBody = @{ email = $email; password = $password } | ConvertTo-Json
  $authRes = Invoke-RestMethod -Method Post `
    -Uri "$SUPABASE_URL/auth/v1/token?grant_type=password" `
    -Headers @{ 'apikey' = $SUPABASE_ANON_KEY; 'Content-Type' = 'application/json' } `
    -Body $authBody
  $accessToken = $authRes.access_token
  Write-Host "[ORCHIA SCAN] authenticated ok (password grant)"
}
if (-not $accessToken) { Write-Error 'Could not obtain access_token'; exit 1 }

# --- edge function payload (mirrors client scanOrchidWithGate) -------
$contents = @(@{
  role        = 'user'
  parts       = @(
    @{ inline_data = @{ mime_type = $mime; data = $b64 } }
  )
})

$gatePrompt = @'
Determine whether the photographed plant is an orchid (family: Orchidaceae).

Answer ONLY this "is it an orchid?" question. Do NOT identify species. Do NOT assess health. Do NOT use any knowledge base.

RULES:
1. Rose, cactus, succulent, ficus, monstera, fern, tomato or any non-orchid -> is_orchid=false.
2. Several plants or cannot be confident -> is_orchid=false.
3. Cropped/blurry/poor image or insufficient evidence -> do NOT guess orchid.
4. NEVER use KB to decide.
5. Do NOT assume orchid just because the user opened the Scanner.

Confirm orchid only by orchid traits: bilaterally symmetric flowers with three sepals/petals and a lip (labellum), and/or silvery velamen aerial roots, and/or monopodial/pseudobulb growth with thick waxy leaves.

Answer with ONLY valid JSON:
{ "is_orchid": true, "confidence": 99, "reason": "<why>" }
'@

$scanPrompt = @'
Analyze this single orchid photo and return BOTH botanical identification AND a health diagnosis in ONE structured JSON object.

## DEEP VISUAL DIAGNOSTIC PROTOCOL
LEAVES: green/yellow/pale/brown/black; count clearly discolored leaves; spots; necrotic/water-soaked areas; wilting, wrinkles, curling, holes, mechanical damage, sunburn, leaf drop, lesions, pest signs. If any clearly abnormal leaf -> leaves_abnormal=true.
ROOTS: assess ONLY if clearly visible (green/silver/brown/black/mushy/dry/damaged). If not visible -> roots_visible=false, never claim roots healthy.
CROWN/GROWTH POINT: if visible check discoloration/softness/rot/damage; if not visible state "not assessed".
STEM/PSEUDOBULBS: if applicable check discoloration/rot/shriveling/damage.
FLOWERS/BUDS: wilt, spots, premature dropping, deformation, pests.
PESTS: only visually confirmed (scale, mealybugs, aphids, thrips, mite webbing).
POT/SUBSTRATE: if visible note waterlogging/decomposition/algae/poor drainage as an observation, not a proven cause.

## ABSOLUTE HEALTH RULE
A plant MUST NOT be "healthy" if the image shows ANY clearly visible abnormality (one clearly yellow leaf; black/brown lesion; rot; pest infestation; severe wrinkles; dehydration; damaged crown; abnormal roots). Even one visible symptom forbids overall_status="healthy".

## YELLOW LEAF RULE
If a yellow leaf is clearly visible -> yellow_leaves=true, yellow_leaf_count=<count or null>. detected_signs must state the concrete observation, never "Stable visual condition".

## FACT VS CAUSE
State only what is visibly present. Causes must be hypotheses: "possible causes include ...", "cannot be confirmed from this image".

## IMAGE QUALITY
If dark/blurry/too-far/partially-hidden -> lower confidence, fill uncertainty.

## HEALTH SCORE
Base health_score (0-100) on real visible findings: fully healthy -> high; one mild issue -> below healthy range; multiple -> substantially lower; severe -> low; critical -> very low. Never force 85/100 when abnormality is visible.

Answer with ONLY valid JSON using the following shape (replace placeholder values from the image):
{
  "identification": {
    "genus": "Orchidaceae",
    "species": "species uncertain",
    "hybrid": null,
    "confidence": 70,
    "common_name": null,
    "uncertainty": "medium",
    "visual_features": ["<observed>"],
    "notes": ["<care notes>"]
  },
  "analysis": {
    "overall_status": "healthy|attention|critical",
    "health_score": 60,
    "detected_signs": ["<each concrete visual finding>"],
    "possible_causes": ["<hypotheses only>"],
    "recommendations": ["<actionable advice>"],
    "risk_level": "medium",
    "follow_up_days": 7,
    "visual_observations": {
      "yellow_leaves": false, "yellow_leaf_count": null,
      "brown_spots": false, "black_spots": false, "necrosis_visible": false,
      "wilting": false, "wrinkling": false, "leaves_abnormal": false,
      "root_rot_visible": false, "roots_visible": false,
      "crown_visible": false, "crown_abnormal": false,
      "stem_pseudobulbs_abnormal": false, "flower_issues": false,
      "buds_abnormal": false, "pests_visible": false,
      "dehydration_signs": false, "overwatering_signs": false,
      "image_quality": "medium",
      "overall_visual_condition": "moderate_issue"
    }
  },
  "color": null,
  "flower_characteristics": [],
  "watering_recommendation": null,
  "light_recommendation": null,
  "humidity_recommendation": null,
  "temperature_recommendation": null
}
'@

$body = @{
  action            = 'orchid-scan'
  contents          = $contents
  gatePrompt        = $gatePrompt
  scanPrompt        = $scanPrompt
  generationConfig  = @{ temperature = 0.2; maxOutputTokens = 2048 }
} | ConvertTo-Json -Depth 8


# --- call deployed edge function -------------------------------------
$edgeUrl = "$SUPABASE_URL/functions/v1/gemini-proxy"
$headers = @{
  'apikey'          = $SUPABASE_ANON_KEY
  'Authorization'   = "Bearer $accessToken"
  'Content-Type'    = 'application/json'
}

Write-Host "[ORCHIA SCAN] POST $edgeUrl (action=orchid-scan)"
try {
  $resp = Invoke-RestMethod -Method Post -Uri $edgeUrl -Headers $headers -Body $body
} catch {
  $status = $_.Exception.Response.StatusCode.value__
  $errBody = ''
  try {
    $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
    $errBody = $reader.ReadToEnd()
  } catch { }
  Write-Host "[ORCHIA SCAN] HTTP $status error: $errBody"
  exit 1
}

# --- print result (no secrets, truncated base64 never shown) ----------
Write-Host ""
Write-Host "=========================="
Write-Host " GATE (Stage 1)"
Write-Host "=========================="
if ($null -eq $resp.gate) {
  Write-Host "  gate: (empty)"
} else {
  $gateStr = if ($resp.gate -is [string]) { $resp.gate } else { $resp.gate | ConvertTo-Json -Compress }
  try {
    $gateObj = $gateStr | ConvertFrom-Json
    Write-Host ("  is_orchid   : {0}" -f $gateObj.is_orchid)
    Write-Host ("  confidence  : {0}" -f $gateObj.confidence)
    Write-Host ("  reason      : {0}" -f $gateObj.reason)
  } catch {
    Write-Host "  raw gate: $gateStr"
  }
  Write-Host "[ORCHIA SCAN] Gate done"
}

Write-Host ""
Write-Host "=========================="
Write-Host " STAGE 2 diagnostic"
Write-Host "=========================="
if ($null -eq $resp.scan) {
  Write-Host "  scan: (null) - plant is NOT an orchid, Stage 2 was NOT executed."
} else {
  $scanText = if ($resp.scan -is [string]) { $resp.scan } else { $resp.scan | ConvertTo-Json -Compress }
  Write-Host "  scan (truncated to 1200 chars):"
  $trunc = if ($scanText.Length -gt 1200) { $scanText.Substring(0, 1200) + '...' } else { $scanText }
  Write-Host $trunc
  Write-Host "[ORCHIA SCAN] Stage 2 executed"
}

Write-Host ""
Write-Host ("[ORCHIA SCAN] provider={0} model={1} latency_ms={2}" -f $resp.provider, $resp.model, $resp.latency_ms)
Write-Host "DONE"

