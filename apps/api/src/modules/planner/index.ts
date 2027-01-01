import type { Platform } from "../../core/feature.ts";
import type { NotesFeature } from "../notes/index.ts";
import type { ProgressFeature } from "../progress/index.ts";
import type { RewardsFeature } from "../rewards/index.ts";
import type { SubjectsFeature } from "../subjects/index.ts";
import { createPlannerRepository } from "./repository.ts";
import { createPlannerRoutes } from "./routes.ts";
import { createPlannerService } from "./service.ts";

export type { PlannerService } from "./service.ts";

interface BuildsOn {
  progress: ProgressFeature;
  subjects: SubjectsFeature;
  notes: NotesFeature;
  rewards: RewardsFeature;
}

export function createPlannerFeature({ db, models }: Platform, { progress, subjects, notes, rewards }: BuildsOn) {
  const plans = createPlannerRepository(db);
  const service = createPlannerService({
    plans,
    progress: progress.service,
    subjects: subjects.repository,
    rewards: rewards.service,
    model: models.author,
  });
  return { service, routes: createPlannerRoutes(service, plans, notes.repository) };
}

export type PlannerFeature = ReturnType<typeof createPlannerFeature>;
