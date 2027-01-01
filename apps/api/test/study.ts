import { createdSchema } from "@budlearn/contracts";
import { createDocumentRepository } from "../src/modules/documents/repository.ts";
import { createDeckWriter } from "../src/modules/flashcards/writer.ts";
import { createNotificationsFeature } from "../src/modules/notifications/index.ts";
import { createPeopleFeature } from "../src/modules/people/index.ts";
import { createProfileRepository } from "../src/modules/profile/repository.ts";
import { createQuizWriter } from "../src/modules/quizzes/writer.ts";
import { createMaterialReader } from "../src/modules/study/material.ts";
import { createStudyProcessor } from "../src/modules/study/processor.ts";
import { createStudyRepository, type StudyRepository } from "../src/modules/study/repository.ts";
import { createSubjectRepository } from "../src/modules/subjects/repository.ts";
import type { createTestApp } from "./harness.ts";

type TestApp = ReturnType<typeof createTestApp>;
export type Student = Awaited<ReturnType<TestApp["signUp"]>>;

/**
 * The worker's part of making quizzes and decks. Test files share a database and run in parallel, so this takes only
 * the set it is told to, never another file's.
 */
export function createTestWriter({ db, dependencies }: TestApp) {
  const { models, embedder } = dependencies;
  const sets = createStudyRepository(db);
  const subjects = createSubjectRepository(db);
  const documents = createDocumentRepository(db);
  const readMaterial = createMaterialReader({ documents, subjects, profiles: createProfileRepository(db), embedder });
  const writers = { quiz: createQuizWriter(models.author), deck: createDeckWriter(models.author) };

  const notifications = createNotificationsFeature(dependencies, { people: createPeopleFeature(dependencies) }).service;

  return {
    async write(id: string) {
      let attempts = 0;
      let waiting = true;
      const only: StudyRepository = {
        ...sets,
        claim: async () => {
          const job = await sets.findJob(id);
          if (!waiting || !job) return null;
          waiting = false;
          attempts += 1;
          return { ...job, attempts };
        },
        release: async () => {
          waiting = true;
        },
      };
      const processor = createStudyProcessor({ sets: only, subjects, readMaterial, writers, notifications });
      while (await processor.runNext());
      return attempts;
    },
  };
}

export async function createSet(as: Student, path: "/api/quizzes" | "/api/decks" | "/api/quizzes/own" | "/api/decks/own", body: object) {
  const response = await as("POST", path, body);
  if (response.status !== 201) throw new Error(`Creating failed: ${response.status} ${await response.text()}`);
  return createdSchema.parse(await response.json()).id;
}
