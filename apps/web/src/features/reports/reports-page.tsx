import type { Report } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Choices } from "@/components/choices";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Unavailable } from "@/components/unavailable";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatMoment } from "@/lib/days";
import { isNotFound } from "@/lib/errors";
import { reasonLabels, reportsQuery } from "./queries";

interface ReportsPageProps {
  /** The window with someone's profile, from another feature. It is closed while `username` is null. */
  profile: (username: string | null, onClose: () => void) => ReactNode;
}

/** What students reported, for moderators. */
export function ReportsPage({ profile }: ReportsPageProps) {
  const [done, setDone] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const { data: reports, error, refetch } = useQuery({ ...reportsQuery(done), retry: false });
  if (isNotFound(error)) return <Unavailable title="This page isn't available">{null}</Unavailable>;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
      <p className="mt-2 mb-6 text-muted-foreground">What students told you about others. Only moderators see this page.</p>
      <Choices
        legend="Show"
        name="done"
        options={[
          { value: "open", label: "Open" },
          { value: "done", label: "Done" },
        ]}
        selected={[done ? "done" : "open"]}
        onChange={([chosen]) => setDone(chosen === "done")}
      />
      <div className="mt-6">
        {reports ? (
          reports.length > 0 ? (
            <ul className="space-y-3">
              {reports.map((report) => (
                <ReportCard key={report.id} report={report} onOpen={setOpened} />
              ))}
            </ul>
          ) : (
            <EmptyNote>{done ? "Nothing is done yet." : "Nothing to look at. That's good news."}</EmptyNote>
          )
        ) : error ? (
          <LoadError message="Couldn't load the reports." onRetry={() => void refetch()} />
        ) : (
          <Loading label="Loading reports…" />
        )}
      </div>
      {profile(opened, () => setOpened(null))}
    </>
  );
}

function ReportCard({ report: { id, about, from, reason, note, message, picture, done, createdAt }, onOpen }: { report: Report; onOpen: (username: string) => void }) {
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: () => api.setReportDone(id, !done),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reports"] }),
  });
  const person = ({ username, name }: Report["about"]) => (
    <button type="button" aria-haspopup="dialog" className="font-medium underline-offset-4 hover:underline" onClick={() => onOpen(username)}>
      {name} <span className="font-normal text-muted-foreground">@{username}</span>
    </button>
  );
  return (
    <li className="rounded-xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium">{reasonLabels[reason]}</p>
          <p className="mt-1">About {person(about)}</p>
          <p className="text-muted-foreground">
            From {person(from)} · {formatMoment(createdAt)}
          </p>
        </div>
        <Button size="sm" variant="outline" disabled={change.isPending} onClick={() => change.mutate()}>
          {done ? "Open again" : "Mark as done"}
        </Button>
      </div>
      {picture && (
        <a href={api.reportPictureUrl(id)} target="_blank" rel="noreferrer" className="mt-3 block w-fit">
          <img src={api.reportPictureUrl(id)} alt="The reported picture. Opens larger in a new tab." className="max-h-64 max-w-full rounded-lg border" />
        </a>
      )}
      {message && <blockquote className="mt-3 max-h-48 overflow-y-auto rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap wrap-anywhere">{message}</blockquote>}
      {note && <p className="mt-3 wrap-anywhere">“{note}”</p>}
      {change.isError && (
        <p role="alert" className="mt-2 text-destructive">
          Couldn't save. Try again.
        </p>
      )}
    </li>
  );
}
