import { type Document, DOCUMENT_EXTENSIONS, type Source } from "@budlearn/contracts";
import type { Embedder } from "../../ai/embedder.ts";
import { AppError } from "../../core/errors.ts";
import type { FileStorage } from "../../infra/storage/storage.ts";
import type { NotificationService } from "../notifications/index.ts";
import { cleanName, contentTypes, detectFormat } from "./format.ts";
import type { DocumentRepository } from "./repository.ts";

const DOCUMENTS_PER_STUDENT = 100;
const PASSAGES_PER_SEARCH = 5;

export const storageKey = (userId: string, documentId: string) => `documents/${userId}/${documentId}`;

interface DocumentDependencies {
  documents: DocumentRepository;
  storage: FileStorage;
  embedder: Embedder;
  notifications: NotificationService;
}

export function createDocumentService({ documents, storage, embedder, notifications }: DocumentDependencies) {
  return {
    async upload(userId: string, file: File): Promise<Document> {
      const content = new Uint8Array(await file.arrayBuffer());
      const name = cleanName(file.name);
      const format = detectFormat(name, content);
      if (!format) {
        throw new AppError("bad_request", `This isn't a file BudLearn can read. Use ${DOCUMENT_EXTENSIONS.join(", ")}.`);
      }

      const id = crypto.randomUUID();
      const key = storageKey(userId, id);
      await storage.put(key, content, contentTypes[format]);
      let created = false;
      try {
        created = await documents.create(userId, { id, name, format, size: content.length }, DOCUMENTS_PER_STUDENT);
      } finally {
        if (!created) await storage.delete(key);
      }
      const document = created ? await documents.find(userId, id) : null;
      if (!document) {
        throw new AppError("conflict", `You can keep ${DOCUMENTS_PER_STUDENT} documents. Delete one first.`);
      }
      return document;
    },

    async download(userId: string, id: string) {
      const document = await documents.find(userId, id);
      const content = document && (await storage.get(storageKey(userId, id)));
      return content ? { name: document.name, format: document.format, content } : null;
    },

    async remove(userId: string, id: string): Promise<boolean> {
      if (!(await documents.find(userId, id))) return false;
      // The file goes first: if that fails, the document is still listed and can be deleted again.
      await storage.delete(storageKey(userId, id));
      await documents.delete(userId, id, (tx) => notifications.forget(tx, userId, id, "document", "guide"));
      return true;
    },

    /** Has a study guide written, unless one exists or is on its way. False when there is no such document. */
    async requestGuide(userId: string, id: string): Promise<boolean> {
      if (!(await documents.find(userId, id))) return false;
      await documents.requestGuide(userId, id, (tx) => notifications.forget(tx, userId, id, "guide"));
      return true;
    },

    /** Passages for a question, numbered from 1 for the tutor to cite. */
    async findSources(userId: string, question: string, documentId?: string): Promise<Source[]> {
      const embedding = await embedder.embedQuery(question);
      const passages = await documents.search(userId, embedding, { documentId, limit: PASSAGES_PER_SEARCH });
      return passages.map(({ content, ...passage }, index) => ({
        ...passage,
        number: index + 1,
        excerpt: content,
      }));
    },
  };
}

export type DocumentService = ReturnType<typeof createDocumentService>;
