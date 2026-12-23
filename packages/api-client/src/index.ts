import {
  apiErrorSchema,
  attemptDetailSchema,
  conversationDetailSchema,
  conversationListSchema,
  createdSchema,
  currentUserSchema,
  deckDetailSchema,
  deckListSchema,
  documentDetailSchema,
  documentListSchema,
  documentSchema,
  drawingDetailSchema,
  drawingListSchema,
  drawingSchema,
  flashcardListSchema,
  flashcardSchema,
  learnerProfileSchema,
  planSchema,
  progressSchema,
  quizDetailSchema,
  quizListSchema,
  statisticsSchema,
  subjectListSchema,
  weakTopicListSchema,
  type ApiErrorCode,
  type CardInput,
  type CreateDeck,
  type CreateOwnDeck,
  type CreateOwnQuiz,
  type CreateQuiz,
  type CurrentUser,
  type LearnerProfile,
  type MakePlan,
  type Review,
  type SaveDrawing,
  type SubmitAttempt,
} from "@budlearn/contracts";
import { z } from "zod";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | "unknown";

  constructor(status: number, code: ApiErrorCode | "unknown", message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiClientOptions {
  /** Origin of the API. Empty for a browser app served from the same origin. */
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal | undefined;
}

const noContent = z.null();

export function createApiClient({ baseUrl = "", fetch = globalThis.fetch.bind(globalThis) }: ApiClientOptions = {}) {
  async function request<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}): Promise<T> {
    const { method = "GET", body, signal } = options;
    const isForm = body instanceof FormData;
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      credentials: "include",
      headers: { Accept: "application/json", ...(body !== undefined && !isForm && { "Content-Type": "application/json" }) },
      body: isForm ? body : body === undefined ? null : JSON.stringify(body),
      signal: signal ?? null,
    });
    const result: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(result);
      throw parsed.success
        ? new ApiError(response.status, parsed.data.error.code, parsed.data.error.message)
        : new ApiError(response.status, "unknown", "The server couldn't complete the request.");
    }
    return schema.parse(result);
  }

  return {
    /** The signed-in student, or null when nobody is signed in. */
    async getCurrentUser(signal?: AbortSignal): Promise<CurrentUser | null> {
      try {
        return await request("/api/me", currentUserSchema, { signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },

    getProfile: (signal?: AbortSignal) => request("/api/profile", learnerProfileSchema, { signal }),
    saveProfile: (profile: LearnerProfile) =>
      request("/api/profile", learnerProfileSchema, { method: "PUT", body: profile }),

    getStatistics: (signal?: AbortSignal) => request("/api/statistics", statisticsSchema, { signal }),

    /** Days follow the given time zone, such as Asia/Manila. */
    getProgress: (timeZone: string, signal?: AbortSignal) =>
      request(`/api/progress?${new URLSearchParams({ timeZone })}`, progressSchema, { signal }),

    /** The study plan, or null before the first one is made. */
    getPlan: (timeZone: string, signal?: AbortSignal) =>
      request(`/api/plan?${new URLSearchParams({ timeZone })}`, planSchema.nullable(), { signal }),
    /** Plans the coming week, replacing whatever is unfinished. */
    makePlan: (plan: MakePlan) => request("/api/plan", planSchema, { method: "PUT", body: plan }),
    setTaskDone: (id: string, done: boolean) =>
      request(`/api/plan/tasks/${id}`, noContent, { method: "PATCH", body: { done } }),

    listSubjects: (signal?: AbortSignal) => request("/api/subjects", subjectListSchema, { signal }),
    createSubject: (name: string) => request("/api/subjects", noContent, { method: "POST", body: { name } }),
    deleteSubject: (id: string) => request(`/api/subjects/${id}`, noContent, { method: "DELETE" }),
    createTopic: (subjectId: string, name: string) =>
      request(`/api/subjects/${subjectId}/topics`, noContent, { method: "POST", body: { name } }),
    deleteTopic: (id: string) => request(`/api/topics/${id}`, noContent, { method: "DELETE" }),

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

    listDecks: (signal?: AbortSignal) => request("/api/decks", deckListSchema, { signal }),
    getDeck: (id: string, signal?: AbortSignal) => request(`/api/decks/${id}`, deckDetailSchema, { signal }),
    createDeck: (deck: CreateDeck) => request("/api/decks", createdSchema, { method: "POST", body: deck }),
    createOwnDeck: (deck: CreateOwnDeck) => request("/api/decks/own", createdSchema, { method: "POST", body: deck }),
    /** Writes a deck again after it failed. */
    retryDeck: (id: string) => request(`/api/decks/${id}/retry`, noContent, { method: "POST" }),
    deleteDeck: (id: string) => request(`/api/decks/${id}`, noContent, { method: "DELETE" }),
    /** The cards most worth reviewing now, from every deck. */
    listDueFlashcards: (signal?: AbortSignal) => request("/api/due-flashcards", flashcardListSchema, { signal }),
    addFlashcard: (deckId: string, card: CardInput) =>
      request(`/api/decks/${deckId}/cards`, flashcardSchema, { method: "POST", body: card }),
    editFlashcard: (id: string, card: CardInput) =>
      request(`/api/flashcards/${id}`, flashcardSchema, { method: "PUT", body: card }),
    reviewFlashcard: (id: string, review: Review) =>
      request(`/api/flashcards/${id}/reviews`, flashcardSchema, { method: "POST", body: review }),
    deleteFlashcard: (id: string) => request(`/api/flashcards/${id}`, noContent, { method: "DELETE" }),

    listDrawings: (signal?: AbortSignal) => request("/api/drawings", drawingListSchema, { signal }),
    getDrawing: (id: string, signal?: AbortSignal) => request(`/api/drawings/${id}`, drawingDetailSchema, { signal }),
    saveDrawing: (id: string, drawing: SaveDrawing) =>
      request(`/api/drawings/${id}`, drawingSchema, { method: "PUT", body: drawing }),
    renameDrawing: (id: string, name: string) =>
      request(`/api/drawings/${id}`, noContent, { method: "PATCH", body: { name } }),
    deleteDrawing: (id: string) => request(`/api/drawings/${id}`, noContent, { method: "DELETE" }),

    listConversations: (signal?: AbortSignal) => request("/api/conversations", conversationListSchema, { signal }),
    getConversation: (id: string, signal?: AbortSignal) =>
      request(`/api/conversations/${id}`, conversationDetailSchema, { signal }),
    /** The conversation on a document's page, or null before the student asks anything. */
    getDocumentConversation: (documentId: string, signal?: AbortSignal) =>
      request(`/api/documents/${documentId}/conversation`, conversationDetailSchema.nullable(), { signal }),
    deleteConversation: (id: string) => request(`/api/conversations/${id}`, noContent, { method: "DELETE" }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
