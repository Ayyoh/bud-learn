import { type ChangeTopic, changeTopicSchema, TYPING } from "@budlearn/contracts";
import pg from "pg";

/** Where the database triggers announce changes, as "<topic> <user id>". Typing carries who and where after that. */
export const CHANNEL = "changes";

interface Listener {
  onChange: (topic: ChangeTopic) => void;
  /** Someone is typing to them. `typing` is JSON. */
  onTyping?: (typing: string) => void;
  /** Changes can be missed from now on. */
  onEnd: () => void;
}

/**
 * Hears what changes for each student, whichever process or student changed it. Uses one database connection of its own,
 * opened for the first listener. If that is lost, every listener ends and has to start again.
 */
export function createChangeFeed(connectionString: string) {
  const listeners = new Map<string, Set<Listener>>();
  let connection: Promise<pg.Client> | null = null;

  function endAll() {
    connection = null;
    const ended = [...listeners.values()].flatMap((those) => [...those]);
    listeners.clear();
    for (const { onEnd } of ended) onEnd();
  }

  async function connect(): Promise<pg.Client> {
    const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5_000, keepAlive: true });
    client.on("error", (error) => console.error("Listening for changes failed:", error.message));
    client.on("end", endAll);
    client.on("notification", ({ payload = "" }) => {
      const [name, userId = "", ...rest] = payload.split(" ");
      if (name === TYPING) for (const { onTyping } of listeners.get(userId) ?? []) onTyping?.(rest.join(" "));
      const topic = changeTopicSchema.safeParse(name);
      if (topic.success) for (const { onChange } of listeners.get(userId) ?? []) onChange(topic.data);
    });
    await client.connect();
    await client.query(`listen ${CHANNEL}`);
    return client;
  }

  return {
    /** Resolves once changes are heard, with a function that stops it. */
    async subscribe(userId: string, listener: Listener): Promise<() => void> {
      connection ??= connect().catch((error: unknown) => {
        connection = null;
        throw error;
      });
      await connection;
      const those = listeners.get(userId) ?? new Set();
      listeners.set(userId, those.add(listener));
      return () => {
        those.delete(listener);
        if (those.size === 0 && listeners.get(userId) === those) listeners.delete(userId);
      };
    },

    /** Ends every listener. */
    async close(): Promise<void> {
      const client = await connection?.catch(() => null);
      await client?.end();
    },
  };
}

export type ChangeFeed = ReturnType<typeof createChangeFeed>;
