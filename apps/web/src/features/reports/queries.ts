import type { ReportReason } from "@budlearn/contracts";
import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const reasonLabels: Record<ReportReason, string> = {
  bullying: "Bullying or threats",
  spam: "Spam",
  inappropriate: "Inappropriate content",
  impersonation: "Pretends to be someone else",
  other: "Something else",
};

export const reportAccessQuery = queryOptions({
  queryKey: ["reports", "access"],
  queryFn: ({ signal }) => api.getReportAccess(signal),
});

export const reportsQuery = (done: boolean) =>
  queryOptions({
    queryKey: ["reports", "list", done],
    queryFn: ({ signal }) => api.listReports(done, signal),
  });
