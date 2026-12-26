import { createOwnQuizSchema, createQuizSchema, submitAttemptSchema } from "@budlearn/contracts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { StudyRepository } from "../study/index.ts";
import type { QuizRepository } from "./repository.ts";
import type { QuizService } from "./service.ts";

export function createQuizRoutes(
  service: QuizService,
  quizzes: QuizRepository,
  sets: StudyRepository,
) {
  return createRouter()
    .get("/quizzes", async (c) => c.json(await quizzes.list(c.get("user").id)))
    .post("/quizzes", async (c) => {
      return c.json(await service.create(c.get("user").id, await parseBody(c, createQuizSchema)), 201);
    })
    .post("/quizzes/own", async (c) => {
      const quiz = await parseBody(c, createOwnQuizSchema);
      return c.json(await service.createOwn(c.get("user").id, quiz), 201);
    })
    .get("/weak-topics", async (c) => c.json(await service.weakTopics(c.get("user").id)))
    .get("/quizzes/:id", async (c) => c.json(orNotFound(await quizzes.find(c.get("user").id, parseId(c)))))
    .delete("/quizzes/:id", async (c) => {
      orNotFound(await sets.delete(c.get("user").id, "quiz", parseId(c)));
      return c.json(null);
    })
    .post("/quizzes/:id/retry", async (c) => {
      orNotFound(await sets.retry(c.get("user").id, "quiz", parseId(c)));
      return c.json(null, 202);
    })
    .post("/quizzes/:id/attempts", async (c) => {
      const attempt = await service.submit(c.get("user").id, parseId(c), await parseBody(c, submitAttemptSchema));
      return c.json(attempt, 201);
    })
    .get("/quiz-attempts/:id", async (c) => {
      return c.json(orNotFound(await quizzes.findAttempt(c.get("user").id, parseId(c))));
    });
}
