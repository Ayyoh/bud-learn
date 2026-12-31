import type { Platform, Processor } from "../../core/feature.ts";
import type { DocumentsFeature } from "../documents/index.ts";
import type { NotificationsFeature } from "../notifications/index.ts";
import type { ProfileFeature } from "../profile/index.ts";
import type { SubjectsFeature } from "../subjects/index.ts";
import { createMaterialReader } from "./material.ts";
import { createStudyProcessor } from "./processor.ts";
import { createStudyRepository, type StudyKind } from "./repository.ts";
import { createStudyService } from "./service.ts";
import type { Writer } from "./writer.ts";

export { setColumns, type StudyRepository, toStudySet } from "./repository.ts";
export type { StudyService } from "./service.ts";
export { filingFields, passageField, type Writer, WRITING_RULES } from "./writer.ts";

interface BuildsOn {
  profile: ProfileFeature;
  subjects: SubjectsFeature;
  documents: DocumentsFeature;
  notifications: NotificationsFeature;
}

/** What quizzes and flashcard decks share. It has no routes of its own. */
export function createStudyFeature({ db, embedder }: Platform, { profile, subjects, documents, notifications }: BuildsOn) {
  const repository = createStudyRepository(db);
  const sources = { documents: documents.repository, subjects: subjects.repository };
  return {
    repository,
    service: createStudyService({ sets: repository, ...sources, notifications: notifications.service }),
    /** Writes waiting sets of every kind, given who writes each. */
    createProcessor: (writers: Record<StudyKind, Writer>): Processor => ({
      name: "quizzes and flashcards",
      ...createStudyProcessor({
        sets: repository,
        subjects: subjects.repository,
        readMaterial: createMaterialReader({ ...sources, profiles: profile.repository, embedder }),
        writers,
        notifications: notifications.service,
      }),
    }),
  };
}

export type StudyFeature = ReturnType<typeof createStudyFeature>;
