import { CHANGES_BEAT, CHANGES_BEAT_MS, CHANGES_READY, TYPING } from "@budlearn/contracts";
import { streamSSE } from "hono/streaming";
import { createRouter } from "../../http/router.ts";
import type { ChangeFeed } from "../../infra/db/changes.ts";

export const createChangeRoutes = (changes: ChangeFeed, maxMs?: number) =>
  createRouter().get("/changes", (c) =>
    streamSSE(c, async (stream) => {
      let end = () => {};
      const over = new Promise<void>((resolve) => {
        end = resolve;
      });
      stream.onAbort(end);
      const unsubscribe = await changes.subscribe(c.get("user").id, {
        onChange: (topic) => void stream.writeSSE({ data: topic }),
        onTyping: (typing) => void stream.writeSSE({ event: TYPING, data: typing }),
        onEnd: end,
      });
      // It also keeps the connection from looking unused to whatever is in between.
      const beat = setInterval(() => void stream.writeSSE({ event: CHANGES_BEAT, data: "" }), CHANGES_BEAT_MS);
      const limit = maxMs === undefined ? undefined : setTimeout(end, maxMs);
      try {
        await stream.writeSSE({ event: CHANGES_READY, data: "" });
        await over;
      } finally {
        clearInterval(beat);
        clearTimeout(limit);
        unsubscribe();
      }
    }),
  );
