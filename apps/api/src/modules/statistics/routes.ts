import { createRouter } from "../../http/router.ts";
import type { StatisticsRepository } from "./repository.ts";

export function createStatisticsRoutes(statistics: StatisticsRepository) {
  return createRouter().get("/statistics", async (c) =>
    c.json(await statistics.find(c.get("user").id)),
  );
}
