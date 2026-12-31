import { DOCUMENT_MAX_BYTES } from "@budlearn/contracts";
import type { Platform } from "../../core/feature.ts";
import type { NotificationsFeature } from "../notifications/index.ts";
import { createImageReader } from "./image.ts";
import { createDocumentProcessor } from "./processor.ts";
import { createDocumentRepository } from "./repository.ts";
import { createDocumentRoutes } from "./routes.ts";
import { createDocumentService } from "./service.ts";

export { createImageReader, type ImageReader } from "./image.ts";
export type { DocumentRepository, Passage } from "./repository.ts";
export type { DocumentService } from "./service.ts";

/** Room for the form fields wrapped around the file. */
const MAX_UPLOAD_BYTES = DOCUMENT_MAX_BYTES + 64 * 1024;

export function createDocumentsFeature(
  { db, models, embedder, storage }: Platform,
  { notifications }: { notifications: NotificationsFeature },
) {
  const repository = createDocumentRepository(db);
  const service = createDocumentService({ documents: repository, storage, embedder, notifications: notifications.service });
  const processor = createDocumentProcessor({
    documents: repository,
    storage,
    embedder,
    summaryModel: models.summary,
    readImage: createImageReader(models.vision),
    notifications: notifications.service,
  });
  return {
    repository,
    service,
    routes: createDocumentRoutes(service, repository),
    bodyLimit: { bytes: MAX_UPLOAD_BYTES, message: `Files can be up to ${DOCUMENT_MAX_BYTES / 1024 / 1024} MB.` },
    processors: [{ name: "documents", ...processor }],
  };
}

export type DocumentsFeature = ReturnType<typeof createDocumentsFeature>;
