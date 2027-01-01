import { auth } from "./features/auth.ts";
import { battles } from "./features/battles.ts";
import { changes } from "./features/changes.ts";
import { documents } from "./features/documents.ts";
import { drawings } from "./features/drawings.ts";
import { flashcards } from "./features/flashcards.ts";
import { friends } from "./features/friends.ts";
import { groups } from "./features/groups.ts";
import { messages } from "./features/messages.ts";
import { notes } from "./features/notes.ts";
import { notifications } from "./features/notifications.ts";
import { ordering } from "./features/ordering.ts";
import { planner } from "./features/planner.ts";
import { profile } from "./features/profile.ts";
import { progress } from "./features/progress.ts";
import { quizzes } from "./features/quizzes.ts";
import { reports } from "./features/reports.ts";
import { rewards } from "./features/rewards.ts";
import { pictures } from "./features/pictures.ts";
import { sharing } from "./features/sharing.ts";
import { shop } from "./features/shop.ts";
import { showcase } from "./features/showcase.ts";
import { statistics } from "./features/statistics.ts";
import { subjects } from "./features/subjects.ts";
import { tutor } from "./features/tutor.ts";
import { type ApiClientOptions, createHttp } from "./http.ts";

export { type ApiClientOptions, ApiError } from "./http.ts";
export type { ChatSpan } from "./features/messages.ts";

/** Every call to the API. Each file in `features` matches a module on the server. */
export function createApiClient(options?: ApiClientOptions) {
  const http = createHttp(options);
  return {
    ...auth(http),
    ...changes(http),
    ...profile(http),
    ...rewards(http),
    ...pictures(http),
    ...shop(http),
    ...friends(http),
    ...notifications(http),
    ...groups(http),
    ...messages(http),
    ...reports(http),
    ...sharing(http),
    ...battles(http),
    ...showcase(http),
    ...statistics(http),
    ...progress(http),
    ...planner(http),
    ...notes(http),
    ...subjects(http),
    ...ordering(http),
    ...documents(http),
    ...quizzes(http),
    ...flashcards(http),
    ...drawings(http),
    ...tutor(http),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
