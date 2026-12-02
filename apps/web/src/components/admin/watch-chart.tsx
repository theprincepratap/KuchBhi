'use client';

import { useState } from 'react';

/**
 * Daily watch hours, last 14 days. One series, so one hue (the brand primary) and no
 * legend: the heading names it. Hover/focus shows the exact value; a table is available
 * to screen readers.
 */
export function WatchChart({ data }: { data: { day: string; hours: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.hours));
  const nice = niceMax(max);
  const W = 640;
  const H = 180;
  const padL = 32;
  const padB = 22;
  const plotW = W - padL;
  const plotH = H - padB - 8;
  const slot = plotW / data.length;
  const barW = Math.min(28, slot - 6);
  const fmtDay = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const ticks = [0, nice / 2, nice];

  return (
    <figure className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Watch hours per day, last ${data.length} days`}
      >
        {ticks.map((t) => {
          const y = 8 + plotH - (t / nice) * plotH;
          return (
            <g key={t}>
              <line
                x1={padL}
                x2={W}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-border"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[10px]"
              >
                {t % 1 ? t.toFixed(1) : t}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.hours / nice) * plotH;
          const x = padL + i * slot + (slot - barW) / 2;
          const y = 8 + plotH - h;
          return (
            <g
              key={d.day}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${fmtDay(d.day)}: ${d.hours} hours`}
            >
              {/* Bigger invisible hit target than the bar. */}
              <rect x={padL + i * slot} y={8} width={slot} height={plotH} fill="transparent" />
              {d.hours > 0 && (
                <path
                  d={roundedTop(x, y, barW, h, 4)}
                  className={hover === i ? 'fill-primary' : 'fill-primary/80'}
                />
              )}
              {(i % 2 === 0 || i === data.length - 1) && (
                <text
                  x={x + barW / 2}
                  y={H - 6}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[10px]"
                >
                  {fmtDay(d.day)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-md border bg-card px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: `${((padL + hover * slot + slot / 2) / W) * 100}%`, top: 0 }}
        >
          <span className="font-semibold">{data[hover].hours.toFixed(1)} h</span>
          <span className="ml-1.5 text-muted-foreground">{fmtDay(data[hover].day)}</span>
        </div>
      )}
      <table className="sr-only">
        <caption>Watch hours per day</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <th scope="row">{d.day}</th>
              <td>{d.hours}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function niceMax(v: number) {
  const steps = [1, 2, 4, 5, 10, 20, 25, 50, 100, 200];
  return steps.find((s) => s >= v) ?? Math.ceil(v / 100) * 100;
}

/** Bar with 4px rounded top corners, square at the baseline. */
function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}
