import type { Platform } from "../../core/feature.ts";
import { createNoteRepository } from "./repository.ts";
import { createNoteRoutes } from "./routes.ts";

export type { NoteRepository } from "./repository.ts";

export function createNotesFeature({ db }: Platform) {
  const repository = createNoteRepository(db);
  return { repository, routes: createNoteRoutes(repository) };
}

export type NotesFeature = ReturnType<typeof createNotesFeature>;
