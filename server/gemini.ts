import { GoogleGenAI } from '@google/genai';

let cachedAi: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiApiError(
      'API_KEY_MISSING',
      'GEMINI_API_KEY is not configured in the server environment. Add your key in Settings > Secrets.',
      400
    );
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = apiKey;
  }
  return cachedAi;
}

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export class GeminiApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function formatGeminiError(err: unknown): { code: string; message: string; status: number } {
  if (err instanceof GeminiApiError) {
    return { code: err.code, message: err.message, status: err.status };
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('400')) {
    return {
      code: 'API_KEY_INVALID',
      message: 'The configured GEMINI_API_KEY appears invalid. Please verify it in Settings > Secrets.',
      status: 400,
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403')) {
    return {
      code: 'PERMISSION_DENIED',
      message: 'Gemini API access denied (403). Check your API key permissions in Settings > Secrets.',
      status: 403,
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      code: 'RESOURCE_EXHAUSTED',
      message:
        'Free-tier API quota or rate limit reached (429 RESOURCE_EXHAUSTED). Wait briefly or upgrade your billing-enabled key in Settings > Secrets.',
      status: 429,
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      code: 'MODEL_NOT_FOUND',
      message: `Requested Gemini model is unavailable or unsupported: ${rawMsg}`,
      status: 404,
    };
  }

  return {
    code: 'GEMINI_ERROR',
    message: rawMsg || 'Unexpected error communicating with Gemini AI.',
    status: 500,
  };
}
