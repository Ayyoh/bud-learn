import { type BattleRecord, rankOf } from "@budlearn/contracts";
import { RankEmblem } from "@/features/look";
import { Meter } from "@/features/rewards";

export function RankCard({ record: { mmr, best, wins, losses, draws } }: { record: BattleRecord }) {
  const { name, next, from } = rankOf(mmr);
  const played = wins + losses + draws;
  const stats = [
    ["Wins", wins],
    ["Losses", losses],
    ["Win rate", played > 0 ? `${Math.round((wins / played) * 100)}%` : "–"],
    ["Best MMR", best.toLocaleString()],
  ];
  return (
    <section aria-label="Your rank" className="rounded-xl border bg-card px-4 py-3">
      <div className="flex items-center gap-3">
        <RankEmblem mmr={mmr} className="size-14" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="font-semibold">{name}</span>
            <span className="text-sm font-medium tabular-nums">{mmr.toLocaleString()} MMR</span>
          </p>
          <div className="my-1.5">
            <Meter value={next ? mmr - from : 1} max={next ? next.from - from : 1} />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {next ? `${next.from - mmr} MMR to ${next.name}` : "The highest rank. Your MMR keeps counting."}
          </p>
        </div>
      </div>
      <dl className="mt-2.5 grid grid-cols-4 gap-2 border-t pt-2.5 text-center">
        {stats.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
