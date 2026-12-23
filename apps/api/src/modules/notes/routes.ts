import { noteInputSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { NoteRepository } from "./repository.ts";

export function createNoteRoutes(notes: NoteRepository, signedIn: MiddlewareHandler<AuthenticatedEnv>) {
  return new Hono<AuthenticatedEnv>()
    .get("/reminders", signedIn, async (c) => c.json(await notes.reminders(c.get("user").id)))
    .post("/notes", signedIn, async (c) => {
      await notes.create(c.get("user").id, await parseBody(c, noteInputSchema));
      return c.json(null, 201);
    })
    .put("/notes/:id", signedIn, async (c) => {
      orNotFound(await notes.edit(c.get("user").id, parseId(c), await parseBody(c, noteInputSchema)));
      return c.json(null);
    })
    .post("/notes/:id/dismiss", signedIn, async (c) => {
      orNotFound(await notes.dismiss(c.get("user").id, parseId(c)));
      return c.json(null);
    })
    .delete("/notes/:id", signedIn, async (c) => {
      orNotFound(await notes.delete(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
