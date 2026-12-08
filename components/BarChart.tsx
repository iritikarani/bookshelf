"use client";

export interface BarDatum {
  label: string;
  value: number;
}

/** A round number at or above `max`, so the top grid line is tidy (7 → 10, 130 → 150). */
function niceMax(max: number): number {
  if (max <= 4) return 4;
  const mag = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 1.5, 2, 3, 5, 10]) if (step * mag >= max) return step * mag;
  return max;
}

/**
 * A plain bar chart in inline SVG. Every bar shows its number (so colour is never the only
 * signal), the chart has a text summary for screen readers and a hidden table of the same data.
 * It scales to its container, so it fits a phone without sideways scrolling.
 */
export function BarChart({ data, title, unit, format = (n) => String(Math.round(n)) }: { data: BarDatum[]; title: string; unit: string; format?: (n: number) => string }) {
  const W = 600;
  const H = 200;
  const left = 8;
  const bottom = 26;
  const top = 18;
  const plotH = H - bottom - top;
  const top1 = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const slot = (W - left * 2) / Math.max(1, data.length);
  const barW = Math.min(34, slot * 0.62);
  const total = data.reduce((n, d) => n + d.value, 0);
  const summary = total === 0 ? `${title}: nothing recorded yet.` : `${title}: ${data.filter((d) => d.value > 0).map((d) => `${d.label} ${format(d.value)}`).join(", ")} ${unit}.`;

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={summary}>
        {[0, 0.5, 1].map((t) => {
          const y = top + plotH * (1 - t);
          return <line key={t} x1={left} x2={W - left} y1={y} y2={y} stroke="rgb(var(--chart-grid))" strokeWidth={1} strokeDasharray={t === 0 ? undefined : "3 4"} />;
        })}
        {data.map((d, i) => {
          const h = (d.value / top1) * plotH;
          const x = left + slot * i + (slot - barW) / 2;
          return (
            <g key={d.label}>
              {d.value > 0 && <rect x={x} y={top + plotH - h} width={barW} height={Math.max(2, h)} rx={3} fill="rgb(var(--chart-1))" />}
              {d.value > 0 && (
                <text x={x + barW / 2} y={top + plotH - h - 5} textAnchor="middle" fontSize={11} fill="rgb(var(--ink))" className="font-mono">
                  {format(d.value)}
                </text>
              )}
              <text x={x + barW / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="rgb(var(--ink-soft))">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">{unit}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** A horizontal list of labelled counts (genres, authors) with proportional bars. */
export function CountBars({ rows, empty }: { rows: [string, number][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-ink-soft">{empty}</p>;
  const max = Math.max(...rows.map((r) => r[1]));
  return (
    <ul className="space-y-2">
      {rows.map(([name, n]) => (
        <li key={name} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate" title={name}>
            {name}
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-ink/10" aria-hidden>
            <span className="block h-full rounded-full" style={{ width: `${(n / max) * 100}%`, backgroundColor: "rgb(var(--chart-2))" }} />
          </span>
          <span className="num text-ink-soft">{n}</span>
        </li>
      ))}
    </ul>
  );
}
