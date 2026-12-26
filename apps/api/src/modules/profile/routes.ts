import { learnerProfileSchema } from "@budlearn/contracts";
import { parseBody } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { ProfileRepository } from "./repository.ts";

export function createProfileRoutes(profiles: ProfileRepository) {
  return createRouter()
    .get("/profile", async (c) => c.json(await profiles.get(c.get("user").id)))
    .put("/profile", async (c) => {
      const profile = await parseBody(c, learnerProfileSchema);
      await profiles.save(c.get("user").id, profile);
      return c.json(profile);
    });
}
