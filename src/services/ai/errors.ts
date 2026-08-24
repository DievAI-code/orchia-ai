import { StructuredAIError } from './types';

export class AIException extends Error {
  public structuredError: StructuredAIError;

  constructor(error: StructuredAIError) {
    super(error.message);
    this.name = 'AIException';
    this.structuredError = error;
  }
}

export function parseAIError(error: any, provider: 'gemini' | 'ollama' | 'mock' | 'router' = 'router'): StructuredAIError {
  if (error instanceof AIException) {
    return error.structuredError;
  }

  const rawMessage = error?.message || (typeof error === 'string' ? error : 'Unknown AI Error');
  const status = error?.status || error?.statusCode || error?.response?.status || (error?.code ? String(error.code) : undefined);
  const code = error?.code || error?.error?.code || (status ? `HTTP_${status}` : 'UNKNOWN_ERROR');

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
  error?: any;
}) {
  const safeError = payload.error ? {
    status: payload.error.status || payload.error.structuredError?.status,
    code: payload.error.code || payload.error.structuredError?.code,
    message: payload.error.message || payload.error.structuredError?.message || String(payload.error),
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