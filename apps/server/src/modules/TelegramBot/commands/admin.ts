import { readFile } from "node:fs/promises";
import { count, sql } from "drizzle-orm";
import { union } from "drizzle-orm/sqlite-core";
import { messages } from "../../../common/i18n/messages";
import { isAdminLogin } from "../../../common/telegram/isAdminLogin";
import { db } from "../../../db/client";
import { MoodTable } from "../../Mood/model";
import type { TTelegramCommandMethods } from "../definitions";
import { TelegramChatMessageTable } from "../model";

async function getAdminStats() {
  const users = union(
    db.select({ userId: MoodTable.telegramUserIdHash }).from(MoodTable),
    db.select({ userId: TelegramChatMessageTable.telegramUserIdHash }).from(TelegramChatMessageTable),
  ).as("users");
  const messages = db.select({ count: count() }).from(TelegramChatMessageTable);
  const moods = db.select({ count: count() }).from(MoodTable);

  const [stats] = await db
    .select({
      users: count(),
      messages: sql<number>`(${messages})`.mapWith(Number),
      moods: sql<number>`(${moods})`.mapWith(Number),
    })
    .from(users);

  return stats;
}

async function getLastDeployTimestamp() {
  try {
    const info = await readFile("../../.deploy.info", "utf8");
    return /^Deployed at (\d{4}\.\d{2}\.\d{2}-\d{2}:\d{2}:\d{2})$/.exec(info.trim())?.[1];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

export const telegramAdminCommand = {
  test: ({ messageParsed }) => messageParsed === "/admin-stats" || messageParsed === "/admin-deploy-info",

  getReply: async ({ locale, message, messageParsed }) => {
    const strings = messages(locale);

    if (!isAdminLogin(message.from?.username)) {
      return { text: strings.admin.adminOnly };
    }

    if (message.chat.type !== "private") {
      return { text: strings.admin.privateChatOnly };
    }

    if (messageParsed === "/admin-stats") {
      return { text: strings.admin.stats(await getAdminStats()) };
    }

    const timestamp = await getLastDeployTimestamp();
    return { text: timestamp ? strings.admin.lastDeploy(timestamp) : strings.admin.noDeployInfo };
  },
} satisfies TTelegramCommandMethods;
