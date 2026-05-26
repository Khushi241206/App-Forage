/**
 * Groq API Client (FREE tier)
 * Uses smaller/faster models to stay within free TPM limits
 * Get your free key at: https://console.groq.com
 */

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// llama-3.1-8b is faster + uses far fewer tokens — fits free tier easily
const MODEL = 'llama-3.1-8b-instant';

let totalTokensIn = 0;
let totalTokensOut = 0;

export async function callClaude({ system, user, temperature = 0.1, maxTokens = 1200 }) {
  const body = {
    model: MODEL,
    max_tokens: maxTokens,      // capped lower to avoid TPM spikes
    temperature,
    messages: [
      { role: 'system', content: system },
      { role: 'user',   content: user   },
    ],
  };

  let lastError;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        },
        body: JSON.stringify(body),
      });

      // 429 = rate limit → wait and retry
      if (response.status === 429) {
        const retryAfter = parseInt(response.headers.get('retry-after') || '25', 10);
        console.log(`  ⏳ Rate limited. Waiting ${retryAfter}s before retry ${attempt}/4...`);
        await new Promise(r => setTimeout(r, (retryAfter + 2) * 1000));
        continue;
      }

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Groq API ${response.status}: ${err}`);
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || '';

      if (data.usage) {
        totalTokensIn  += data.usage.prompt_tokens     || 0;
        totalTokensOut += data.usage.completion_tokens || 0;
      }

      return text;
    } catch (e) {
      lastError = e;
      if (attempt < 4) await new Promise(r => setTimeout(r, 2000 * attempt));
    }
  }
  throw lastError;
}

export function getUsageStats() {
  return { totalTokensIn, totalTokensOut, estimatedCostUSD: 0 };
}

export function resetUsageStats() {
  totalTokensIn = 0;
  totalTokensOut = 0;
}
