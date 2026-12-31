import { type ChatTarget, type Typing, TYPING_FOR_MS, TYPING_SIGN_MS } from "@budlearn/contracts";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { keyOf } from "./queries";

/** Who is typing where, by chat and then by username, with the timer that ends it. */
const typing = new Map<string, Map<string, { name: string; timer: ReturnType<typeof setTimeout> }>>();
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

function stop(chat: string, username: string) {
  const those = typing.get(chat);
  clearTimeout(those?.get(username)?.timer);
  if (those?.delete(username)) changed();
}

/** Shows for a few seconds that someone is typing. */
export function showTyping({ username, name, groupId }: Typing) {
  const chat = keyOf(groupId ? { groupId } : { username });
  const those = typing.get(chat) ?? new Map<string, { name: string; timer: ReturnType<typeof setTimeout> }>();
  typing.set(chat, those);
  clearTimeout(those.get(username)?.timer);
  those.set(username, { name, timer: setTimeout(() => stop(chat, username), TYPING_FOR_MS) });
  changed();
}

/** Ends it early, because their message is there. */
export const stopTyping = (chat: ChatTarget, username: string) => stop(keyOf(chat), username);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What to say about who is typing in a chat, or null when nobody is. */
export function useTyping(chat: ChatTarget): string | null {
  const key = keyOf(chat);
  return useSyncExternalStore(subscribe, () => {
    const names = [...(typing.get(key)?.values() ?? [])].map(({ name }) => name);
    if (names.length === 0) return null;
    if ("username" in chat) return "Typing…";
    return names.length === 1 ? `${names[0]} is typing…` : `${names.length} people are typing…`;
  });
}

/** Call it with what the student has typed so far. Tells the others now and then, and not when there is nothing. */
export function useSayTyping(chat: ChatTarget) {
  const lastSign = useRef(0);
  return useCallback(
    (text: string) => {
      const now = Date.now();
      if (!text.trim() || now - lastSign.current < TYPING_SIGN_MS) return;
      lastSign.current = now;
      // Nothing is lost when this doesn't arrive.
      api.sayTyping(chat).catch(() => {});
    },
    [chat],
  );
}
