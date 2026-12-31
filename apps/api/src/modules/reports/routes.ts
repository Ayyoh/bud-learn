import { closeReportSchema, sendReportSchema } from "@budlearn/contracts";
import { parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { ReportService } from "./service.ts";

export const createReportRoutes = (reports: ReportService) =>
  createRouter()
    .get("/report-access", async (c) => c.json(await reports.access(c.get("user").id)))
    .get("/reports", async (c) => c.json(await reports.list(c.get("user").id, c.req.query("done") === "true")))
    .post("/reports", async (c) => {
      await reports.send(c.get("user").id, await parseBody(c, sendReportSchema));
      return c.json(null, 201);
    })
    .put("/reports/:id", async (c) => {
      const { done } = await parseBody(c, closeReportSchema);
      await reports.setDone(c.get("user").id, parseId(c), done);
      return c.json(null);
    });
