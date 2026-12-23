import { DOCUMENT_MAX_BYTES, type Health } from "@budlearn/contracts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { errorResponse } from "./http/errors.ts";
import type { Embedder } from "./ai/embedder.ts";
import type { Models } from "./ai/models.ts";
import type { Database } from "./infra/db/client.ts";
import type { FileStorage } from "./infra/storage/storage.ts";
import type { Auth } from "./modules/auth/auth.ts";
import { requireUser } from "./modules/auth/require-user.ts";
import { createAuthRoutes } from "./modules/auth/routes.ts";
import { createDocumentRepository } from "./modules/documents/repository.ts";
import { createDocumentRoutes } from "./modules/documents/routes.ts";
import { createDocumentService } from "./modules/documents/service.ts";
import { createDrawingRepository } from "./modules/drawings/repository.ts";
import { createDrawingRoutes } from "./modules/drawings/routes.ts";
import { createFlashcardRepository } from "./modules/flashcards/repository.ts";
import { createFlashcardRoutes } from "./modules/flashcards/routes.ts";
import { createNoteRepository } from "./modules/notes/repository.ts";
import { createNoteRoutes } from "./modules/notes/routes.ts";
import { createOrderingRepository } from "./modules/ordering/repository.ts";
import { createOrderingRoutes } from "./modules/ordering/routes.ts";
import { createPlannerRepository } from "./modules/planner/repository.ts";
import { createPlannerRoutes } from "./modules/planner/routes.ts";
import { createPlannerService } from "./modules/planner/service.ts";
import { createProfileRepository } from "./modules/profile/repository.ts";
import { createProfileRoutes } from "./modules/profile/routes.ts";
import { createProgressRepository } from "./modules/progress/repository.ts";
import { createProgressRoutes } from "./modules/progress/routes.ts";
import { createProgressService } from "./modules/progress/service.ts";
import { createGrader } from "./modules/quizzes/grading.ts";
import { createQuizRepository } from "./modules/quizzes/repository.ts";
import { createQuizRoutes } from "./modules/quizzes/routes.ts";
import { createQuizService } from "./modules/quizzes/service.ts";
import { createStatisticsRepository } from "./modules/statistics/repository.ts";
import { createStatisticsRoutes } from "./modules/statistics/routes.ts";
import { createStudyRepository } from "./modules/study/repository.ts";
import { createStudyService } from "./modules/study/service.ts";
import { createSubjectRepository } from "./modules/subjects/repository.ts";
import { createSubjectRoutes } from "./modules/subjects/routes.ts";
import { createTutorRepository } from "./modules/tutor/repository.ts";
import { createTutorRoutes } from "./modules/tutor/routes.ts";
import { createTutorService } from "./modules/tutor/service.ts";

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_DRAWING_BYTES = 5 * 1024 * 1024;
/** Room for the form fields wrapped around the file. */
const MAX_UPLOAD_BYTES = DOCUMENT_MAX_BYTES + 64 * 1024;

export interface AppDependencies {
  auth: Auth;
  db: Database;
  models: Models;
  embedder: Embedder;
  storage: FileStorage;
  tutorDailyLimit: number;
  isDatabaseReachable: () => Promise<boolean>;
}

export function createApp(dependencies: AppDependencies) {
  const { auth, db, models, embedder, storage, tutorDailyLimit, isDatabaseReachable } = dependencies;
  const app = new Hono();
  const signedIn = requireUser(auth);
  const subjects = createSubjectRepository(db);
  const profiles = createProfileRepository(db);
  const conversations = createTutorRepository(db);
  const documents = createDocumentRepository(db);
  const documentService = createDocumentService({ documents, storage, embedder });
  const sets = createStudyRepository(db);
  const study = createStudyService({ sets, documents, subjects });
  const quizzes = createQuizRepository(db);
  const quizService = createQuizService({ quizzes, study, grade: createGrader(models.summary) });
  const progress = createProgressService({ progress: createProgressRepository(db), quizzes, subjects });
  const notes = createNoteRepository(db);
  const plans = createPlannerRepository(db);
  const planner = createPlannerService({ plans, progress, subjects, model: models.author });
  const tutor = createTutorService({
    conversations,
    subjects,
    profiles,
    documents,
    documentService,
    progress,
    planner,
    models,
    dailyLimit: tutorDailyLimit,
  });

  app.use(secureHeaders());
  const limitBody = (maxSize: number, message = "That request is too large.") =>
    bodyLimit({ maxSize, onError: (c) => errorResponse(c, 413, "payload_too_large", message) });
  const ordinaryLimit = limitBody(MAX_BODY_BYTES);
  const drawingLimit = limitBody(MAX_DRAWING_BYTES);
  const uploadLimit = limitBody(MAX_UPLOAD_BYTES, `Files can be up to ${DOCUMENT_MAX_BYTES / 1024 / 1024} MB.`);
  app.use("/api/*", (c, next) => {
    if (c.req.path === "/api/documents") return uploadLimit(c, next);
    return (c.req.path.startsWith("/api/drawings/") ? drawingLimit : ordinaryLimit)(c, next);
  });

  app.get("/api/health", async (c) => {
    const reachable = await isDatabaseReachable();
    const health: Health = { status: reachable ? "ok" : "degraded", database: reachable ? "up" : "down" };
    return c.json(health, reachable ? 200 : 503);
  });
  app.route("/api", createAuthRoutes(auth));
  app.route("/api", createProfileRoutes(profiles, signedIn));
  app.route("/api", createSubjectRoutes(subjects, signedIn));
  app.route("/api", createDocumentRoutes(documentService, documents, signedIn));
  app.route("/api", createDrawingRoutes(createDrawingRepository(db), signedIn));
  app.route("/api", createQuizRoutes(quizService, quizzes, sets, signedIn));
  app.route("/api", createFlashcardRoutes(study, createFlashcardRepository(db), sets, signedIn));
  app.route("/api", createStatisticsRoutes(createStatisticsRepository(db), signedIn));
  app.route("/api", createProgressRoutes(progress, signedIn));
  app.route("/api", createPlannerRoutes(planner, plans, notes, signedIn));
  app.route("/api", createNoteRoutes(notes, signedIn));
  app.route("/api", createOrderingRoutes(createOrderingRepository(db), signedIn));
  app.route("/api", createTutorRoutes(tutor, conversations, signedIn));

  app.notFound((c) => errorResponse(c, 404, "not_found", "That address doesn't exist."));
  app.onError((error, c) => {
    if (error instanceof HTTPException && error.status < 500) {
      const code = error.status === 404 ? "not_found" : "bad_request";
      return errorResponse(c, error.status, code, error.message || "The request isn't valid.");
    }
    console.error(`${c.req.method} ${c.req.path} failed:`, error);
    return errorResponse(c, 500, "internal_error", "Something went wrong on our side. Try again.");
  });

  return app;
}
