import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_BACKOFF_MS = 60_000;
const MAX_TIMER_MS = 2 ** 31 - 1;

const WebhookResponse = z.object({
  ok: z.boolean(),
  result: z.boolean().optional(),
  parameters: z.object({ retry_after: z.number().int().positive().optional() }).optional(),
});

export async function registerTelegramWebhook({
  token,
  url,
  secret,
  signal,
}: {
  token: string;
  url: string;
  secret: string;
  signal: AbortSignal;
}): Promise<void> {
  let backoffMs = 1000;

  while (!signal.aborted) {
    let retryInMs = backoffMs;
    let failure = "network error";
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    try {
      // The SDK can't cancel an individual setWebHook request during shutdown.
      const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
        method: "POST",
        redirect: "error",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, secret_token: secret }),
        signal: AbortSignal.any([signal, timeout]),
      });
      failure = `HTTP ${response.status}`;
      const body = WebhookResponse.parse(await response.json());
      if (response.ok && body.ok && body.result === true) {
        console.log("🤖 Telegram webhook registered");
        return;
      }
      if (body.parameters?.retry_after) {
        retryInMs = Math.min(MAX_TIMER_MS, Math.max(retryInMs, body.parameters.retry_after * 1000));
      }
    } catch {
      // Transport errors may contain the bot token in the request URL.
      if (timeout.aborted) failure = "request timed out";
    }

    if (signal.aborted) return;
    console.warn(`Telegram webhook registration failed (${failure}). Retrying in ${retryInMs / 1000}s.`);
    try {
      await delay(retryInMs, undefined, { signal });
    } catch {
      return;
    }
    backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
  }
}
