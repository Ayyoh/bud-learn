import { setUsernameSchema } from "@budlearn/contracts";
import { parseBody } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { PeopleService } from "./service.ts";

export const createPeopleRoutes = (people: PeopleService) =>
  createRouter().put("/username", async (c) => {
    const { username } = await parseBody(c, setUsernameSchema);
    await people.setUsername(c.get("user").id, username);
    return c.json({ username });
  });
