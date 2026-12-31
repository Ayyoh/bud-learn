import type { Context } from "hono";
import { orNotFound } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { FriendService } from "./service.ts";

const usernameIn = (c: Context) => orNotFound(c.req.param("username")).toLowerCase();

export const createFriendRoutes = (friends: FriendService) =>
  createRouter()
    .get("/friends", async (c) => c.json(await friends.list(c.get("user").id)))
    .get("/people", async (c) => c.json(await friends.search(c.get("user").id, c.req.query("search") ?? "")))
    .get("/friend-suggestions", async (c) => c.json(await friends.suggest(c.get("user").id, c.req.query("keep")?.split(",") ?? [])))
    .put("/friends/:username", async (c) => {
      await friends.befriend(c.get("user").id, usernameIn(c));
      return c.json(null);
    })
    .delete("/friends/:username", async (c) => {
      await friends.unfriend(c.get("user").id, usernameIn(c));
      return c.json(null);
    })
    .put("/blocks/:username", async (c) => {
      await friends.block(c.get("user").id, usernameIn(c));
      return c.json(null);
    })
    .delete("/blocks/:username", async (c) => {
      await friends.unblock(c.get("user").id, usernameIn(c));
      return c.json(null);
    });
