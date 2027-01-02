import { FileText, Layers, ListChecks } from "lucide-react";
import type { ReactNode } from "react";
import { ScoreBar } from "@/components/score-bar";
import { Bud, type Holding, RankEmblem } from "@/features/look";
import { cn } from "@/lib/utils";

interface Reason {
  title: string;
  description: string;
  /** Bud grows on the way down the page, as it does with a student. */
  level: number;
  holding: Holding;
  /** A small example of what it looks like. */
  example: ReactNode;
}

const said = "w-fit max-w-[85%] rounded-2xl px-4 py-2.5";

const reasons: Reason[] = [
  {
    title: "Explains it, then checks it clicked",
    description:
      "Ask about any subject, in your own words. Bud explains it at your level, remembers what you talked about, and asks you something back instead of just handing over answers.",
    level: 1,
    holding: "bubble",
    example: (
      <div className="space-y-3">
        <p className={cn(said, "ml-auto rounded-br-md bg-primary text-primary-foreground")}>Why are leaves green?</p>
        <p className={cn(said, "rounded-bl-md bg-muted")}>Leaves soak up red and blue light. Green bounces back to your eyes.</p>
        <p className={cn(said, "rounded-bl-md bg-muted font-medium")}>Your turn: what if a leaf soaked up green too?</p>
      </div>
    ),
  },
  {
    title: "Learns from your own notes",
    description:
      "Upload a PDF, a document or a photo of a page. Bud answers from it, shows where each answer comes from, and makes quizzes and flashcards out of it.",
    level: 3,
    holding: "page",
    example: (
      <div>
        <p className="flex items-center gap-3 font-medium">
          <FileText className="size-5 text-primary" />
          Biology, chapter 4.pdf
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            { icon: ListChecks, name: "Quiz", detail: "10 questions" },
            { icon: Layers, name: "Flashcards", detail: "15 cards" },
          ].map(({ icon: Icon, name, detail }) => (
            <div key={name} className="rounded-xl bg-muted p-3.5">
              <Icon className="size-5 text-primary" />
              <p className="mt-2 font-medium">{name}</p>
              <p className="text-muted-foreground">{detail}</p>
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    title: "Knows what to study next",
    description:
      "Every quiz and flashcard shows which topics you have down and which still wobble. Bud plans your week around the wobbly ones, so you never wonder where to start.",
    level: 6,
    holding: "calendar",
    example: (
      <ul className="space-y-4">
        {[
          { topic: "Cell structure", score: 92 },
          { topic: "Photosynthesis", score: 74 },
          { topic: "Genetics", score: 38 },
        ].map(({ topic, score }) => (
          <li key={topic}>
            <p className="mb-1 font-medium">{topic}</p>
            <ScoreBar score={score} />
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "More fun with friends",
    description:
      "Battle a friend on the same questions at the same moment, climb ten ranks, and study together in groups. Streaks, quests and new outfits for Bud keep you both coming back.",
    level: 10,
    holding: "trophy",
    example: (
      <ul className="grid grid-cols-5 gap-x-2 gap-y-4">
        {Array.from({ length: 10 }, (_, index) => (
          <li key={index} className="flex justify-center">
            <RankEmblem mmr={index * 100} whole className="size-12 sm:size-14" />
          </li>
        ))}
      </ul>
    ),
  },
];

export function Reasons() {
  return (
    <div className="mx-auto max-w-6xl space-y-20 px-5 py-20 sm:space-y-28 sm:py-28">
      {reasons.map(({ title, description, level, holding, example }, index) => (
        <section key={title} className="grid items-center gap-x-16 gap-y-8 lg:grid-cols-2">
          <div className={cn(index % 2 === 1 && "lg:order-last")}>
            <h2 className="text-3xl font-extrabold tracking-tight text-balance text-primary sm:text-4xl">{title}</h2>
            <p className="mt-4 text-lg text-pretty text-muted-foreground">{description}</p>
          </div>
          <div aria-hidden className="flex items-end gap-5 sm:gap-8">
            <div className="shrink-0 text-center">
              <Bud level={level} mood="happy" holding={holding} className="mx-auto h-32 sm:h-44" />
              <p className="mt-2 text-xs font-medium text-muted-foreground">Level {level}</p>
            </div>
            <div className="min-w-0 flex-1 rounded-2xl border-2 bg-card p-4 text-sm sm:p-6">{example}</div>
          </div>
        </section>
      ))}
    </div>
  );
}
