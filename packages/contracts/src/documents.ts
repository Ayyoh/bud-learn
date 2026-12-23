import { z } from "zod";
import { idSchema } from "./ids.ts";

export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
export const DOCUMENT_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg"] as const;

export const documentSchema = z.object({
  id: idSchema,
  name: z.string(),
  size: z.number().int(),
  status: z.enum(["processing", "ready", "failed"]),
  /** Why processing failed, in words a student can act on. */
  error: z.string().nullable(),
  /** Null for formats without fixed pages. */
  pageCount: z.number().int().nullable(),
  createdAt: z.iso.datetime(),
});
export const documentListSchema = z.array(documentSchema);

export const documentDetailSchema = documentSchema.extend({
  guide: z.object({
    status: z.enum(["none", "processing", "ready", "failed"]),
    content: z.string(),
    /** Set when the document was too long to cover in full. */
    coverage: z.string().nullable(),
    error: z.string().nullable(),
  }),
});

/** A passage the tutor cited. `number` is what appears in the answer, such as [2]. */
export const sourceSchema = z.object({
  number: z.number().int().positive(),
  documentId: idSchema,
  documentName: z.string(),
  page: z.number().int().nullable(),
  excerpt: z.string(),
});
export const sourceListSchema = z.array(sourceSchema);

export type Document = z.infer<typeof documentSchema>;
export type DocumentDetail = z.infer<typeof documentDetailSchema>;
export type Source = z.infer<typeof sourceSchema>;
