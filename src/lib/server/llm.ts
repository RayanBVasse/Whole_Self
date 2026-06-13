/**
 * Server-side Anthropic client for Selene.
 *
 * Model is PINNED per the Selene spec §12 ("strong model — Claude Sonnet, not
 * a mini model"; constraint-adherence is the product) and the Track B handoff.
 * Treat a model bump as a change requiring re-review + re-running the
 * 30-profile edge-case battery. API key is server-side only (Vercel env
 * ANTHROPIC_API_KEY) — never exposed to the browser.
 */
import Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import type { LlmClient } from '../sti/selene';

export const SELENE_MODEL = 'claude-sonnet-4-6';

export function promptHash(system: string): string {
  return createHash('sha256').update(system).digest('hex').slice(0, 16);
}

export function createAnthropicLlm(): LlmClient | null {
  const apiKey = process.env.ANTHROPIC_API_KEY ?? import.meta.env?.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  const client = new Anthropic({ apiKey });
  return {
    async complete({ system, user, maxTokens }) {
      const res = await client.messages.create({
        model: SELENE_MODEL,
        max_tokens: maxTokens,
        // Stable Selene prompt first → prompt-cache friendly.
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: user }],
      });
      return res.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('');
    },
  };
}
