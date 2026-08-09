// ============================================================================
// OpenRouter LLM Client Service — Layer 4 Narrative Intelligence
// Model: nvidia/nemotron-3-super-120b-a12b:free
// OpenAI SDK Compatible REST Endpoint with sliding window rate limiting
// ============================================================================

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const DEFAULT_NEMOTRON_MODEL = 'nvidia/nemotron-3-super-120b-a12b:free';

// Sliding window rate limiter (Free Tier: 20 req/min, 50 req/day)
const requestTimestamps: number[] = [];
const MAX_REQ_PER_MINUTE = 20;

export interface OpenRouterResponse {
  id?: string;
  choices?: Array<{
    message?: {
      role?: string;
      content?: string;
    };
    finish_reason?: string;
  }>;
  error?: {
    message: string;
    code: number | string;
  };
}

/**
 * Check and enforce OpenRouter rate limit (20 req/min)
 */
function enforceRateLimit(): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - 60000; // 60 seconds ago

  // Remove timestamps older than 60 seconds
  while (requestTimestamps.length > 0 && requestTimestamps[0] < windowStart) {
    requestTimestamps.shift();
  }

  if (requestTimestamps.length >= MAX_REQ_PER_MINUTE) {
    const oldestInWindow = requestTimestamps[0];
    const retryAfterSec = Math.ceil((oldestInWindow + 60000 - now) / 1000);
    return { allowed: false, retryAfterSec };
  }

  requestTimestamps.push(now);
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Call OpenRouter API with explicit model and prompt
 */
export async function callOpenRouter(
  prompt: string,
  model: string = DEFAULT_NEMOTRON_MODEL
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(
      '[OpenRouter] OPENROUTER_API_KEY tidak ditemukan di .env.local. ' +
      'Tambahkan OPENROUTER_API_KEY untuk mengaktifkan analisis narasi Nemotron.'
    );
  }

  // Enforce sliding window rate limit
  const rateLimitCheck = enforceRateLimit();
  if (!rateLimitCheck.allowed) {
    throw new Error(
      `[OpenRouter RateLimit] Batas kuota gratis (20 permintaan/menit) tercapai. ` +
      `Silakan tunggu ${rateLimitCheck.retryAfterSec} detik sebelum mencoba lagi.`
    );
  }

  const response = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'ISSI Asymmetric Bet Analyzer',
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: 'Kamu adalah analis pasar modal profesional Indonesia yang menganalisis narasi saham secara objektif dan sistematis.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.2,
      max_tokens: 2048,
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    if (response.status === 429) {
      throw new Error(`[OpenRouter 429] Kuota harian/menit tercapai (Too Many Requests): ${errBody}`);
    }
    throw new Error(`[OpenRouter HTTP ${response.status}] ${errBody}`);
  }

  const data = (await response.json()) as OpenRouterResponse;

  if (data.error) {
    throw new Error(`[OpenRouter API Error] ${data.error.message}`);
  }

  const text = data.choices?.[0]?.message?.content;
  if (!text || text.trim() === '') {
    throw new Error('[OpenRouter] Respons kosong dari model Nemotron.');
  }

  return text.trim();
}
