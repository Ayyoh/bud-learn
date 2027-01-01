import { achievements, type SentExtra } from "@budlearn/contracts";
import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { Markdown } from "@/components/markdown/markdown";
import { Button } from "@/components/ui/button";
import { AchievementBadge } from "@/features/rewards";
import { cn } from "@/lib/utils";

/** An answer longer than this starts folded. */
const LONG = 400;

/** An answer of the tutor or an achievement that was shared. */
export function ExtraCard({ extra, className }: { extra: SentExtra; className?: string }) {
  return (
    <div className={cn("rounded-2xl border bg-background p-3.5", className)}>
      {extra.type === "answer" ? <TutorAnswer {...extra} /> : <Unlocked achievementKey={extra.key} />}
    </div>
  );
}

function TutorAnswer({ question, text }: { question: string; text: string }) {
  const isLong = text.length > LONG;
  const [open, setOpen] = useState(!isLong);
  return (
    <>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <MessageCircle aria-hidden className="size-3.5" />
        Answer from the tutor
      </p>
      {question && <p className="mt-2 text-sm font-medium wrap-anywhere">{question}</p>}
      <div className={cn("mt-2 text-sm", !open && "max-h-40 overflow-hidden [mask-image:linear-gradient(to_bottom,black_60%,transparent)]")}>
        <Markdown text={text} />
      </div>
      {isLong && (
        <Button size="sm" variant="ghost" className="mt-1 -ml-2" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Show all"}
        </Button>
      )}
    </>
  );
}

function Unlocked({ achievementKey }: { achievementKey: string }) {
  const achievement = achievements.find(({ key }) => key === achievementKey);
  if (!achievement) return null;
  return (
    <div className="flex items-center gap-3">
      <AchievementBadge metric={achievement.metric} unlocked />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">Achievement unlocked</p>
        <p className="text-sm font-medium">{achievement.title}</p>
        <p className="text-xs text-muted-foreground">{achievement.description}</p>
      </div>
    </div>
  );
}
