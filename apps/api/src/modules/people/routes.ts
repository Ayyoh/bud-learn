import { listedSchema, setUsernameSchema } from "@budlearn/contracts";
import { parseBody } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { PeopleService } from "./service.ts";

export const createPeopleRoutes = (people: PeopleService) =>
  createRouter()
    .put("/username", async (c) => {
      const { username } = await parseBody(c, setUsernameSchema);
      await people.setUsername(c.get("user").id, username);
      return c.json({ username });
    })
    .put("/username/listed", async (c) => {
      const { listed } = await parseBody(c, listedSchema);
      await people.setListed(c.get("user").id, listed);
      return c.json({ listed });
    });
