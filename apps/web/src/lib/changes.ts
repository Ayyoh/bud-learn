import { CHANGES_BEAT, CHANGES_BEAT_MS, CHANGES_READY, type ChangeTopic, changeTopics, changeTopicSchema, type Typing, TYPING, typingSchema } from "@budlearn/contracts";
import { api } from "./api";

const RETRY_MS = 5_000;
/** Some connections are lost without the browser noticing, such as when a phone changes networks. */
const SILENCE_MS = CHANGES_BEAT_MS * 2.5;

/**
 * Calls `onChange` with what changed for the student on the server, for as long as the page is in view. After time without a
 * connection that can be anything. `onTyping` says who is writing to them right now. A hidden page lets go of its connection, because browsers allow only a few of them.
 */
export function followChanges(onChange: (topics: readonly ChangeTopic[]) => void, onTyping?: (typing: Typing) => void): () => void {
  if (typeof EventSource === "undefined") return () => {};
  let source: EventSource | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let silence: ReturnType<typeof setTimeout> | undefined;
  let wasReady = false;

  function close() {
    clearTimeout(retry);
    clearTimeout(silence);
    source?.close();
    source = undefined;
  }
  function heard() {
    clearTimeout(silence);
    silence = setTimeout(open, SILENCE_MS);
  }
  function open() {
    close();
    const opened = new EventSource(api.changesUrl);
    source = opened;
    heard();
    for (const event of [CHANGES_READY, CHANGES_BEAT, "message", TYPING]) opened.addEventListener(event, heard);
    opened.addEventListener(CHANGES_READY, () => {
      if (wasReady) onChange(changeTopics);
      wasReady = true;
    });
    opened.addEventListener("message", ({ data }) => {
      const topic = changeTopicSchema.safeParse(data);
      if (topic.success) onChange([topic.data]);
    });
    opened.addEventListener(TYPING, ({ data }) => {
      const typing = typingSchema.safeParse(JSON.parse(String(data)));
      if (typing.success) onTyping?.(typing.data);
    });
    opened.addEventListener("error", () => {
      // The browser comes back by itself after a lost connection, but not after a refusal, as while the server restarts.
      if (opened.readyState !== EventSource.CLOSED) return;
      clearTimeout(silence);
      retry = setTimeout(open, RETRY_MS);
    });
  }
  const follow = () => (document.visibilityState === "visible" ? open() : close());

  follow();
  document.addEventListener("visibilitychange", follow);
  return () => {
    document.removeEventListener("visibilitychange", follow);
    close();
  };
}
