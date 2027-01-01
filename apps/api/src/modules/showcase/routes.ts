import { audienceSchema, pinsSchema, privacySchema } from "@budlearn/contracts";
import { AppError } from "../../core/errors.ts";
import { parseBody, parseId, parseTimeZone } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { ShowcaseService } from "./service.ts";

export const createShowcaseRoutes = (showcases: ShowcaseService) =>
  createRouter()
    .get("/profile-card", async (c) => {
      const viewer = audienceSchema.safeParse(c.req.query("as"));
      if (!viewer.success) throw new AppError("bad_request", "Choose who is looking.");
      return c.json(await showcases.preview(c.get("user").id, viewer.data, parseTimeZone(c)));
    })
    .get("/people/:username", async (c) =>
      c.json(await showcases.visit(c.get("user").id, c.req.param("username").toLowerCase(), parseTimeZone(c))),
    )
    .get("/weekly-ranking", async (c) => c.json(await showcases.weeklyRanking(c.get("user").id, parseTimeZone(c))))
    .get("/groups/:id/ranking", async (c) =>
      c.json(await showcases.groupRanking(c.get("user").id, parseId(c), parseTimeZone(c))),
    )
    .get("/profile-privacy", async (c) => c.json(await showcases.privacy(c.get("user").id)))
    .put("/profile-privacy", async (c) => {
      const privacy = await parseBody(c, privacySchema);
      await showcases.savePrivacy(c.get("user").id, privacy);
      return c.json(privacy);
    })
    .put("/profile-pins", async (c) => {
      const { pins } = await parseBody(c, pinsSchema);
      await showcases.savePins(c.get("user").id, pins);
      return c.json({ pins });
    });
