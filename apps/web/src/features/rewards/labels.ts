import { type Achievement, GOOD_SCORE, type Quest, SCORE_MIN_QUESTIONS } from "@budlearn/contracts";
import {
  Brain,
  CalendarCheck,
  CircleUserRound,
  Flame,
  Image,
  Layers,
  ListChecks,
  type LucideIcon,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  Target,
  Vault,
} from "lucide-react";
import { plural } from "@/lib/text";

export function questLabel({ metric, target }: Pick<Quest, "metric" | "target">): string {
  switch (metric) {
    case "quizzes":
      return target === 1 ? "Finish a quiz" : `Finish ${target} quizzes`;
    case "goodQuizzes":
      return `Score ${GOOD_SCORE}% or more on a quiz of ${SCORE_MIN_QUESTIONS} or more questions`;
    case "rightAnswers":
      return `Answer ${plural(target, "question")} right`;
    case "cards":
      return `Review ${plural(target, "flashcard")}`;
    case "tasks":
      return target === 1 ? "Finish a planner step" : `Finish ${target} planner steps`;
    case "xp":
      return `Earn ${target} XP`;
  }
}

/** Where a quest can be done. */
export const questPages = {
  quizzes: "/quizzes",
  goodQuizzes: "/quizzes",
  rightAnswers: "/quizzes",
  cards: "/flashcards",
  tasks: "/planner",
  xp: "/quizzes",
} as const;

export const achievementIcons: Record<Achievement["metric"], LucideIcon> = {
  quizzes: ListChecks,
  perfectQuizzes: Target,
  rightAnswers: Brain,
  cards: Layers,
  tasks: CalendarCheck,
  streak: Flame,
  level: Star,
  xp: Sparkles,
  coins: Vault,
  items: ShoppingBag,
  outfits: Shirt,
  borders: CircleUserRound,
  banners: Image,
};
