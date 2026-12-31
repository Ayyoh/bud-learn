import {
  BookOpen,
  Calculator,
  CalendarCheck,
  ChartNoAxesColumn,
  FileText,
  History,
  House,
  Layers,
  Library,
  ListChecks,
  MessageCircle,
  Presentation,
  Swords,
  Users,
} from "lucide-react";

/** The sidebar, top to bottom. A new page needs only a line here. */
export const navigation = [
  { to: "/", label: "Home", icon: House },
  { to: "/tutor", label: "Tutor", icon: MessageCircle },
  {
    label: "Library",
    icon: Library,
    pages: [
      { to: "/documents", label: "Documents", icon: FileText },
      { to: "/quizzes", label: "Quizzes", icon: ListChecks },
      { to: "/flashcards", label: "Flashcards", icon: Layers },
    ],
  },
  { to: "/battles", label: "Battles", icon: Swords },
  { to: "/friends", label: "Friends", icon: Users },
  { to: "/subjects", label: "Subjects", icon: BookOpen },
  { to: "/planner", label: "Planner", icon: CalendarCheck },
  { to: "/progress", label: "Progress", icon: ChartNoAxesColumn },
  { to: "/chats", label: "Recent chats", icon: History, arrow: true },
] as const;
type Item = (typeof navigation)[number];
export type Page = Extract<Item, { to: string }> | Extract<Item, { pages: unknown }>["pages"][number];

/** Tools that open in a window over any page. */
export const tools = [
  { id: "blackboard", label: "Blackboard", icon: Presentation },
  { id: "calculator", label: "Calculator", icon: Calculator },
] as const;
export type ToolId = (typeof tools)[number]["id"];
