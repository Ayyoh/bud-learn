import { createDeckSchema, idSchema, reviewSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import { createdResponse } from "../study/http.ts";
import type { StudyRepository } from "../study/repository.ts";
import type { StudyService } from "../study/service.ts";
import type { FlashcardRepository } from "./repository.ts";

export function createFlashcardRoutes(
  study: StudyService,
  flashcards: FlashcardRepository,
  sets: StudyRepository,
  signedIn: MiddlewareHandler<AuthenticatedEnv>,
) {
  return new Hono<AuthenticatedEnv>()
    .get("/decks", signedIn, async (c) => c.json(await flashcards.list(c.get("user").id)))
    .post("/decks", signedIn, async (c) => {
      const input = await parseBody(c, createDeckSchema);
      return createdResponse(c, await study.create(c.get("user").id, { kind: "deck", ...input }), "flashcard decks");
    })
    .get("/decks/:id", signedIn, async (c) => c.json(orNotFound(await flashcards.find(c.get("user").id, parseId(c)))))
    .delete("/decks/:id", signedIn, async (c) => {
      orNotFound(await sets.delete(c.get("user").id, "deck", parseId(c)));
      return c.json(null);
    })
    .post("/decks/:id/retry", signedIn, async (c) => {
      orNotFound(await sets.retry(c.get("user").id, "deck", parseId(c)));
      return c.json(null, 202);
    })
    .get("/due-flashcards", signedIn, async (c) => {
      const deck = idSchema.optional().safeParse(c.req.query("deck"));
      if (!deck.success) throw new HTTPException(400, { message: "That deck isn't valid." });
      return c.json(await flashcards.due(c.get("user").id, deck.data));
    })
    .post("/flashcards/:id/reviews", signedIn, async (c) => {
      const review = await parseBody(c, reviewSchema);
      return c.json(orNotFound(await flashcards.review(c.get("user").id, parseId(c), review)));
    })
    .delete("/flashcards/:id", signedIn, async (c) => {
      orNotFound(await flashcards.deleteCard(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
