import { DOCUMENT_EXTENSIONS } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { errorResponse } from "../../http/errors.ts";
import { orNotFound, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import { contentTypes } from "./format.ts";
import type { DocumentRepository } from "./repository.ts";
import { DOCUMENTS_PER_STUDENT, type DocumentService } from "./service.ts";

export function createDocumentRoutes(
  service: DocumentService,
  documents: DocumentRepository,
  signedIn: MiddlewareHandler<AuthenticatedEnv>,
) {
  return new Hono<AuthenticatedEnv>()
    .get("/documents", signedIn, async (c) => c.json(await documents.list(c.get("user").id)))
    .post("/documents", signedIn, async (c) => {
      const form = await c.req.formData().catch(() => {
        throw new HTTPException(400, { message: "The upload isn't valid." });
      });
      const file = form.get("file");
      if (!(file instanceof File)) throw new HTTPException(400, { message: "Choose a file to upload." });
      if (file.size === 0) throw new HTTPException(400, { message: "This file is empty." });

      const result = await service.upload(c.get("user").id, file);
      if ("document" in result) return c.json(result.document, 201);
      return result.problem === "unsupported"
        ? errorResponse(c, 400, "bad_request", `This isn't a file BudLearn can read. Use ${DOCUMENT_EXTENSIONS.join(", ")}.`)
        : errorResponse(c, 409, "conflict", `You can keep ${DOCUMENTS_PER_STUDENT} documents. Delete one first.`);
    })
    .get("/documents/:id", signedIn, async (c) => {
      return c.json(orNotFound(await documents.find(c.get("user").id, parseId(c))));
    })
    .get("/documents/:id/file", signedIn, async (c) => {
      const { name, format, content } = orNotFound(await service.download(c.get("user").id, parseId(c)));
      const disposition = format === "docx" ? "attachment" : "inline";
      return c.body(content, 200, {
        "Content-Type": contentTypes[format],
        "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, encodeURIComponent)}`,
        "Cache-Control": "private, no-store",
      });
    })
    .post("/documents/:id/guide", signedIn, async (c) => {
      const [userId, id] = [c.get("user").id, parseId(c)];
      orNotFound(await documents.find(userId, id));
      await documents.requestGuide(userId, id);
      return c.json(null, 202);
    })
    .delete("/documents/:id", signedIn, async (c) => {
      orNotFound(await service.remove(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
