import { noteInputSchema } from "@budlearn/contracts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { NoteRepository } from "./repository.ts";

export function createNoteRoutes(notes: NoteRepository) {
  return createRouter()
    .get("/reminders", async (c) => c.json(await notes.reminders(c.get("user").id)))
    .post("/notes", async (c) => {
      await notes.create(c.get("user").id, await parseBody(c, noteInputSchema));
      return c.json(null, 201);
    })
    .put("/notes/:id", async (c) => {
      orNotFound(await notes.edit(c.get("user").id, parseId(c), await parseBody(c, noteInputSchema)));
      return c.json(null);
    })
    .post("/notes/:id/dismiss", async (c) => {
      orNotFound(await notes.dismiss(c.get("user").id, parseId(c)));
      return c.json(null);
    })
    .delete("/notes/:id", async (c) => {
      orNotFound(await notes.delete(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
