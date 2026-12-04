'use client';

import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';
import { dayNumber, fmtDay, fmtMonth, fmtTick, fmtValue, monthIndex, niceScale, yearOf, type ValueFormat } from './format';
import { useWidth } from './useWidth';

export type SeriesTone = 'legacy' | 'direct' | 'ink';
export type LineSeries = { id: string; label: string; tone: SeriesTone; values: number[] };
export type ChartMarker = { date: string; label: string };

type LineChartProps = {
  /** Read by screen readers as the chart's name. */
  label: string;
  /** ISO Mondays, oldest first: one per value. */
  weeks: string[];
  series: LineSeries[];
  format: ValueFormat;
  /** What the y axis measures, for example "USD per week". */
  unit?: string;
  markers?: ChartMarker[];
  /** A horizontal reference line, for example a gate. */
  rule?: { value: number; label: string };
  /** A week to ring on the last series: where it crossed the first. */
  ring?: string | null;
  height?: number;
  /** Small-multiple mode: no axes, labels, legend or hover. */
  compact?: boolean;
  yMax?: number;
  /** The last week is a week to date: its segment is drawn dashed and named as such. */
  partial?: boolean;
};

const stroke: Record<SeriesTone, string> = { legacy: 'stroke-legacy', direct: 'stroke-direct', ink: 'stroke-ink-2' };
const fill: Record<SeriesTone, string> = { legacy: 'fill-legacy', direct: 'fill-direct', ink: 'fill-ink-2' };
const swatch: Record<SeriesTone, string> = { legacy: 'bg-legacy', direct: 'bg-direct', ink: 'bg-ink-2' };
const CHAR = 6.2; // estimated width of one xs character, for label collision only
const ROW = 14;

export function LineChart({ label, weeks, series, format, unit, markers = [], rule, ring, height, compact, yMax, partial }: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const h = height ?? (compact ? 56 : 240);
  const n = weeks.length;
  const endLabels = !compact && series.length > 1 && width >= 520;

  // Marker labels are staggered into rows so neighbours never overlap.
  const left = compact ? 2 : 44;
  const right = compact ? 2 : endLabels ? Math.max(...series.map((s) => s.label.length)) * CHAR + 14 : 12;
  const plotW = Math.max(1, width - left - right);
  const first = n ? dayNumber(weeks[0]) : 0;
  const span = n > 1 ? dayNumber(weeks[n - 1]) - first : 1;
  const xOfDate = (iso: string) => left + ((dayNumber(iso) - first) / span) * plotW;
  const xOf = (i: number) => left + (n > 1 ? i / (n - 1) : 0) * plotW;
  const rowEnds: number[] = [];
  const placed = compact
    ? []
    : markers.map((m) => {
        const x = xOfDate(m.date);
        const w = m.label.length * CHAR;
        const anchorEnd = x + w + 4 > left + plotW;
        const from = anchorEnd ? x - w - 4 : x + 4;
        let row = rowEnds.findIndex((end) => end + 8 <= from);
        if (row < 0) row = rowEnds.length;
        rowEnds[row] = from + w;
        return { ...m, x, row, anchorEnd };
      });
  const top = compact ? 4 : 10 + Math.max(1, rowEnds.length) * ROW;
  const bottom = compact ? 4 : 22;
  const plotH = Math.max(1, h - top - bottom);

  const max = Math.max(rule?.value ?? 0, ...series.flatMap((s) => s.values));
  const scale = yMax ? { top: yMax, step: yMax / 4 } : niceScale(max);
  const yOf = (v: number) => top + plotH - (v / scale.top) * plotH;
  const ticks = Array.from({ length: Math.round(scale.top / scale.step) + 1 }, (_, i) => i * scale.step);
  const toDate = !!partial && n > 1;
  const path = (values: number[]) =>
    (toDate ? values.slice(0, -1) : values).map((v, i) => `${i ? 'L' : 'M'}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join('');
  const weekName = (i: number) => `Week of ${fmtDay(weeks[i])}${toDate && i === n - 1 ? ', to date' : ''}`;

  // Month ticks: every third month when there is room, every sixth when narrow.
  const every = plotW >= 560 ? 3 : 6;
  const monthTicks = weeks
    .map((w, i) => ({ w, i }))
    .filter(({ w, i }) => i > 0 && monthIndex(w) !== monthIndex(weeks[i - 1]) && monthIndex(w) % every === 0);

  const ringIndex = ring ? weeks.indexOf(ring) : -1;
  const lastSeries = series[series.length - 1];

  // End labels, pushed apart when the lines finish close together.
  const ends = series.map((s) => ({ s, y: yOf(s.values[n - 1] ?? 0) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < ROW) ends[i].y = ends[i - 1].y + ROW;

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const i = Math.round(((event.clientX - box.left - left) / plotW) * (n - 1));
    setActive(Math.min(n - 1, Math.max(0, i)));
  }
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const from = active ?? n - 1;
      setActive(Math.min(n - 1, Math.max(0, from + (event.key === 'ArrowLeft' ? -1 : 1))));
    } else if (event.key === 'Escape') setActive(null);
  }

  if (compact) {
    return (
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden" style={{ height: h }} role="img" aria-label={label}>
        {width > 0 && n > 0 ? (
          <svg width={width} height={h} aria-hidden="true" className="absolute top-0 left-0">
            {rule ? <line x1={left} x2={left + plotW} y1={yOf(rule.value)} y2={yOf(rule.value)} className="stroke-line-strong" strokeDasharray="3 3" /> : null}
            {series.map((s) => (
              <path key={s.id} d={path(s.values)} fill="none" strokeWidth={1.5} strokeLinejoin="round" className={stroke[s.tone]} />
            ))}
            {ringIndex >= 0 ? (
              <circle cx={xOf(ringIndex)} cy={yOf(lastSeries.values[ringIndex])} r={3.5} strokeWidth={2} className={cn('fill-surface', stroke[lastSeries.tone])} />
            ) : null}
          </svg>
        ) : null}
      </div>
    );
  }

  const tipLeft = active !== null && xOf(active) < width / 2;
  return (
    <div className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
        {series.length > 1
          ? series.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn('inline-block h-0.5 w-4', swatch[s.tone])} />
                {s.label}
              </span>
            ))
          : null}
        {unit ? <span className="text-ink-3">{unit}</span> : null}
      </div>
      <div
        ref={ref}
        className="relative w-full min-w-0"
        style={{ height: h }}
        role="group"
        aria-label={`${label}. Use the left and right arrow keys to read each week.`}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        {width > 0 && n > 0 ? (
          <svg width={width} height={h} onPointerMove={onMove} onPointerLeave={() => setActive(null)} className="absolute top-0 left-0 touch-pan-y">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={left + plotW} y1={yOf(t)} y2={yOf(t)} className={t === 0 ? 'stroke-line-strong' : 'stroke-line'} />
                <text x={left - 6} y={yOf(t)} textAnchor="end" dominantBaseline="middle" className="fill-ink-3 text-xs tabular-nums">
                  {fmtTick(t, format)}
                </text>
              </g>
            ))}
            {monthTicks.map(({ w, i }) => (
              <text key={w} x={xOf(i)} y={h - 6} textAnchor="middle" className="fill-ink-3 text-xs">
                {monthIndex(w) === 0 || i === monthTicks[0].i ? `${fmtMonth(w)} ${yearOf(w)}` : fmtMonth(w)}
              </text>
            ))}
            {placed.map((m) => (
              <g key={`${m.date}-${m.label}`}>
                <line x1={m.x} x2={m.x} y1={6 + m.row * ROW} y2={top + plotH} className="stroke-ink-3" strokeDasharray="2 3" />
                <text x={m.anchorEnd ? m.x - 4 : m.x + 4} y={14 + m.row * ROW} textAnchor={m.anchorEnd ? 'end' : 'start'} className="fill-ink-2 text-xs">
                  {m.label}
                </text>
              </g>
            ))}
            {rule ? (
              <g>
                <line x1={left} x2={left + plotW} y1={yOf(rule.value)} y2={yOf(rule.value)} className="stroke-ink-3" strokeDasharray="4 3" />
                <text x={left + 4} y={yOf(rule.value) - 4} className="fill-ink-2 text-xs">
                  {rule.label}
                </text>
              </g>
            ) : null}
            {series.map((s) => (
              <path key={s.id} d={path(s.values)} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className={stroke[s.tone]} />
            ))}
            {toDate
              ? series.map((s) => (
                  <line
                    key={s.id}
                    x1={xOf(n - 2)}
                    y1={yOf(s.values[n - 2])}
                    x2={xOf(n - 1)}
                    y2={yOf(s.values[n - 1])}
                    strokeWidth={2}
                    strokeDasharray="2 3"
                    strokeLinecap="round"
                    className={stroke[s.tone]}
                  />
                ))
              : null}
            {ringIndex >= 0 ? (
              <circle cx={xOf(ringIndex)} cy={yOf(lastSeries.values[ringIndex])} r={5} strokeWidth={2} className={cn('fill-surface', stroke[lastSeries.tone])} />
            ) : null}
            {endLabels
              ? ends.map(({ s, y }) => (
                  <text key={s.id} x={left + plotW + 8} y={y} dominantBaseline="middle" className="fill-ink-2 text-xs">
                    {s.label}
                  </text>
                ))
              : null}
            {active !== null ? (
              <g>
                <line x1={xOf(active)} x2={xOf(active)} y1={top} y2={top + plotH} className="stroke-ink-2" />
                {series.map((s) => (
                  <circle key={s.id} cx={xOf(active)} cy={yOf(s.values[active])} r={4} strokeWidth={2} className={cn('stroke-surface', fill[s.tone])} />
                ))}
              </g>
            ) : null}
          </svg>
        ) : null}
        {active !== null && width > 0 ? (
          <div
            className="pointer-events-none absolute top-1 z-10 rounded-sm border border-line-strong bg-surface px-2 py-1.5 text-xs text-ink shadow-lg"
            style={tipLeft ? { left: xOf(active) + 12 } : { right: width - xOf(active) + 12 }}
          >
            <p className="font-medium whitespace-nowrap">{weekName(active)}</p>
            {series.map((s) => (
              <p key={s.id} className="mt-0.5 flex items-center justify-between gap-3 whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5 text-ink-2">
                  <span aria-hidden="true" className={cn('inline-block h-0.5 w-3', swatch[s.tone])} />
                  {s.label}
                </span>
                <span className="tabular-nums">{fmtValue(s.values[active], format)}</span>
              </p>
            ))}
          </div>
        ) : null}
        <p className="sr-only" aria-live="polite">
          {active !== null ? `${weekName(active)}: ${series.map((s) => `${s.label} ${fmtValue(s.values[active], format)}`).join(', ')}` : ''}
        </p>
      </div>
      <div className="sr-only">
      <table>
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Week of</th>
            {series.map((s) => (
              <th key={s.id} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, i) => (
            <tr key={w}>
              <th scope="row">{`${fmtDay(w)}${toDate && i === n - 1 ? ', to date' : ''}`}</th>
              {series.map((s) => (
                <td key={s.id}>{fmtValue(s.values[i], format)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
