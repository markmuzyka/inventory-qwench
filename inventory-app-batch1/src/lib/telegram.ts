import 'server-only';
import { env } from '@/lib/env';
import type { TelegramUpdate } from '@/lib/telegramGroups';

// The ONLY place that talks to Telegram. The token is part of the address, so
// the address must never be logged or shown.

type Reply<T> = {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
  parameters?: { migrate_to_chat_id?: number };
};

export class TelegramError extends Error {
  constructor(
    message: string,
    readonly newChatId: string | null = null,
    // The chat itself refuses: the bot was removed or blocked, or never started.
    readonly noAccess = false,
  ) {
    super(message);
  }
}

function explain(code: number | undefined, description: string): string {
  if (code === 401 || code === 404) return 'Telegram does not accept the bot token. Check TELEGRAM_BOT_TOKEN in Vercel, then Redeploy.';
  if (code === 403) return 'The bot is not in the group any more. Add it to the group again.';
  if (code === 409) return 'This bot is already used by another program, so the group cannot be found. Create a separate bot for this app.';
  if (/chat not found/i.test(description)) return 'Telegram cannot find the group. Add the bot to the group and connect it again.';
  return `Telegram refused: ${description || `error ${code ?? 'unknown'}`}`;
}

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const token = env.telegramBotToken();
  if (!token) throw new TelegramError('TELEGRAM_BOT_TOKEN is missing in Vercel. Add it, then Redeploy.');
  let reply: Reply<T>;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    reply = (await response.json()) as Reply<T>;
  } catch {
    throw new TelegramError('Telegram could not be reached. Please try again.');
  }
  if (!reply.ok) {
    const noAccess = reply.error_code === 403 || /chat not found/i.test(reply.description ?? '');
    const moved = reply.parameters?.migrate_to_chat_id;
    throw new TelegramError(explain(reply.error_code, reply.description ?? ''), moved ? String(moved) : null, noAccess);
  }
  return reply.result as T;
}

export const getUpdates = () => call<TelegramUpdate[]>('getUpdates', { limit: 100, timeout: 0 });

export const getChat = (chatId: string) => call<{ id: number; type: string; title?: string; first_name?: string; last_name?: string; username?: string }>('getChat', { chat_id: chatId });

// Sends a message with one button. Returns the group's id, which changes when
// Telegram turns the group into a "supergroup".
export async function sendToGroup(
  chatId: string,
  text: string,
  button?: { text: string; url: string },
): Promise<string> {
  const send = (id: string) =>
    call('sendMessage', {
      chat_id: id,
      text,
      ...(button ? { reply_markup: { inline_keyboard: [[button]] } } : {}),
    });
  try {
    await send(chatId);
    return chatId;
  } catch (error) {
    if (!(error instanceof TelegramError) || !error.newChatId) throw error;
    await send(error.newChatId);
    return error.newChatId;
  }
}

export async function sendToPerson(chatId: string, text: string, button?: { text: string; url: string }): Promise<void> {
  try {
    await sendToGroup(chatId, text, button);
  } catch (error) {
    if (error instanceof TelegramError && error.noAccess) {
      throw new TelegramError('The bot may not write to this person. They must open the bot in Telegram and press Start.');
    }
    throw error;
  }
}
