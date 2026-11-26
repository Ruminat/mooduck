import { readFile } from "node:fs/promises";
import { migrate } from "drizzle-orm/libsql/migrator";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "../../../db/client";
import { MoodTable } from "../../Mood/model";
import { telegramAdminCommand } from "../commands/admin";
import type { TTelegramCommandProps } from "../definitions";
import { TelegramChatMessageTable } from "../model";

vi.mock("../../../common/config/environment", () => ({
  getEnvironmentVariables: () => ({ telegramBot: { adminTelegramLogins: ["admin"] } }),
}));

vi.mock("../../../db/client", async () => {
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  return { db: drizzle(createClient({ url: ":memory:" })) };
});

vi.mock("node:fs/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs/promises")>()),
  readFile: vi.fn(),
}));

function props(command: string, username = "Admin", chatType = "private"): TTelegramCommandProps {
  return {
    locale: "en",
    messageParsed: command,
    message: { from: { username }, chat: { type: chatType } },
  } as TTelegramCommandProps;
}

describe("Telegram admin commands", () => {
  beforeAll(async () => {
    await migrate(db, { migrationsFolder: "migrations" });
  });

  it.each(["/admin-stats", "/admin-deploy-info"])(
    "restricts %s to admins in private chats",
    async (command) => {
      expect(telegramAdminCommand.test(props(command))).toBe(true);
      expect(await telegramAdminCommand.getReply(props(command, "visitor"))).toEqual({
        text: "This command is for admins only.",
      });
      expect(await telegramAdminCommand.getReply(props(command, "Admin", "supergroup"))).toEqual({
        text: "Send this command in a private chat with the bot.",
      });
    },
  );

  it("counts both sides of saved conversations and deduplicates users across tables", async () => {
    const request = props("/admin-stats");
    await expect(telegramAdminCommand.getReply(request)).resolves.toEqual({
      text: "<b>Bot statistics</b>\nUsers: 0\nStored chat messages: 0\nMood entries: 0",
    });
    await db.insert(MoodTable).values([
      { telegramUserIdHash: "both", value: 7 },
      { telegramUserIdHash: "moods-only", value: 8 },
    ]);
    await db.insert(TelegramChatMessageTable).values([
      { telegramUserIdHash: "both", role: "user", text: "hello" },
      { telegramUserIdHash: "both", role: "assistant", text: "hi" },
      { telegramUserIdHash: "chat-only", role: "user", text: "hello" },
    ]);
    await expect(telegramAdminCommand.getReply(request)).resolves.toEqual({
      text: "<b>Bot statistics</b>\nUsers: 3\nStored chat messages: 3\nMood entries: 2",
    });
  });

  it("reports the latest deployment timestamp and handles a missing file", async () => {
    vi.mocked(readFile)
      .mockResolvedValueOnce("Deployed at 2026.11.26-19:48:00\n")
      .mockRejectedValueOnce(Object.assign(new Error(), { code: "ENOENT" }));

    const request = props("/admin-deploy-info");
    await expect(telegramAdminCommand.getReply(request)).resolves.toEqual({
      text: "Last deployment (server time): 2026.11.26-19:48:00",
    });
    await expect(telegramAdminCommand.getReply(request)).resolves.toEqual({
      text: "Deployment information is unavailable.",
    });
  });
});
