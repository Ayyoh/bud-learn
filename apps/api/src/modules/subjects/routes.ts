import { newNameSchema } from "@budlearn/contracts";
import { AppError } from "../../core/errors.ts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { SubjectRepository } from "./repository.ts";

export function createSubjectRoutes(subjects: SubjectRepository) {
  return createRouter()
    .get("/subjects", async (c) => c.json(await subjects.list(c.get("user").id)))
    .post("/subjects", async (c) => {
      const { name } = await parseBody(c, newNameSchema);
      const created = await subjects.createSubject(c.get("user").id, name);
      if (!created) throw new AppError("conflict", "You already have that subject.");
      return c.json(null, 201);
    })
    .delete("/subjects/:id", async (c) => {
      orNotFound(await subjects.deleteSubject(c.get("user").id, parseId(c)));
      return c.json(null);
    })
    .post("/subjects/:id/topics", async (c) => {
      const { name } = await parseBody(c, newNameSchema);
      const result = await subjects.createTopic(c.get("user").id, parseId(c), name);
      if (result === "duplicate") throw new AppError("conflict", "This subject already has that topic.");
      orNotFound(result === "created");
      return c.json(null, 201);
    })
    .delete("/topics/:id", async (c) => {
      orNotFound(await subjects.deleteTopic(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
