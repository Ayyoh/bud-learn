import {
  type Achievement,
  type AchievementKey,
  achievements,
  battleSubjects,
  type Milestone,
  type Notification,
  type PersonNews,
  rankOf,
  type WorkNews,
} from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import { FileText, Layers, ListChecks, type LucideIcon, Star, Swords } from "lucide-react";
import { type ReactNode, use } from "react";
import { Button } from "@/components/ui/button";
import { ChallengeContext } from "@/features/friends";
import { Avatar, RankEmblem } from "@/features/look";
import { AchievementBadge } from "@/features/rewards";
import { formatMoment } from "@/lib/days";
import { cn } from "@/lib/utils";

const row = "flex items-start gap-3 px-4 py-3 text-sm";
const link = cn(row, "outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset");

interface RowProps<T extends Notification> {
  notification: T;
  /** Closes the list, because the student goes where this leads. */
  onOpen: () => void;
}

/** One notification, which leads to what it is about. */
export function NotificationRow({ notification, onOpen }: RowProps<Notification>) {
  switch (notification.kind) {
    case "friend_request":
    case "friend_accepted":
    case "set_shared":
    case "challenge_missed":
    case "group_added":
      return <PersonRow notification={notification} onOpen={onOpen} />;
    case "level_up":
    case "rank_up":
    case "achievement":
      return <MilestoneRow notification={notification} onOpen={onOpen} />;
    default:
      return <WorkRow notification={notification} onOpen={onOpen} />;
  }
}

function PersonRow({ notification, onOpen }: RowProps<PersonNews>) {
  const challenge = use(ChallengeContext);
  const { kind, person, detail } = notification;
  const picture = <Avatar name={person.name} border={person.border} picture={person.avatar} />;
  const name = <span className="font-medium">{person.name}</span>;
  if (kind === "challenge_missed") {
    const subject = battleSubjects.find(({ key }) => key === detail)?.name;
    return (
      <div className={row}>
        <Content notification={notification} picture={picture}>
          {name} challenged you to a battle{subject && ` in ${subject}`}
        </Content>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0"
          aria-label={`Challenge ${person.name} back`}
          onClick={() => {
            onOpen();
            challenge(person.username);
          }}
        >
          <Swords aria-hidden />
          Battle
        </Button>
      </div>
    );
  }
  if (kind === "friend_accepted") {
    return (
      <Link to="/people/$username" params={{ username: person.username }} className={link} onClick={onOpen}>
        <Content notification={notification} picture={picture}>
          {name} accepted your friend request
        </Content>
      </Link>
    );
  }
  if (kind === "group_added") {
    return (
      <Link to="/messages" className={link} onClick={onOpen}>
        <Content notification={notification} picture={picture}>
          {name} added you to the group “{detail}”
        </Content>
      </Link>
    );
  }
  return (
    <Link to="/friends" {...(kind === "set_shared" && { hash: "shared" })} className={link} onClick={onOpen}>
      <Content notification={notification} picture={picture}>
        {name} {kind === "set_shared" ? `shared “${detail}” with you` : "wants to be your friend"}
      </Content>
    </Link>
  );
}

const work: Record<WorkNews["kind"], { icon: LucideIcon; to: "/quizzes/$id" | "/flashcards/$id" | "/documents/$id"; text: (title: ReactNode) => ReactNode }> = {
  quiz_ready: { icon: ListChecks, to: "/quizzes/$id", text: (title) => <>Your quiz {title} is ready</> },
  quiz_failed: { icon: ListChecks, to: "/quizzes/$id", text: (title) => <>Your quiz {title} couldn't be written</> },
  deck_ready: { icon: Layers, to: "/flashcards/$id", text: (title) => <>Your flashcards {title} are ready</> },
  deck_failed: { icon: Layers, to: "/flashcards/$id", text: (title) => <>Your flashcards {title} couldn't be written</> },
  document_ready: { icon: FileText, to: "/documents/$id", text: (title) => <>Your document {title} is ready</> },
  document_failed: { icon: FileText, to: "/documents/$id", text: (title) => <>Your document {title} couldn't be read</> },
  guide_ready: { icon: FileText, to: "/documents/$id", text: (title) => <>The study guide for {title} is ready</> },
  guide_failed: { icon: FileText, to: "/documents/$id", text: (title) => <>The study guide for {title} couldn't be written</> },
};

function WorkRow({ notification, onOpen }: RowProps<WorkNews>) {
  const { icon: Icon, to, text } = work[notification.kind];
  const failed = notification.kind.endsWith("_failed");
  return (
    <Link to={to} params={{ id: notification.targetId }} className={link} onClick={onOpen}>
      <Content
        notification={notification}
        picture={
          <Sign className={failed ? "bg-destructive/10 text-destructive" : "bg-muted text-foreground"}>
            <Icon aria-hidden className="size-4" />
          </Sign>
        }
      >
        {text(<span className="font-medium">“{notification.detail}”</span>)}
      </Content>
    </Link>
  );
}

const achievementOf = (key: string): Achievement | undefined => achievements.find((achievement) => achievement.key === (key as AchievementKey));

function MilestoneRow({ notification, onOpen }: RowProps<Milestone>) {
  const { kind, detail } = notification;
  if (kind === "rank_up") {
    const mmr = Number(detail);
    return (
      <Link to="/battles" className={link} onClick={onOpen}>
        <Content notification={notification} picture={<RankEmblem mmr={mmr} className="size-8" />}>
          Rank up! You reached <span className="font-medium">{rankOf(mmr).name}</span>
        </Content>
      </Link>
    );
  }
  if (kind === "level_up") {
    return (
      <Link to="/rewards" className={link} onClick={onOpen}>
        <Content
          notification={notification}
          picture={
            <Sign className="bg-xp/12 text-xp">
              <Star aria-hidden className="size-4" />
            </Sign>
          }
        >
          Level up! You reached <span className="font-medium">level {detail}</span>
        </Content>
      </Link>
    );
  }
  const achievement = achievementOf(detail);
  if (!achievement) return null;
  return (
    <Link to="/achievements" className={link} onClick={onOpen}>
      <Content notification={notification} picture={<AchievementBadge metric={achievement.metric} unlocked className="size-8 [&_svg]:size-4" />}>
        Achievement unlocked: <span className="font-medium">{achievement.title}</span>
      </Content>
    </Link>
  );
}

const Sign = ({ className, children }: { className: string; children: ReactNode }) => (
  <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", className)}>{children}</span>
);

function Content({ notification: { createdAt, read }, picture, children }: { notification: Notification; picture: ReactNode; children: ReactNode }) {
  return (
    <>
      {picture}
      <span className="min-w-0 flex-1">
        <span className="block wrap-anywhere">{children}</span>
        <span className="block text-xs text-muted-foreground">{formatMoment(createdAt)}</span>
      </span>
      {!read && (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary">
          <span className="sr-only">New</span>
        </span>
      )}
    </>
  );
}
