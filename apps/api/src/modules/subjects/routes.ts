import { newNameSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { errorResponse } from "../../http/errors.ts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { SubjectRepository } from "./repository.ts";

export function createSubjectRoutes(subjects: SubjectRepository, signedIn: MiddlewareHandler<AuthenticatedEnv>) {
  return new Hono<AuthenticatedEnv>()
    .get("/subjects", signedIn, async (c) => c.json(await subjects.list(c.get("user").id)))
    .post("/subjects", signedIn, async (c) => {
      const { name } = await parseBody(c, newNameSchema);
      const created = await subjects.createSubject(c.get("user").id, name);
      return created ? c.json(null, 201) : errorResponse(c, 409, "conflict", "You already have that subject.");
    })
    .delete("/subjects/:id", signedIn, async (c) => {
      orNotFound(await subjects.deleteSubject(c.get("user").id, parseId(c)));
      return c.json(null);
    })
    .post("/subjects/:id/topics", signedIn, async (c) => {
      const { name } = await parseBody(c, newNameSchema);
      const result = await subjects.createTopic(c.get("user").id, parseId(c), name);
      if (result === "duplicate") return errorResponse(c, 409, "conflict", "This subject already has that topic.");
      orNotFound(result === "created");
      return c.json(null, 201);
    })
    .delete("/topics/:id", signedIn, async (c) => {
      orNotFound(await subjects.deleteTopic(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
