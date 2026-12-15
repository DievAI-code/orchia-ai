import fs from 'node:fs';
import assert from 'node:assert/strict';

const client = fs.readFileSync('src/services/ai/geminiProvider.ts', 'utf8');
const router = fs.readFileSync('src/services/ai/aiRouter.ts', 'utf8');
const aiTypes = fs.readFileSync('src/services/ai/types.ts', 'utf8');
const proxy = fs.readFileSync('supabase/functions/gemini-proxy/index.ts', 'utf8');

const clientCalls = [...client.matchAll(/this\.callProxy\(\{\s*action:\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
const allCallSites = (client.match(/this\.callProxy\(\{/g) || []).length;
assert.equal(clientCalls.length, allCallSites, 'Every Gemini proxy call must declare an explicit action.');

const usageBlock = proxy.match(/const usageAction[\s\S]*?if \(action !== 'test-connection'\)/)?.[0];
assert.ok(usageBlock, 'Proxy usage-action classification block must exist.');
assert.ok(usageBlock.includes("action === 'identify' || action === 'test-vision'") && usageBlock.includes("action === 'orchid-scan' || action === 'analyze'"), 'Scanner identify and Doctor orchid-scan must reserve their separate usage buckets.');
const accepted = new Set([...usageBlock.matchAll(/action === ['"]([^'"]+)['"]/g)].map((m) => m[1]));
for (const action of new Set(clientCalls)) {
  if (action === 'test-connection') continue;
  assert.ok(accepted.has(action), 'Client action "' + action + '" is not classified for server-side quota enforcement.');
}

const clientModel = client.match(/const DEFAULT_MODEL = ['"]([^'"]+)['"]/)?.[1];
const routerModel = router.match(/new GeminiProvider\(['"]([^'"]+)['"]\)/)?.[1];
const serverModels = proxy.match(/const ALLOWED_MODELS = new Set\(\[([\s\S]*?)\]\);/)?.[1] || '';
assert.ok(clientModel, 'Client default Gemini model must be explicit.');
assert.equal(routerModel, clientModel, 'AI router and Gemini provider model defaults must match.');
assert.equal(clientModel, 'gemini-3.6-flash', 'AI image analysis must default to the stable Flash model.');
assert.ok(serverModels.includes("'" + clientModel + "'") || serverModels.includes('"' + clientModel + '"'), 'Proxy allowlist must include client model "' + clientModel + '".');

assert.ok(client.includes('supabase.auth.getSession()'), 'Proxy requests must require an authenticated Supabase session.');
assert.ok(client.includes('access_token') && client.includes('Authorization'), 'Proxy requests must forward the user JWT.');
assert.ok(client.includes("const chatModel = 'gemini-3.5-flash-lite'"), 'Interactive chat must use Gemini 3.5 Flash-Lite.');
assert.ok(client.includes("thinkingConfig: { thinkingLevel: 'MINIMAL' }"), 'Interactive chat must use MINIMAL thinking for lower first-token latency.');
assert.ok(client.includes('maxOutputTokens: 2048'), 'Interactive chat must use a bounded output budget.');
assert.ok(client.includes("model: 'local-greeting'"), 'Standalone greetings must bypass Gemini generation.');
assert.ok(proxy.includes('chat stream metrics model='), 'Streaming chat must log first-chunk, stream, and recovery timing.');
assert.ok(proxy.includes('authClient.auth.getUser(token)'), 'Edge Function must validate the user JWT.');
assert.ok(proxy.includes("adminDb.rpc('consume_ai_usage'"), 'Edge Function must reserve AI usage server-side.');
assert.ok(proxy.includes("code: 'USAGE_CHECK_FAILED'"), 'Quota RPC errors must fail closed.');
assert.ok(proxy.includes('Array.isArray(data) ? data[0] : data'), 'Quota RPC must accept the one-row RETURNS TABLE result.');
assert.ok(proxy.includes("if (action === 'chat' && stream === true)"), 'Streaming chat route must exist.');
assert.ok(proxy.includes('for (const fallbackModel of [...new Set(fallbackModels)])'), 'Streaming chat must try an ordered set of fallback models.');
assert.ok(proxy.includes("? ['gemini-3.6-flash', 'gemini-3.8-flash']"), 'Streaming chat must fall back to stable Flash models when the primary is overloaded.');
assert.ok(proxy.includes('chat fallback succeeded'), 'Fallback path must emit a safe success diagnostic.');
assert.ok(proxy.includes("const fallbackModels = [...new Set([model, 'gemini-3.6-flash', 'gemini-3.5-flash-lite'])]"), 'Vision identification and analysis must retry stable Flash models.');
assert.ok(proxy.includes('provider_transport_failure action='), 'Vision requests must recover from provider timeouts.');
assert.ok(proxy.includes("requestExpert('orchid phytopathologist'"), 'AI Doctor must run an independent phytopathology specialist.');
assert.ok(proxy.includes("requestExpert('orchid cultivation specialist'"), 'AI Doctor must run an independent orchid-care specialist.');
assert.ok(proxy.includes('const expertModel = selectedModel'), 'Each Doctor specialist must make only one bounded provider request.');
assert.ok(!proxy.includes("const models = [...new Set([selectedModel, 'gemini-3.6-flash', 'gemini-3.5-flash-lite'])]"), 'Doctor specialists must not fan out across multiple fallback models.');
assert.ok(proxy.includes('mode=multi-agent-consultation') && proxy.includes('specialist_roles'), 'AI Doctor must report its multi-agent consultation mode and participating roles.');
assert.ok(proxy.includes("requestedModel === 'gemini-3.8-flash'"), 'Cached clients using the unstable 3.8 model must be routed to the stable default.');
assert.ok(proxy.includes("finishReason === 'MAX_TOKENS'"), 'Streaming chat must detect incomplete or truncated Gemini responses.');
assert.ok(proxy.includes('orchilifeReplaceText'), 'Proxy must replace a partial stream with the recovered complete response.');
assert.ok(client.includes('orchilifeReplaceText'), 'Client must accept a recovered full response without duplicating partial text.');

const knowledge = fs.readFileSync('src/services/orchidKnowledgeService.ts', 'utf8');
assert.ok(knowledge.includes('Promise.all(['), 'Independent exact knowledge lookups must run concurrently.');
assert.ok(knowledge.includes('extractNameCandidates(q)'), 'Natural-language questions must extract likely orchid-name tokens.');
assert.ok(knowledge.includes('KNOWLEDGE_QUERY_STOP_WORDS'), 'Care/question words must be excluded from name candidates.');
assert.ok(knowledge.includes('meaningfulTokens.map(async'), 'Independent problem-token lookups must run concurrently.');
assert.ok(knowledge.includes("/^[A-Z][a-z]+$/.test(q)"), 'Fuzzy description fallback must be limited to a single capitalized Latin genus.');

const app = fs.readFileSync('src/pages/Index.tsx', 'utf8');
assert.ok(app.includes('[ORCHILIFE AI] knowledge retrieval ms='), 'Client must log safe knowledge-retrieval timing.'); 
assert.ok(app.includes('siteStatsService.getPublicStats()'), 'Authenticated app must load public site statistics.');
assert.ok(app.includes('siteStats.onlineUsers'), 'Authenticated app must render the online count.');
assert.ok(app.includes('needsOrchidKnowledge'), 'Knowledge retrieval must be skipped for unrelated/general chat messages.');
assert.ok(proxy.includes("action === 'identify'"), 'Botanical source cross-checks must run only for the AI Scanner identify action.');
assert.ok(proxy.includes('https://api.gbif.org/v1/species/match'), 'AI Scanner must cross-check scientific names with GBIF.');
assert.ok(proxy.includes('https://powo.science.kew.org/api/2/search'), 'AI Scanner must query Kew Plants of the World Online.');
assert.ok(proxy.includes('identification.reference_sources = references.slice(0, 3)'), 'AI Scanner source matches must be returned with the identification.');
assert.ok(proxy.includes('verification_status: \'search_link_only\''), 'RHS Grex links must not be presented as verified matches.');
assert.ok(aiTypes.includes('reference_sources?: OrchidTaxonomyReference[]'), 'AI Scanner type must preserve source references.');
assert.ok(app.includes('scannerResult.reference_sources') && app.includes("activeTab === 'identify'"), 'AI Scanner screen must render its source references separately from AI Doctor.');
assert.ok(app.includes('handleAddScannerResultToCollection'), 'Scanner result must be reusable in the Add to Collection flow.');
assert.ok(client.includes('AI Doctor must NOT identify genus, species, hybrid, Grex, cultivar'), 'AI Doctor prompt must explicitly exclude botanical identification.');

console.log('AI proxy contract: PASS');
console.log('Validated ' + new Set(clientCalls).size + ' client actions: ' + [...new Set(clientCalls)].join(', '));
console.log('Validated Gemini model: ' + clientModel);
