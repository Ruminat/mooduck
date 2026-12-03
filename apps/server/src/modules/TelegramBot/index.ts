import { timingSafeEqual } from "crypto";
import { Express } from "express";
import TelegramBot from "node-telegram-bot-api";
import { getEnvironmentVariables } from "../../common/config/environment";
import { telegramOnMessage } from "./handlers/onMessage";
import { registerTelegramWebhook } from "./registerTelegramWebhook";

/**
 * Constant-time comparison of the secret Telegram echoes back in the
 * `X-Telegram-Bot-Api-Secret-Token` header. Rejects mismatched lengths first
 * (timingSafeEqual throws otherwise) and avoids leaking the secret via timing.
 */
function isValidWebhookSecret(provided: string | undefined, expected: string): boolean {
  if (!provided) {
    return false;
  }

  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export type TMooDuckTelegramLifecycle = {
  startWebhookRegistration?: () => void;
  shutdownTelegram: () => Promise<void>;
};

export function setupMooDuckTelegramBot(app: Express): TMooDuckTelegramLifecycle | undefined {
  const {
    telegramBot: { token, webhookDomain, webhookPath, webhookSecret },
  } = getEnvironmentVariables();

  if (!token) {
    console.log("⚠️ Telegram bot token is not set");

    return undefined;
  }

  if (webhookDomain && webhookPath) {
    if (!webhookSecret) {
      throw new Error("TELEGRAM_BOT_WEBHOOK_SECRET is required when running the bot in webhook mode");
    }

    const bot = new TelegramBot(token);
    telegramOnMessage(bot);

    app.post(webhookPath, (req, res) => {
      // Only Telegram knows the secret; anyone else POSTing to this path is rejected
      // before we touch the body, the DB, or the (paid) AI.
      if (!isValidWebhookSecret(req.header("x-telegram-bot-api-secret-token"), webhookSecret)) {
        res.sendStatus(401);
        return;
      }

      bot.processUpdate(req.body);
      res.sendStatus(200);
    });

    const controller = new AbortController();
    let registration: Promise<void> | undefined;
    return {
      startWebhookRegistration: () => {
        registration ??= registerTelegramWebhook({
          token,
          url: `${webhookDomain}${webhookPath}`,
          secret: webhookSecret,
          signal: controller.signal,
        });
      },
      shutdownTelegram: async () => {
        controller.abort();
        await registration;
      },
    };
  }

  const pollingBot = new TelegramBot(token, { polling: true });

  telegramOnMessage(pollingBot);

  console.log(`🤖 Running telegram bot in polling mode`);

  return {
    shutdownTelegram: async () => {
      if (pollingBot.isPolling()) {
        await pollingBot.stopPolling({ cancel: true });
      }
    },
  };
}
