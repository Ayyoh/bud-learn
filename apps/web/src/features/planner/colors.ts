/** As many as SCHEDULE_COLORS in the contracts. Neighbors in this list look as different as possible, since schedules take them in order. All are light enough for black text. */
const colors = [
  "bg-sky-400",
  "bg-orange-400",
  "bg-lime-400",
  "bg-fuchsia-400",
  "bg-teal-300",
  "bg-red-400",
  "bg-indigo-300",
  "bg-yellow-300",
  "bg-emerald-500",
  "bg-pink-200",
  "bg-stone-400",
  "bg-cyan-200",
];

export const scheduleColor = (color: number) => colors[color] ?? "bg-stone-400";
