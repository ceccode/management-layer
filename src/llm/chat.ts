import type { LLMConfig } from '../config/schema.js';
import { log } from '../utils/logging.js';

const DEFAULT_API_URL = 'https://api.openai.com/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 120_000;
/** The pauses before the second and the third attempt. */
const RETRY_DELAYS_MS = [2_000, 10_000];

interface ChatCompletion {
  choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
}

export interface ChatRequest {
  system: string;
  user: string;
  maxTokens: number;
}

/** Rate limits and server errors pass; a request the API rejects would be rejected again. */
function isTransient(status: number): boolean {
  return status === 429 || status >= 500;
}

/**
 * Sends the request again when it does not get through or the API is busy:
 * a failed call leaves the week's edition without its analysis for good.
 */
async function withRetries(send: () => Promise<Response>): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const outcome = await send().catch((error: Error) => error);

    if (outcome instanceof Response && outcome.ok) {
      return outcome;
    }

    const failure = outcome instanceof Response
      ? new Error(`LLM API error: ${outcome.status} ${await outcome.text()}`)
      : outcome;
    const transient = !(outcome instanceof Response) || isTransient(outcome.status);
    const delay = RETRY_DELAYS_MS[attempt];

    if (!transient || delay === undefined) {
      throw failure;
    }

    log('warn', `LLM request failed, trying again in ${delay / 1000}s:`, failure.message);
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}

/** Sends one question to the configured chat model and returns its answer. */
export async function completeChat(request: ChatRequest, config: LLMConfig): Promise<string> {
  const apiKey = process.env.LLM_API_KEY;
  const apiUrl = process.env.LLM_API_URL || DEFAULT_API_URL;

  if (!apiKey) {
    throw new Error('LLM_API_KEY not found');
  }

  const response = await withRetries(() =>
    fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        max_completion_tokens: request.maxTokens,
        ...(config.temperature === undefined ? {} : { temperature: config.temperature }),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  );

  const completion = await response.json() as ChatCompletion;
  const choice = completion.choices?.[0];
  const content = choice?.message?.content;

  if (!content) {
    throw new Error('LLM API returned no content');
  }

  if (choice?.finish_reason === 'length') {
    log('warn', `LLM answer was cut off at ${request.maxTokens} tokens and may be incomplete.`);
  }

  return content;
}
