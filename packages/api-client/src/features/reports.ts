import { reportAccessSchema, reportListSchema, type SendReport } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const reports = ({ baseUrl, request }: Http) => ({
  sendReport: (report: SendReport) => request("/api/reports", noContent, { method: "POST", body: report }),
  /** Whether the student is a moderator. Everything below is only for those. */
  getReportAccess: (signal?: AbortSignal) => request("/api/report-access", reportAccessSchema, { signal }),
  listReports: (done: boolean, signal?: AbortSignal) => request(`/api/reports?done=${done}`, reportListSchema, { signal }),
  /** A copy of the picture that was reported. */
  reportPictureUrl: (id: string) => `${baseUrl}/api/reports/${id}/picture`,
  setReportDone: (id: string, done: boolean) => request(`/api/reports/${id}`, noContent, { method: "PUT", body: { done } }),
});
