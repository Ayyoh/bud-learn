export function StatTiles({ label, tiles }: { label: string; tiles: [label: string, value: string | number][] }) {
  return (
    <dl aria-label={label} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map(([name, value]) => (
        <div key={name} className="flex flex-col rounded-xl border bg-card p-4">
          <dt className="text-xs text-muted-foreground">{name}</dt>
          <dd className="mt-auto pt-1 text-xl font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
