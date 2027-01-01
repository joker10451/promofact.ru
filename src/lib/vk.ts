import "server-only";
import { siteLink } from "@/lib/site";

const VK_API_VERSION = "5.199";

export interface VkMessageResult {
  ok: boolean;
  messageId?: number;
  error?: string;
}

/**
 * Отправка сообщения пользователю в диалоге группы VK с интерактивными кнопками
 */
export async function sendVkBotMessage(
  userId: number,
  text: string,
  keyboard?: Record<string, unknown>
): Promise<VkMessageResult> {
  const token = process.env.VK_ACCESS_TOKEN;

  if (!token) {
    return { ok: false, error: "VK_ACCESS_TOKEN не настроен" };
  }

  try {
    const randomId = Math.floor(Math.random() * 1000000000);
    const params: Record<string, string> = {
      v: VK_API_VERSION,
      access_token: token,
      user_id: String(userId),
      random_id: String(randomId),
      message: text,
    };

    if (keyboard) {
      params.keyboard = JSON.stringify(keyboard);
    }

    const res = await fetch(`https://api.vk.com/method/messages.send`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params).toString(),
    });

    const data = await res.json();

    if (data.error) {
      console.error("[vk bot] Ошибка messages.send:", data.error);
      return { ok: false, error: data.error.error_msg };
    }

    return { ok: true, messageId: data.response };
  } catch (e) {
    console.error("[vk bot] Сбой отправки сообщения в VK:", e);
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Интерактивная клавиатура с категориями и популярными магазинами
 */
export function getVkBotKeyboard() {
  return {
    one_time: false,
    inline: false,
    buttons: [
      [
        {
          action: {
            type: "text",
            label: "🍣 Доставка еды",
            payload: JSON.stringify({ command: "category", slug: "dostavka-edy" }),
          },
          color: "primary",
        },
        {
          action: {
            type: "text",
            label: "💄 Косметика",
            payload: JSON.stringify({ command: "category", slug: "kosmetika" }),
          },
          color: "primary",
        },
      ],
      [
        {
          action: {
            type: "text",
            label: "🏨 Отели и туризм",
            payload: JSON.stringify({ command: "category", slug: "puteshestviya" }),
          },
          color: "primary",
        },
        {
          action: {
            type: "text",
            label: "📚 Книги и курсы",
            payload: JSON.stringify({ command: "category", slug: "obrazovanie" }),
          },
          color: "primary",
        },
      ],
      [
        {
          action: {
            type: "text",
            label: "🔥 Топ скидок дня",
            payload: JSON.stringify({ command: "top" }),
          },
          color: "positive",
        },
        {
          action: {
            type: "open_link",
            label: "🌐 Сайт ПромоФакт",
            link: siteLink("/", "vk", "bot"),
          },
        },
      ],
    ],
  };
}
