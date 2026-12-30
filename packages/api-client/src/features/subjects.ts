import { subjectListSchema } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const subjects = ({ request }: Http) => ({
  listSubjects: (signal?: AbortSignal) => request("/api/subjects", subjectListSchema, { signal }),
  createSubject: (name: string) => request("/api/subjects", noContent, { method: "POST", body: { name } }),
  deleteSubject: (id: string) => request(`/api/subjects/${id}`, noContent, { method: "DELETE" }),
  createTopic: (subjectId: string, name: string) =>
    request(`/api/subjects/${subjectId}/topics`, noContent, { method: "POST", body: { name } }),
  deleteTopic: (id: string) => request(`/api/topics/${id}`, noContent, { method: "DELETE" }),
});
