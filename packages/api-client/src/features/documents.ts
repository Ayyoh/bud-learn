import { documentDetailSchema, documentListSchema, documentSchema } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const documents = ({ baseUrl, request }: Http) => ({
  listDocuments: (signal?: AbortSignal) => request("/api/documents", documentListSchema, { signal }),
  getDocument: (id: string, signal?: AbortSignal) => request(`/api/documents/${id}`, documentDetailSchema, { signal }),
  uploadDocument: (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request("/api/documents", documentSchema, { method: "POST", body });
  },
  /** Address of the original file. Opening it needs the student to be signed in. */
  documentFileUrl: (id: string) => `${baseUrl}/api/documents/${id}/file`,
  createStudyGuide: (id: string) => request(`/api/documents/${id}/guide`, noContent, { method: "POST" }),
  deleteDocument: (id: string) => request(`/api/documents/${id}`, noContent, { method: "DELETE" }),
});
