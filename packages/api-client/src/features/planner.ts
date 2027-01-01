import { calendarSchema, createdSchema, type CreateSchedule, type TaskInput } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const planner = ({ request }: Http) => ({
  /** Schedules, steps and notes between two days, both included. */
  getCalendar: (range: { from: string; to: string; timeZone: string }, signal?: AbortSignal) =>
    request(`/api/calendar?${new URLSearchParams(range)}`, calendarSchema, { signal }),
  createSchedule: (schedule: CreateSchedule) =>
    request("/api/schedules", createdSchema, { method: "POST", body: schedule }),
  /** Has AI plan the rest of a schedule again, from the latest results. */
  replanSchedule: (id: string, timeZone: string) =>
    request(`/api/schedules/${id}/replan`, createdSchema, { method: "POST", body: { timeZone } }),
  deleteSchedule: (id: string) => request(`/api/schedules/${id}`, noContent, { method: "DELETE" }),
  addTask: (scheduleId: string, task: TaskInput) =>
    request(`/api/schedules/${scheduleId}/tasks`, createdSchema, { method: "POST", body: task }),
  editTask: (id: string, task: TaskInput) =>
    request(`/api/study-tasks/${id}`, createdSchema, { method: "PUT", body: task }),
  setTaskDone: (id: string, done: boolean, timeZone: string) =>
    request(`/api/study-tasks/${id}`, noContent, { method: "PATCH", body: { done, timeZone } }),
  deleteTask: (id: string) => request(`/api/study-tasks/${id}`, noContent, { method: "DELETE" }),
});
