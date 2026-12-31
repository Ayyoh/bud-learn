import type { Platform } from "../../core/feature.ts";
import type { DocumentsFeature } from "../documents/index.ts";
import type { PlannerFeature } from "../planner/index.ts";
import type { ProfileFeature } from "../profile/index.ts";
import type { ProgressFeature } from "../progress/index.ts";
import type { SubjectsFeature } from "../subjects/index.ts";
import { createTutorRepository } from "./repository.ts";
import { createTutorRoutes } from "./routes.ts";
import { createTutorService } from "./service.ts";

interface BuildsOn {
  profile: ProfileFeature;
  subjects: SubjectsFeature;
  documents: DocumentsFeature;
  progress: ProgressFeature;
  planner: PlannerFeature;
}

export function createTutorFeature({ db, models, tutorDailyLimit }: Platform, builtOn: BuildsOn) {
  const conversations = createTutorRepository(db);
  const service = createTutorService({
    conversations,
    subjects: builtOn.subjects.repository,
    profiles: builtOn.profile.repository,
    documents: builtOn.documents.repository,
    documentService: builtOn.documents.service,
    progress: builtOn.progress.service,
    planner: builtOn.planner.service,
    models,
    dailyLimit: tutorDailyLimit,
  });
  return { findAnswer: conversations.findAnswer, routes: createTutorRoutes(service, conversations) };
}

export type TutorFeature = ReturnType<typeof createTutorFeature>;
