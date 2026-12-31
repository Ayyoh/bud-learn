import { type Audience, audienceSchema, audiences, type Privacy } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { NativeSelect } from "@/components/native-select";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { showWindow } from "@/lib/windows";
import { privacyQuery } from "./queries";

const audienceNames: Record<Audience, string> = { everyone: "Everyone", friends: "Friends", me: "Only me" };

const parts: { key: keyof Privacy; label: string; hint: string }[] = [
  { key: "level", label: "Level and XP", hint: "Also how far Bud has grown" },
  { key: "streak", label: "Streak and activity", hint: "The days you studied" },
  { key: "achievements", label: "Achievements", hint: "Those you pinned, and how many you have" },
  { key: "subjects", label: "Best subjects", hint: "How well you know them" },
  { key: "results", label: "Quizzes and flashcards", hint: "Your scores and totals" },
  { key: "battles", label: "Battle record", hint: "Friends' profiles show how you did against them, unless this is Only me. Opponents always see your rank" },
  { key: "coins", label: "Coins", hint: "How many you have" },
];

const allFor = (audience: Audience): Privacy => ({
  level: audience,
  streak: audience,
  achievements: audience,
  subjects: audience,
  results: audience,
  battles: audience,
  coins: audience,
});
const presets: { label: string; audience: Audience }[] = [
  { label: "Public", audience: "everyone" },
  { label: "Friends only", audience: "friends" },
  { label: "Private", audience: "me" },
];

/** Who sees which part of the student's profile. Every choice is saved right away. */
export function PrivacyForm() {
  const privacy = useQuery(privacyQuery);
  if (privacy.data) return <Choices privacy={privacy.data} />;
  if (privacy.isError) return <LoadError message="Couldn't load this." onRetry={() => void privacy.refetch()} />;
  return <Loading label="Loading…" />;
}

function Choices({ privacy }: { privacy: Privacy }) {
  const queryClient = useQueryClient();
  const { queryKey } = privacyQuery;
  const save = useMutation({
    mutationFn: api.savePrivacy,
    // One after another, so the last choice is the one that stays.
    scope: { id: "privacy" },
    onMutate: (next) => queryClient.setQueryData(queryKey, next),
    onError: () => queryClient.invalidateQueries({ queryKey }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["profile-card"] }),
  });
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Everyone means anyone signed in to BudLearn. Your name, username, avatar, border, banner and Bud always show. Your email, documents,
        chats and weak topics never do.
      </p>
      <div role="group" aria-label="Set everything at once" className="mt-4 flex flex-wrap gap-2">
        {presets.map(({ label, audience }) => (
          <Button
            key={audience}
            size="sm"
            variant="outline"
            aria-pressed={parts.every(({ key }) => privacy[key] === audience)}
            className="aria-pressed:border-foreground aria-pressed:bg-accent"
            onClick={() => save.mutate(allFor(audience))}
          >
            {label}
          </Button>
        ))}
      </div>
      <ul className="mt-4 divide-y rounded-xl border bg-card">
        {parts.map(({ key, label, hint }) => (
          <li key={key} className="flex items-center justify-between gap-3 px-4 py-3">
            <label htmlFor={`privacy-${key}`} className="min-w-0">
              <span className="block text-sm font-medium">{label}</span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </label>
            <NativeSelect
              id={`privacy-${key}`}
              value={privacy[key]}
              onChange={(event) => save.mutate({ ...privacy, [key]: audienceSchema.parse(event.target.value) })}
            >
              {audiences.map((audience) => (
                <option key={audience} value={audience}>
                  {audienceNames[audience]}
                </option>
              ))}
            </NativeSelect>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <Link
          to="."
          search={showWindow("profile", "friends")}
          replace
          resetScroll={false}
          className="underline underline-offset-4 hover:text-foreground"
        >
          See your profile as a friend would
        </Link>
        <p role="status">
          {save.isPending ? "Saving…" : save.isError ? <span className="text-destructive">Couldn't save. Try again.</span> : save.isSuccess && "Saved"}
        </p>
      </div>
    </>
  );
}
