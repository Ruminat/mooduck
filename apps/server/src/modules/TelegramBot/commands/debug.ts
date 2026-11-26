import { messages } from "../../../common/i18n/messages";
import { isAdminLogin } from "../../../common/telegram/isAdminLogin";
import { TTelegramCommandMethods } from "../definitions";
import { toggleTelegramBotDebug } from "../telegramBotDebugState";

export const telegramDebugCommand = {
  test: ({ messageParsed }) => {
    return messageParsed === "/debug";
  },

  getReply: (props) => {
    const strings = messages(props.locale);

    if (!isAdminLogin(props.message.from?.username)) {
      return { text: strings.admin.adminOnly };
    }

    const enabled = toggleTelegramBotDebug();
    return { text: enabled ? strings.debug.on : strings.debug.off };
  },
} satisfies TTelegramCommandMethods;
