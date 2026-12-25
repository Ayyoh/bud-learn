import { learnerProfileSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { parseBody } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { ProfileRepository } from "./repository.ts";

export function createProfileRoutes(profiles: ProfileRepository, signedIn: MiddlewareHandler<AuthenticatedEnv>) {
  return new Hono<AuthenticatedEnv>()
    .get("/profile", signedIn, async (c) => c.json(await profiles.get(c.get("user").id)))
    .put("/profile", signedIn, async (c) => {
      const profile = await parseBody(c, learnerProfileSchema);
      await profiles.save(c.get("user").id, profile);
      return c.json(profile);
    });
}
