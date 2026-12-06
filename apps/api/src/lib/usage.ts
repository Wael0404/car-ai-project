import { AsyncLocalStorage } from "node:async_hooks";
import type Anthropic from "@anthropic-ai/sdk";
import pino from "pino";
import { prisma } from "./db.js";

/**
 * Logs and stores what each Claude call really cost, so spending stays
 * visible (the admin's "rentabilité" page reads AiUsage).
 * Prices in USD per million tokens (Claude API list prices, Nov 2026).
 */
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
};
const WEB_SEARCH_PER_REQUEST = 10 / 1000; // $10 per 1,000 searches

const log = pino({ name: "claude-cost" });

/**
 * Whose action the current work is for, so each Claude call is put on that
 * owner's account (the admin website shows what every owner costs). Set for
 * each API request (the owner of the session, see app.ts) and for each job
 * (the owner who queued it, see queue.ts and worker.ts): every async step
 * started from there sees it, agents included, without passing it along.
 */
export const usageOwner = new AsyncLocalStorage<{ userId: string | null }>();

/** The owner the current work is for, if known. */
export const currentOwner = (): string | null => usageOwner.getStore()?.userId ?? null;

/** Runs a job's work on behalf of the owner who queued it. */
export const asOwner = <T>(userId: string | null | undefined, fn: () => Promise<T>): Promise<T> => usageOwner.run({ userId: userId ?? null }, fn);

type Usage = Anthropic.Beta.BetaUsage;

export function costOf(model: string, usage: Usage): number {
  const p = PRICES[model] ?? PRICES["claude-opus-5-5"]!; // unknown model: assume the dearest
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  return (
    ((usage.input_tokens + cacheWrite * 1.25) * p.input + usage.output_tokens * p.output + cacheRead * p.cacheRead) /
      1_000_000 +
    searches * WEB_SEARCH_PER_REQUEST
  );
}

/** Records one call (or the sum of an agent's calls) and returns its cost in USD. */
export function recordUsage(task: string, model: string, usages: Usage[]): number {
  const cost = usages.reduce((sum, u) => sum + costOf(model, u), 0);
  const tokens = usages.reduce(
    (t, u) => ({ input: t.input + u.input_tokens, output: t.output + u.output_tokens }),
    { input: 0, output: 0 },
  );
  const searches = usages.reduce((n, u) => n + (u.server_tool_use?.web_search_requests ?? 0), 0);
  log.info({ task, model, calls: usages.length, ...tokens, searches, costUsd: Number(cost.toFixed(4)) }, "Claude usage");
  // Never slows down nor breaks the agent: a lost row only makes the page a little off.
  void prisma.aiUsage
    .create({ data: { task, model, calls: usages.length, inputTokens: tokens.input, outputTokens: tokens.output, searches, costUsd: cost, userId: currentOwner() } })
    .catch((err: Error) => log.warn({ err: err.message, task }, "Claude usage not stored"));
  return cost;
}
