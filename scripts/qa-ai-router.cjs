const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function load(relative, imports) {
  const source = fs.readFileSync(path.join(root, relative), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', outputText)((id) => {
    assert.ok(id in imports, `Unexpected import: ${id}`);
    return imports[id];
  }, module, module.exports);
  return module.exports;
}

const errors = load('src/services/ai/errors.ts', {});
let failure;
let mockCalls = 0;
class GeminiProvider {
  async chat() { if (failure) throw failure; return { data: 'real response', provider: 'gemini' }; }
}
class MockProvider {
  async chat() { mockCalls++; return { data: 'test response', provider: 'mock' }; }
}
const { AIRouter } = load('src/services/ai/aiRouter.ts', {
  './errors': errors, './geminiProvider': { GeminiProvider }, './mockProvider': { MockProvider },
});

(async () => {
  const router = new AIRouter();
  assert.equal((await router.chat([])).provider, 'gemini');
  for (const mode of ['auto', 'gemini']) {
    router.setPreference(mode);
    failure = new errors.AIException({ provider: 'gemini', code: 'LIMIT_REACHED', status: 429, message: 'Quota reached', retryable: false });
    await assert.rejects(router.chat([]), (error) => error.structuredError.code === 'LIMIT_REACHED' && error.structuredError.status === 429);
    failure = new TypeError('Failed to fetch');
    await assert.rejects(router.chat([]), (error) => error.structuredError.retryable === true);
  }
  assert.equal(mockCalls, 0, 'Failures must not produce mock diagnoses');
  for (const value of [null, undefined, 42, { message: 12 }, { code: 429 }, 'network timeout']) {
    assert.equal(typeof errors.parseAIError(value).message, 'string');
  }
  router.setPreference('mock');
  assert.equal((await router.chat([])).provider, 'mock');
  console.log('PASS: AI quota propagation, network failures, no automatic mock fallback, defensive error parsing, explicit test provider');
})().catch((error) => { console.error(error); process.exitCode = 1; });