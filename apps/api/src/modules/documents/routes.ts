import { AppError } from "../../core/errors.ts";
import { orNotFound, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import { contentTypes } from "./format.ts";
import type { DocumentRepository } from "./repository.ts";
import type { DocumentService } from "./service.ts";

export function createDocumentRoutes(
  service: DocumentService,
  documents: DocumentRepository,
) {
  return createRouter()
    .get("/documents", async (c) => c.json(await documents.list(c.get("user").id)))
    .post("/documents", async (c) => {
      const form = await c.req.formData().catch(() => {
        throw new AppError("bad_request", "The upload isn't valid.");
      });
      const file = form.get("file");
      if (!(file instanceof File)) throw new AppError("bad_request", "Choose a file to upload.");
      if (file.size === 0) throw new AppError("bad_request", "This file is empty.");

      return c.json(await service.upload(c.get("user").id, file), 201);
    })
    .get("/documents/:id", async (c) => {
      return c.json(orNotFound(await documents.find(c.get("user").id, parseId(c))));
    })
    .get("/documents/:id/file", async (c) => {
      const { name, format, content } = orNotFound(await service.download(c.get("user").id, parseId(c)));
      const disposition = format === "docx" ? "attachment" : "inline";
      return c.body(content, 200, {
        "Content-Type": contentTypes[format],
        "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, encodeURIComponent)}`,
        "Cache-Control": "private, no-store",
      });
    })
    .post("/documents/:id/guide", async (c) => {
      const [userId, id] = [c.get("user").id, parseId(c)];
      orNotFound(await documents.find(userId, id));
      await documents.requestGuide(userId, id);
      return c.json(null, 202);
    })
    .delete("/documents/:id", async (c) => {
      orNotFound(await service.remove(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
