import type { Platform } from "../../core/feature.ts";
import type { MessagesFeature } from "../messages/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import { createReportRepository } from "./repository.ts";
import { createReportRoutes } from "./routes.ts";
import { createReportService } from "./service.ts";

/** Reports about people and their messages, and the moderators who read them. */
export function createReportsFeature({ db, storage }: Platform, { messages, people }: { messages: MessagesFeature; people: PeopleFeature }) {
  const service = createReportService({ db, reports: createReportRepository(db), messages: messages.service, people: people.service, storage });
  return { routes: createReportRoutes(service) };
}
