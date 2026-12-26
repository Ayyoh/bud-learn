import { cardInputSchema, createDeckSchema, createOwnDeckSchema, reviewSchema } from "@budlearn/contracts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { StudyRepository } from "../study/index.ts";
import type { FlashcardRepository } from "./repository.ts";
import type { FlashcardService } from "./service.ts";

export function createFlashcardRoutes(
  service: FlashcardService,
  flashcards: FlashcardRepository,
  sets: StudyRepository,
) {
  return createRouter()
    .get("/decks", async (c) => c.json(await flashcards.list(c.get("user").id)))
    .post("/decks", async (c) => {
      return c.json(await service.create(c.get("user").id, await parseBody(c, createDeckSchema)), 201);
    })
    .post("/decks/own", async (c) => {
      return c.json(await service.createOwn(c.get("user").id, await parseBody(c, createOwnDeckSchema)), 201);
    })
    .get("/decks/:id", async (c) => c.json(orNotFound(await flashcards.find(c.get("user").id, parseId(c)))))
    .delete("/decks/:id", async (c) => {
      orNotFound(await sets.delete(c.get("user").id, "deck", parseId(c)));
      return c.json(null);
    })
    .post("/decks/:id/retry", async (c) => {
      orNotFound(await sets.retry(c.get("user").id, "deck", parseId(c)));
      return c.json(null, 202);
    })
    .post("/decks/:id/cards", async (c) => {
      return c.json(await service.addCard(c.get("user").id, parseId(c), await parseBody(c, cardInputSchema)), 201);
    })
    .get("/due-flashcards", async (c) => c.json(await flashcards.due(c.get("user").id)))
    .put("/flashcards/:id", async (c) => {
      const card = await parseBody(c, cardInputSchema);
      return c.json(orNotFound(await flashcards.editCard(c.get("user").id, parseId(c), card)));
    })
    .post("/flashcards/:id/reviews", async (c) => {
      const review = await parseBody(c, reviewSchema);
      return c.json(orNotFound(await flashcards.review(c.get("user").id, parseId(c), review)));
    })
    .delete("/flashcards/:id", async (c) => {
      orNotFound(await flashcards.deleteCard(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
