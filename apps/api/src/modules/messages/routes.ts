import { reactSchema, sendDirectMessageSchema } from "@budlearn/contracts";
import type { Context } from "hono";
import { z } from "zod";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { MessageService } from "./service.ts";

const usernameIn = (c: Context) => orNotFound(c.req.param("username")).toLowerCase();
const positionSchema = z.coerce.number().int().positive().nullable().catch(null);
const beforeIn = (c: Context) => positionSchema.parse(c.req.query("before") ?? null);

export const createMessageRoutes = (messages: MessageService) =>
  createRouter()
    .get("/messages", async (c) => c.json(await messages.list(c.get("user").id)))
    .get("/messages/:username", async (c) => c.json(await messages.open(c.get("user").id, usernameIn(c), beforeIn(c))))
    .post("/messages/:username", async (c) => {
      await messages.send(c.get("user").id, { username: usernameIn(c) }, await parseBody(c, sendDirectMessageSchema));
      return c.json(null, 201);
    })
    .post("/messages/:username/read", async (c) => {
      await messages.read(c.get("user").id, { username: usernameIn(c) });
      return c.json(null);
    })
    .post("/messages/:username/typing", async (c) => {
      await messages.typing(c.get("user").id, { username: usernameIn(c) });
      return c.json(null);
    })
    .get("/groups/:id/messages", async (c) => c.json(await messages.openGroup(c.get("user").id, parseId(c), beforeIn(c))))
    .post("/groups/:id/messages", async (c) => {
      await messages.send(c.get("user").id, { groupId: parseId(c) }, await parseBody(c, sendDirectMessageSchema));
      return c.json(null, 201);
    })
    .post("/groups/:id/read", async (c) => {
      await messages.read(c.get("user").id, { groupId: parseId(c) });
      return c.json(null);
    })
    .post("/groups/:id/typing", async (c) => {
      await messages.typing(c.get("user").id, { groupId: parseId(c) });
      return c.json(null);
    })
    .get("/groups/:id/sets", async (c) => c.json(await messages.sets(c.get("user").id, parseId(c))))
    // By the message itself, wherever it is.
    .delete("/sent-messages/:id", async (c) => {
      await messages.remove(c.get("user").id, parseId(c));
      return c.json(null);
    })
    .put("/sent-messages/:id/reaction", async (c) => {
      const { face } = await parseBody(c, reactSchema);
      await messages.react(c.get("user").id, parseId(c), face);
      return c.json(null);
    });
