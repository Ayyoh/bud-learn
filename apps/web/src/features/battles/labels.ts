import { type BattleOutcome, type BattleSubject, battleSubjects } from "@budlearn/contracts";
import { BookA, Calculator, Cpu, FlaskConical, Globe, Landmark, type LucideIcon } from "lucide-react";

export const subjectIcons: Record<BattleSubject, LucideIcon> = {
  math: Calculator,
  science: FlaskConical,
  history: Landmark,
  geography: Globe,
  english: BookA,
  technology: Cpu,
};
export const subjectName = (subject: BattleSubject) => battleSubjects.find(({ key }) => key === subject)?.name ?? subject;
export const outcomeNames: Record<BattleOutcome, string> = { win: "Victory", loss: "Defeat", draw: "Draw" };

/** Such as +12, −8 or ±0. */
export const signed = (change: number) => (change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "±0");
