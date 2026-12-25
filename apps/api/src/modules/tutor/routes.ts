import { sendMessageSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { errorResponse } from "../../http/errors.ts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { TutorRepository } from "./repository.ts";
import type { TutorService } from "./service.ts";

export function createTutorRoutes(
  tutor: TutorService,
  conversations: TutorRepository,
  signedIn: MiddlewareHandler<AuthenticatedEnv>,
) {
  return new Hono<AuthenticatedEnv>()
    .post("/tutor/messages", signedIn, async (c) => {
      const input = await parseBody(c, sendMessageSchema);
      const result = await tutor.answer(c.get("user").id, input, c.req.raw.signal);
      if ("response" in result) return result.response;
      return result.problem === "daily-limit"
        ? errorResponse(c, 429, "rate_limited", "You've reached today's message limit. It frees up over the next 24 hours.")
        : errorResponse(c, 404, "not_found", "That conversation, topic or document is no longer available.");
    })
    .get("/conversations", signedIn, async (c) => c.json(await conversations.list(c.get("user").id)))
    .get("/documents/:id/conversation", signedIn, async (c) => {
      const userId = c.get("user").id;
      const id = await conversations.findIdForDocument(userId, parseId(c));
      return c.json(id && (await tutor.getConversation(userId, id)));
    })
    .get("/topics/:id/conversation", signedIn, async (c) => {
      const id = await conversations.findIdForTopic(c.get("user").id, parseId(c));
      return c.json(id && { id });
    })
    .get("/conversations/:id", signedIn, async (c) =>
      c.json(orNotFound(await tutor.getConversation(c.get("user").id, parseId(c)))),
    )
    .delete("/conversations/:id", signedIn, async (c) => {
      orNotFound(await conversations.delete(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
