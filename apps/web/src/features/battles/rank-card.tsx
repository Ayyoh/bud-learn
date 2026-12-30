import { type BattleRecord, RANK_SIZE, rankOf } from "@budlearn/contracts";
import { RankEmblem } from "@/features/look";
import { Meter } from "@/features/rewards";

export function RankCard({ record: { mmr, best, wins, losses, draws } }: { record: BattleRecord }) {
  const { rank, next, from } = rankOf(mmr);
  const played = wins + losses + draws;
  return (
    <section aria-label="Your rank" className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-xl border bg-card p-5">
      <RankEmblem mmr={mmr} className="size-24" />
      <div className="min-w-52 flex-1">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-2xl font-semibold">{rank.name}</span>
          <span className="font-medium tabular-nums">{mmr.toLocaleString()} MMR</span>
        </p>
        <div className="mt-3">
          <Meter value={next ? mmr - from : 1} max={next ? RANK_SIZE : 1} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">
          {next ? `${from + RANK_SIZE - mmr} MMR to ${next.name}` : "The highest rank. Your MMR keeps counting."}
        </p>
      </div>
      <dl className="grid w-full grid-cols-4 gap-2 border-t pt-4 text-center">
        {[
          ["Wins", wins],
          ["Losses", losses],
          ["Win rate", played > 0 ? `${Math.round((wins / played) * 100)}%` : "–"],
          ["Best MMR", best.toLocaleString()],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
