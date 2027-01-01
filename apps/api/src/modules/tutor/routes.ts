import { sendMessageSchema } from "@budlearn/contracts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { TutorRepository } from "./repository.ts";
import type { TutorService } from "./service.ts";

export function createTutorRoutes(
  tutor: TutorService,
  conversations: TutorRepository,
) {
  return createRouter()
    .post("/tutor/messages", async (c) => {
      const input = await parseBody(c, sendMessageSchema);
      return tutor.answer(c.get("user").id, input, c.req.raw.signal);
    })
    .get("/conversations", async (c) => c.json(await conversations.list(c.get("user").id)))
    .get("/documents/:id/conversation", async (c) => {
      const userId = c.get("user").id;
      const id = await conversations.findIdForDocument(userId, parseId(c));
      return c.json(id && (await tutor.getConversation(userId, id)));
    })
    .get("/topics/:id/conversation", async (c) => {
      const id = await conversations.findIdForTopic(c.get("user").id, parseId(c));
      return c.json(id && { id });
    })
    .get("/conversations/:id", async (c) =>
      c.json(orNotFound(await tutor.getConversation(c.get("user").id, parseId(c)))),
    )
    .delete("/conversations/:id", async (c) => {
      orNotFound(await conversations.delete(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
