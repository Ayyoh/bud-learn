import { drawingDetailSchema, drawingListSchema, drawingSchema, type SaveDrawing } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const drawings = ({ request }: Http) => ({
  listDrawings: (signal?: AbortSignal) => request("/api/drawings", drawingListSchema, { signal }),
  getDrawing: (id: string, signal?: AbortSignal) => request(`/api/drawings/${id}`, drawingDetailSchema, { signal }),
  saveDrawing: (id: string, drawing: SaveDrawing) =>
    request(`/api/drawings/${id}`, drawingSchema, { method: "PUT", body: drawing }),
  renameDrawing: (id: string, name: string) =>
    request(`/api/drawings/${id}`, noContent, { method: "PATCH", body: { name } }),
  deleteDrawing: (id: string) => request(`/api/drawings/${id}`, noContent, { method: "DELETE" }),
});
