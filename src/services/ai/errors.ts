import { StructuredAIError } from './types';

export class AIException extends Error {
  public structuredError: StructuredAIError;

  constructor(error: StructuredAIError) {
    super(error.message);
    this.name = 'AIException';
    this.structuredError = error;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function asStatus(value: unknown): string | number | undefined {
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}

export function parseAIError(error: unknown, provider: 'gemini' | 'mock' | 'router' = 'router'): StructuredAIError {
  if (error instanceof AIException) {
    return error.structuredError;
  }

  const record = asRecord(error);
  const nested = asRecord(record.error);
  const rawMessage = typeof record.message === 'string' ? record.message : (typeof error === 'string' ? error : 'Unknown AI Error');
  const status = asStatus(record.status) ?? asStatus(record.statusCode) ?? asStatus(asRecord(record.response).status) ?? asStatus(record.code);
  const rawCode = asStatus(record.code) ?? asStatus(nested.code);
  const code = rawCode !== undefined ? String(rawCode) : (status ? `HTTP_${status}` : 'UNKNOWN_ERROR');

  let isRetryable = false;
  if (status === 429 || status === '429' || status === 503 || status === '503' || status === 504 || status === '504' || status === 500 || status === '500') {
    isRetryable = true;
  }
  if (rawMessage.toLowerCase().includes('timeout') || rawMessage.toLowerCase().includes('network') || rawMessage.toLowerCase().includes('fetch')) {
    isRetryable = true;
  }

  let humanMessage = rawMessage;
  if (status === 401 || status === '401' || rawMessage.includes('UNAUTHENTICATED') || rawMessage.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED')) {
    humanMessage = `Gemini Developer API authentication error (${code}): ${rawMessage}`;
    isRetryable = false;
  } else if (status === 403 || status === '403' || rawMessage.includes('PERMISSION_DENIED')) {
    humanMessage = `Gemini Developer API Permission Denied (${code}): ${rawMessage}`;
    isRetryable = false;
  } else if (status === 429 || status === '429' || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    humanMessage = `Gemini rate limit exceeded (${code}): ${rawMessage}`;
    isRetryable = true;
  }

  return {
    provider,
    status,
    code,
    message: humanMessage,
    retryable: isRetryable,
    originalError: error
  };
}

export function logAISecure(payload: {
  provider: string;
  operation: string;
  model?: string;
  latency_ms?: number;
  success: boolean;
  error?: unknown;
}) {
  const parsed = payload.error ? parseAIError(payload.error) : undefined;
  const safeError = parsed ? {
    status: parsed.status,
    code: parsed.code,
    message: parsed.message,
  } : undefined;

  console.log(`[ORCHIA AI]`, {
    provider: payload.provider,
    operation: payload.operation,
    model: payload.model || 'default',
    latency: payload.latency_ms ? `${payload.latency_ms}ms` : undefined,
    success: payload.success,
    error: safeError,
  });
}