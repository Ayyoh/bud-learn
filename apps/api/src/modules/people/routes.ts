import { listedSchema, setUsernameSchema, showOnlineSchema, showSeenSchema, takesRequestsSchema } from "@budlearn/contracts";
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
    })
    .put("/username/online", async (c) => {
      const { showOnline } = await parseBody(c, showOnlineSchema);
      await people.setShowOnline(c.get("user").id, showOnline);
      return c.json({ showOnline });
    })
    .put("/username/seen", async (c) => {
      const { showSeen } = await parseBody(c, showSeenSchema);
      await people.setShowSeen(c.get("user").id, showSeen);
      return c.json({ showSeen });
    })
    .put("/username/requests", async (c) => {
      const { takesRequests } = await parseBody(c, takesRequestsSchema);
      await people.setTakesRequests(c.get("user").id, takesRequests);
      return c.json({ takesRequests });
    })
    .put("/presence", async (c) => {
      await people.sayOnline(c.get("user").id);
      return c.json(null);
    });
