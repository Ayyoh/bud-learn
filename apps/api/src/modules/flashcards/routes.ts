import { cardInputSchema, createDeckSchema, createOwnDeckSchema, DECK_MAX_CARDS, reviewSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { flashcard } from "../../infra/db/schema.ts";
import { errorResponse } from "../../http/errors.ts";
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
    .post("/decks/own", signedIn, async (c) => {
      const { title, topicId, cards } = await parseBody(c, createOwnDeckSchema);
      const result = await study.createOwn(
        c.get("user").id,
        { kind: "deck", title, topicId, count: cards.length },
        async (tx, setId) => {
          await tx.insert(flashcard).values(cards.map((card, position) => ({ ...card, position, setId })));
        },
      );
      return createdResponse(c, result, "flashcard decks");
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
    .post("/decks/:id/cards", signedIn, async (c) => {
      const added = await flashcards.addCard(c.get("user").id, parseId(c), await parseBody(c, cardInputSchema));
      if (added === "no-deck") return errorResponse(c, 404, "not_found", "Not found.");
      if (added === "full") return errorResponse(c, 409, "conflict", `A deck can have ${DECK_MAX_CARDS} cards.`);
      return c.json(added, 201);
    })
    .get("/due-flashcards", signedIn, async (c) => c.json(await flashcards.due(c.get("user").id)))
    .put("/flashcards/:id", signedIn, async (c) => {
      const card = await parseBody(c, cardInputSchema);
      return c.json(orNotFound(await flashcards.editCard(c.get("user").id, parseId(c), card)));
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
