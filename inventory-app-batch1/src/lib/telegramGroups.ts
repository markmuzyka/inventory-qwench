// Finds the groups the bot is in and the people who wrote to it, from the latest
// events Telegram keeps for it (24 hours). Being added to a group is such an event.

type Chat = { id: number; type: string; title?: string; first_name?: string; last_name?: string; username?: string };
export type TelegramUpdate = {
  my_chat_member?: { chat: Chat; new_chat_member?: { status?: string } };
  message?: { chat: Chat; migrate_to_chat_id?: number };
};
export type TelegramGroup = { id: string; title: string };

export function groupsFromUpdates(updates: TelegramUpdate[]): TelegramGroup[] {
  const groups = new Map<string, TelegramGroup>();
  // Oldest first, so the last thing that happened wins.
  for (const update of updates) {
    const chat = update.my_chat_member?.chat ?? update.message?.chat;
    if (!chat || (chat.type !== 'group' && chat.type !== 'supergroup')) continue;
    const id = String(chat.id);
    const status = update.my_chat_member?.new_chat_member?.status;
    if (status === 'left' || status === 'kicked') {
      groups.delete(id);
      continue;
    }
    const title = chat.title ?? 'Group without a name';
    const movedTo = update.message?.migrate_to_chat_id;
    if (movedTo) {
      groups.delete(id);
      groups.set(String(movedTo), { id: String(movedTo), title });
    } else {
      groups.set(id, { id, title });
    }
  }
  return [...groups.values()];
}

export function personName(chat: Omit<Chat, 'id' | 'type'>): string {
  const name = [chat.first_name, chat.last_name].filter(Boolean).join(' ') || 'No name';
  return chat.username ? `${name} (@${chat.username})` : name;
}

// A bot may write only to a person who pressed Start in it first.
export function peopleFromUpdates(updates: TelegramUpdate[]): TelegramGroup[] {
  const people = new Map<string, TelegramGroup>();
  for (const update of updates) {
    const chat = update.my_chat_member?.chat ?? update.message?.chat;
    if (!chat || chat.type !== 'private') continue;
    const id = String(chat.id);
    // "kicked" in a private chat: this person blocked the bot.
    if (update.my_chat_member?.new_chat_member?.status === 'kicked') people.delete(id);
    else people.set(id, { id, title: personName(chat) });
  }
  return [...people.values()];
}
