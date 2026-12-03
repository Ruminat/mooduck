import { once } from "node:events";
import { type AddressInfo } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { telegramOnMessage } from "../handlers/onMessage";
import { setupMooDuckTelegramBot } from "../index";
import { registerTelegramWebhook } from "../registerTelegramWebhook";

vi.mock("../../../common/config/environment", () => ({
  getEnvironmentVariables: () => ({
    telegramBot: {
      token: "test-token",
      webhookDomain: "https://example.test",
      webhookPath: "/telegram",
      webhookSecret: "test-secret",
    },
  }),
}));
vi.mock("../handlers/onMessage", () => ({ telegramOnMessage: vi.fn() }));
vi.mock("node-telegram-bot-api", () => ({
  default: class {
    processUpdate = vi.fn();
    deleteWebHook = vi.fn();
  },
}));
vi.mock("node:timers/promises", { spy: true });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("dispatches authenticated updates before registration and leaves the webhook installed on shutdown", async () => {
  const localFetch = fetch;
  const telegramApi = vi.fn().mockResolvedValue(Response.json({ ok: true, result: true }));
  vi.stubGlobal("fetch", telegramApi);
  const app = express();
  app.use(express.json());
  const lifecycle = setupMooDuckTelegramBot(app)!;
  const [[bot]] = vi.mocked(telegramOnMessage).mock.calls;
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/telegram`;
    const update = { update_id: 123 };
    for (const [secret, status] of [
      ["invalid", 401],
      ["test-secret", 200],
    ] as const) {
      const response = await localFetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
        body: JSON.stringify(update),
      });
      expect(response.status).toBe(status);
    }
    expect(bot.processUpdate).toHaveBeenCalledExactlyOnceWith(update);
    expect(telegramApi).not.toHaveBeenCalled();
    lifecycle.startWebhookRegistration!();
    lifecycle.startWebhookRegistration!();
  } finally {
    await lifecycle.shutdownTelegram();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  expect(telegramApi).toHaveBeenCalledExactlyOnceWith(
    "https://api.telegram.org/bottest-token/setWebhook",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ url: "https://example.test/telegram", secret_token: "test-secret" }),
    }),
  );
  expect(bot.deleteWebHook).not.toHaveBeenCalled();
});

it("recovers from a transport failure and a Telegram rate limit without logging request secrets", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const telegramApi = vi
    .fn()
    .mockRejectedValueOnce(
      new Error("https://api.telegram.org/bottest-token/setWebhook?secret_token=test-secret"),
    )
    .mockResolvedValueOnce(Response.json({ ok: false, parameters: { retry_after: 12 } }, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ ok: true, result: true }));
  vi.stubGlobal("fetch", telegramApi);
  vi.mocked(delay).mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined);

  await registerTelegramWebhook({
    token: "test-token",
    url: "https://example.test/telegram",
    secret: "test-secret",
    signal: new AbortController().signal,
  });

  expect(telegramApi).toHaveBeenCalledTimes(3);
  expect(vi.mocked(delay).mock.calls.map(([ms]) => ms)).toEqual([1000, 12000]);
  expect(warn.mock.calls.flat().join(" ")).not.toMatch(/test-token|test-secret/);
});

it("cancels the pending retry on shutdown", async () => {
  const telegramApi = vi.fn().mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", telegramApi);
  const lifecycle = setupMooDuckTelegramBot(express())!;
  lifecycle.startWebhookRegistration!();
  await vi.waitFor(() => expect(delay).toHaveBeenCalledOnce());
  await lifecycle.shutdownTelegram();
  expect(vi.mocked(delay).mock.calls[0][2]?.signal?.aborted).toBe(true);
  expect(telegramApi).toHaveBeenCalledTimes(1);
});

it("aborts an in-flight registration and schedules no further attempts", async () => {
  const telegramApi = vi.fn<typeof fetch>().mockImplementation((_url, options) => {
    const signal = options!.signal!;
    return new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  });
  vi.stubGlobal("fetch", telegramApi);
  const lifecycle = setupMooDuckTelegramBot(express())!;
  lifecycle.startWebhookRegistration!();
  await lifecycle.shutdownTelegram();
  expect(telegramApi.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(delay).not.toHaveBeenCalled();
});
