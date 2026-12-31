import { type ChatTarget, muteSchema, PICTURE_MAX_BYTES, reactSchema, sendDirectMessageSchema, sendPictureSchema } from "@budlearn/contracts";
import type { Context } from "hono";
import { z } from "zod";
import { AppError } from "../../core/errors.ts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { type AuthenticatedEnv, createRouter } from "../../http/router.ts";
import { PICTURE_TYPE } from "../pictures/index.ts";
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
    .put("/messages/:username/mute", async (c) => {
      const { muted } = await parseBody(c, muteSchema);
      await messages.mute(c.get("user").id, { username: usernameIn(c) }, muted);
      return c.json(null);
    })
    .put("/groups/:id/mute", async (c) => {
      const { muted } = await parseBody(c, muteSchema);
      await messages.mute(c.get("user").id, { groupId: parseId(c) }, muted);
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
    .get("/sent-messages/:id/picture", async (c) =>
      c.body(await messages.picture(c.get("user").id, parseId(c)), 200, {
        "Content-Type": PICTURE_TYPE,
        // Not for long, because it can be taken back.
        "Cache-Control": "private, max-age=3600",
      }),
    )
    .delete("/sent-messages/:id", async (c) => {
      await messages.remove(c.get("user").id, parseId(c));
      return c.json(null);
    })
    .put("/sent-messages/:id/reaction", async (c) => {
      const { face } = await parseBody(c, reactSchema);
      await messages.react(c.get("user").id, parseId(c), face);
      return c.json(null);
    });

/** A picture comes as a form, with the rest of the message as JSON in it. */
async function sendPicture(c: Context<AuthenticatedEnv>, messages: MessageService, to: ChatTarget) {
  const form = await c.req.formData().catch(() => {
    throw new AppError("bad_request", "The upload isn't valid.");
  });
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new AppError("bad_request", "Choose a picture.");
  if (file.size > PICTURE_MAX_BYTES) throw new AppError("bad_request", "This picture is too large.");
  let sent: unknown = null;
  try {
    sent = JSON.parse(String(form.get("message")));
  } catch {
    // Refused below.
  }
  const message = sendPictureSchema.safeParse(sent);
  if (!message.success) throw new AppError("bad_request", message.error.issues[0]?.message ?? "Invalid request.");
  await messages.sendPicture(c.get("user").id, to, file, message.data);
  return c.json(null, 201);
}

export const createPictureMessageRoutes = (messages: MessageService) =>
  createRouter()
    .post("/messages/:username/pictures", (c) => sendPicture(c, messages, { username: usernameIn(c) }))
    .post("/groups/:id/pictures", (c) => sendPicture(c, messages, { groupId: parseId(c) }));
