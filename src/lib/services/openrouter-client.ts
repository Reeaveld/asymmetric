// ============================================================================
// OpenRouter LLM Client Service — Layer 4 Narrative Intelligence
// Model: nvidia/nemotron-3-super-120b-a12b:free
// OpenAI SDK Compatible REST Endpoint with sliding window rate limiting
// ============================================================================

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const DEFAULT_NEMOTRON_MODEL = process.env.OPENROUTER_MODEL || 'nvidia/nemotron-3-super-120b-a12b:free';
const OPENROUTER_TIMEOUT = parseInt(process.env.OPENROUTER_TIMEOUT || '120000', 10);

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

  // Enforce sliding window rate limit with polite auto-waiting
  let rateLimitCheck = enforceRateLimit();
  while (!rateLimitCheck.allowed) {
    console.warn(`[OpenRouter RateLimit] Concurrency rate limit reached. Waiting ${rateLimitCheck.retryAfterSec}s...`);
    await new Promise(resolve => setTimeout(resolve, rateLimitCheck.retryAfterSec * 1000));
    rateLimitCheck = enforceRateLimit();
  }

  const maxAttempts = 3;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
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
        signal: AbortSignal.timeout(OPENROUTER_TIMEOUT),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        
        // Handle server-side HTTP 429 Rate Limit
        if (response.status === 429) {
          if (errBody.includes('free-models-per-day') || errBody.includes('Rate limit exceeded')) {
            throw new Error('OpenRouter Daily Free Limit Exceeded: Batas kuota gratis harian OpenRouter (50 request) telah habis.');
          }
          
          if (attempt < maxAttempts - 1) {
            const backoffMs = 2000 * Math.pow(2, attempt);
            console.warn(`[OpenRouter 429] Too Many Requests. Retrying in ${backoffMs}ms... (attempt ${attempt + 1}/${maxAttempts})`);
            await new Promise(resolve => setTimeout(resolve, backoffMs));
            continue;
          }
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
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      // If abort signal occurred due to timeout, do not retry, just fail immediately
      if (lastError.message.includes('timeout') || lastError.message.includes('aborted')) {
        throw new Error(`[OpenRouter Timeout] Gagal menganalisis narasi karena batas waktu timeout (${OPENROUTER_TIMEOUT / 1000}s) terlampaui.`);
      }

      if (attempt < maxAttempts - 1) {
        const backoffMs = 1000 * Math.pow(2, attempt);
        console.warn(`[OpenRouter Error] Request failed: ${lastError.message}. Retrying in ${backoffMs}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffMs));
      }
    }
  }

  throw lastError || new Error('[OpenRouter] Gagal setelah beberapa kali percobaan.');
}
