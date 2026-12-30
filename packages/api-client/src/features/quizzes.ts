import {
  attemptDetailSchema,
  createdSchema,
  quizDetailSchema,
  quizListSchema,
  weakTopicListSchema,
  type CreateOwnQuiz,
  type CreateQuiz,
  type SubmitAttempt,
} from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const quizzes = ({ request }: Http) => ({
  listQuizzes: (signal?: AbortSignal) => request("/api/quizzes", quizListSchema, { signal }),
  getQuiz: (id: string, signal?: AbortSignal) => request(`/api/quizzes/${id}`, quizDetailSchema, { signal }),
  createQuiz: (quiz: CreateQuiz) => request("/api/quizzes", createdSchema, { method: "POST", body: quiz }),
  createOwnQuiz: (quiz: CreateOwnQuiz) => request("/api/quizzes/own", createdSchema, { method: "POST", body: quiz }),
  /** Writes a quiz again after it failed. */
  retryQuiz: (id: string) => request(`/api/quizzes/${id}/retry`, noContent, { method: "POST" }),
  deleteQuiz: (id: string) => request(`/api/quizzes/${id}`, noContent, { method: "DELETE" }),
  submitAttempt: (quizId: string, attempt: SubmitAttempt) =>
    request(`/api/quizzes/${quizId}/attempts`, attemptDetailSchema, { method: "POST", body: attempt }),
  getAttempt: (id: string, signal?: AbortSignal) => request(`/api/quiz-attempts/${id}`, attemptDetailSchema, { signal }),
  listWeakTopics: (signal?: AbortSignal) => request("/api/weak-topics", weakTopicListSchema, { signal }),
});
