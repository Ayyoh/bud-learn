import { parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { NotificationService } from "./service.ts";

export const createNotificationRoutes = (notifications: NotificationService) =>
  createRouter()
    .get("/notifications", async (c) => c.json(await notifications.list(c.get("user").id)))
    .post("/notifications/read", async (c) => {
      await notifications.markRead(c.get("user").id);
      return c.json(null);
    })
    .post("/notifications/:id/read", async (c) => {
      await notifications.markRead(c.get("user").id, parseId(c));
      return c.json(null);
    });
