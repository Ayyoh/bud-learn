import { createGroupSchema, groupMembersSchema, groupNameSchema } from "@budlearn/contracts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { GroupService } from "./service.ts";

export const createGroupRoutes = (groups: GroupService) =>
  createRouter()
    .post("/groups", async (c) => c.json({ id: await groups.create(c.get("user").id, await parseBody(c, createGroupSchema)) }, 201))
    .get("/groups/:id", async (c) => c.json(await groups.open(c.get("user").id, parseId(c))))
    .put("/groups/:id", async (c) => {
      const { name } = await parseBody(c, groupNameSchema);
      await groups.rename(c.get("user").id, parseId(c), name);
      return c.json(null);
    })
    .post("/groups/:id/members", async (c) => {
      const { usernames } = await parseBody(c, groupMembersSchema);
      await groups.add(c.get("user").id, parseId(c), usernames);
      return c.json(null, 201);
    })
    .delete("/groups/:id/members/:username", async (c) => {
      await groups.remove(c.get("user").id, parseId(c), orNotFound(c.req.param("username")).toLowerCase());
      return c.json(null);
    });
