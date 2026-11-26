import { RU_PLURALS, countRu } from "@mooduck/core";
import type { TMessages } from "./en";

/**
 * Russian UI catalog — secondary locale. Must match the shape of `en`.
 *
 * Counts go through `countRu` so the noun agrees with the number ("1 день",
 * "3 дня", "11 дней"); the web catalog says the same words the same way.
 */
export const ru: TMessages = {
  common: {
    truncatedSuffix: "\n\n… (обрезано)",
  },

  time: {
    daysAgo: (n: number) => `${countRu(n, RU_PLURALS.day)} назад`,
    hoursAgo: (n: number) => `${countRu(n, RU_PLURALS.hour)} назад`,
    minutesAgo: (n: number) => `${countRu(n, RU_PLURALS.minute)} назад`,
    justNow: "только что",
  },

  bot: {
    rateLimited: "Слишком много сообщений подряд. Подожди немного и напиши снова.",
    helpHint: "Напиши /help, чтобы почитать, как мной пользоваться",
    unknownMessage: "Не знаю, что делать с таким сообщением...",
    tooLong: (maxChars: number) => `Не могу обрабатывать больше, чем ${maxChars} символа`,
    genericError: "Какая-то ошибка! Попробуй написать попозже...",
    moodOutOfRange: "Нужно число от 1 до 10",
    moodAckShort: (boring: string) => boring,
    moodAckLong: (boring: string) => `Понял, принял, обработал ${boring}`,
    help: `Просто пиши мне настроение в формате:
<code>1-10 комментарий</code>
и я запомню его. Например:
<code>4 болит живот</code>
или:
<code>8 навернул пельменей</code>
либо же можно просто без комментария:
<code>7</code>

Доступные команды:
- /start — начать работу со мной,
- /last — посмотреть последние 10 записей,
- /stat — получить статистику по своим записям,
- /forgetMe — удалить всё, что я о тебе знаю,
- /help — получить это сообщение`,
  },

  forgetMe: {
    confirm: (phrase) => `Это удалит всё, что я о тебе знаю: все записи настроения, всю нашу переписку и твой аккаунт. Отменить будет нельзя, копий не останется.

Напиши <code>${phrase}</code>, чтобы подтвердить — любое другое сообщение отменит удаление.`,
    nothingToConfirm: (command) =>
      `Подтверждать нечего. Сначала напиши ${command}, если хочешь, чтобы я удалил всё, что о тебе знаю.`,
    done: ({ moodEntries, chatMessages }) =>
      `Готово — тебя больше нет. Удалил записей настроения: ${moodEntries}, сообщений: ${chatMessages}. Напиши настроение, когда захочешь начать заново.`,
  },

  last: {
    empty: "Пока нет записей. Напиши настроение вроде «7 отличный день» или открой /help.",
  },

  stat: {
    empty:
      "Пока нет никаких записей... Не могу выдать никакой статистики без них. Напиши /help для того, чтобы посмотреть, как мной пользоваться",
    title: "Вот твоя статистика",
    scores: "Оценки",
    topComments: "Топ интересных комментариев",
    avgMood: "Среднее настроение",
    avgDeviation: "Среднее отклонение",
    chart: {
      title: "История настроения",
      caption: (count: number) => `Записей: ${count}`,
    },
  },

  debug: {
    on: "Debug: включён",
    off: "Debug: выключен",
  },

  admin: {
    adminOnly: "Эта команда только для администраторов.",
    privateChatOnly: "Отправь эту команду в личном чате с ботом.",
    stats: ({ users, messages, moods }) =>
      `<b>Статистика бота</b>\nПользователей: ${users}\nСохранённых сообщений: ${messages}\nЗаписей настроения: ${moods}`,
    lastDeploy: (timestamp) => `Последний деплой (время сервера): ${timestamp}`,
    noDeployInfo: "Данные о деплое недоступны.",
  },
};
