import { parseTimeZone } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { ProgressService } from "./service.ts";

export const createProgressRoutes = (progress: ProgressService) =>
  createRouter().get("/progress", async (c) => c.json(await progress.find(c.get("user").id, parseTimeZone(c))));
