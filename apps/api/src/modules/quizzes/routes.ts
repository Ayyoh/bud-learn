import { createOwnQuizSchema, createQuizSchema, submitAttemptSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { errorResponse } from "../../http/errors.ts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import { createdResponse } from "../study/http.ts";
import type { StudyRepository } from "../study/repository.ts";
import type { QuizRepository } from "./repository.ts";
import type { QuizService } from "./service.ts";

export function createQuizRoutes(
  service: QuizService,
  quizzes: QuizRepository,
  sets: StudyRepository,
  signedIn: MiddlewareHandler<AuthenticatedEnv>,
) {
  return new Hono<AuthenticatedEnv>()
    .get("/quizzes", signedIn, async (c) => c.json(await quizzes.list(c.get("user").id)))
    .post("/quizzes", signedIn, async (c) => {
      return createdResponse(c, await service.create(c.get("user").id, await parseBody(c, createQuizSchema)), "quizzes");
    })
    .post("/quizzes/own", signedIn, async (c) => {
      const quiz = await parseBody(c, createOwnQuizSchema);
      return createdResponse(c, await service.createOwn(c.get("user").id, quiz), "quizzes");
    })
    .get("/weak-topics", signedIn, async (c) => c.json(await service.weakTopics(c.get("user").id)))
    .get("/quizzes/:id", signedIn, async (c) => c.json(orNotFound(await quizzes.find(c.get("user").id, parseId(c)))))
    .delete("/quizzes/:id", signedIn, async (c) => {
      orNotFound(await sets.delete(c.get("user").id, "quiz", parseId(c)));
      return c.json(null);
    })
    .post("/quizzes/:id/retry", signedIn, async (c) => {
      orNotFound(await sets.retry(c.get("user").id, "quiz", parseId(c)));
      return c.json(null, 202);
    })
    .post("/quizzes/:id/attempts", signedIn, async (c) => {
      const result = await service.submit(c.get("user").id, parseId(c), await parseBody(c, submitAttemptSchema));
      if ("attempt" in result) return c.json(result.attempt, 201);
      if ("gradingError" in result) return errorResponse(c, 503, "internal_error", result.gradingError);
      return errorResponse(c, 404, "not_found", "Not found.");
    })
    .get("/quiz-attempts/:id", signedIn, async (c) => {
      return c.json(orNotFound(await quizzes.findAttempt(c.get("user").id, parseId(c))));
    });
}
