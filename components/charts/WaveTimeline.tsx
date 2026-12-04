'use client';

import { dayNumber, fmtDay, fmtMonth, fmtShort, monthIndex, yearOf } from './format';
import { useWidth } from './useWidth';

export type TimelineWave = {
  name: string;
  regions: string;
  noticeDate: string;
  gateDate: string;
  exitDate: string;
  /** exited | noticed | open */
  phase: string;
  /** The text status: never color alone. */
  status: string;
  /** A second remark shown when there is room, for example which region is under its gate. */
  note?: string;
};
type WaveTimelineProps = { waves: TimelineWave[]; today: string; start: string; markers: { date: string; label: string }[] };

const ROW = 50;
const CHAR = 6.4; // estimated width of one xs character, to decide where a label fits
const TOP = 34;

/** The four waves on a true time scale: notice to exit as a bar, the gate review as a diamond. */
export function WaveTimeline({ waves, today, start, markers }: WaveTimelineProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const h = TOP + waves.length * ROW + 22;
  const from = dayNumber(start) - 10;
  const to = Math.max(...waves.map((w) => dayNumber(w.exitDate))) + 20;
  const pad = 8;
  const x = (iso: string) => pad + ((dayNumber(iso) - from) / (to - from)) * (width - pad * 2);
  const narrow = width < 560;

  // First day of each month in range, labelled every 2 or 3 months.
  const months: string[] = [];
  for (let y = Number(yearOf(start)), m = monthIndex(start); ; m++) {
    const d = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    if (dayNumber(d) > to) break;
    if (dayNumber(d) >= from) months.push(d);
  }
  const every = narrow ? 3 : 2;
  const summary = waves.map((w) => `${w.name}, ${w.regions}: notice ${fmtDay(w.noticeDate)}, gate review ${fmtDay(w.gateDate)}, exit ${fmtDay(w.exitDate)}, ${w.status}`).join('. ');

  return (
    <div ref={ref} className="relative w-full min-w-0 overflow-hidden" style={{ height: h }} role="img" aria-label={`Wave timeline as of ${fmtDay(today)}. ${summary}`}>
      {width > 0 ? (
        <svg width={width} height={h} aria-hidden="true" className="absolute top-0 left-0">
          {months.map((m) => (
            <g key={m}>
              <line x1={x(m)} x2={x(m)} y1={TOP - 6} y2={h - 20} className="stroke-line" />
              {monthIndex(m) % every === 0 ? (
                <text x={x(m)} y={h - 6} textAnchor="middle" className="fill-ink-3 text-xs">
                  {monthIndex(m) === 0 || m === months.find((d) => monthIndex(d) % every === 0) ? `${fmtMonth(m)} ${yearOf(m)}` : fmtMonth(m)}
                </text>
              ) : null}
            </g>
          ))}
          {markers.map((m, i) => (
            <g key={m.date}>
              <line x1={x(m.date)} x2={x(m.date)} y1={i % 2 ? 16 : 4} y2={h - 20} className="stroke-ink-3" strokeDasharray="2 3" />
              <text x={x(m.date) + 4} y={i % 2 ? 24 : 12} className="fill-ink-2 text-xs">
                {narrow ? m.label.split(' ').at(-1) : m.label}
              </text>
            </g>
          ))}
          {waves.map((w, i) => {
            const y = TOP + i * ROW;
            const x1 = x(w.noticeDate);
            const x2 = x(w.exitDate);
            const g = x(w.gateDate);
            const done = w.phase === 'exited';
            const room = (text: string) => (w.name.length + 2 + text.length) * CHAR;
            const full = [w.regions, w.status, w.note].filter(Boolean).join(' · ');
            const medium = [w.status, w.note].filter(Boolean).join(' · ');
            const avail = width - pad * 2;
            const text = room(full) <= avail ? full : room(medium) <= avail ? medium : w.status;
            // Start at the bar when the label fits to its right; otherwise end where the page ends.
            const fromBar = x1 + room(text) <= width - pad;
            return (
              <g key={w.name}>
                <text
                  x={fromBar ? x1 : width - pad}
                  y={y + 9}
                  textAnchor={fromBar ? 'start' : 'end'}
                  strokeWidth={4}
                  paintOrder="stroke"
                  className="fill-ink stroke-surface text-xs font-semibold"
                >
                  {w.name}
                  <tspan className="fill-ink-2 font-normal">{`  ${text}`}</tspan>
                </text>
                <rect
                  x={x1}
                  y={y + 14}
                  width={Math.max(2, x2 - x1)}
                  height={12}
                  rx={2}
                  className={done ? 'fill-direct' : w.phase === 'noticed' ? 'fill-legacy' : 'fill-legacy-soft stroke-line-strong'}
                />
                <path d={`M${g},${y + 13}l7,7l-7,7l-7,-7z`} strokeWidth={2} className="fill-ink stroke-surface" />
                {narrow ? null : (
                  <>
                    <text x={x1} y={y + 40} textAnchor="middle" className="fill-ink-3 text-xs">
                      {fmtShort(w.noticeDate)}
                    </text>
                    <text x={x2} y={y + 40} textAnchor="middle" className="fill-ink-3 text-xs">
                      {fmtShort(w.exitDate)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
          <line x1={x(today)} x2={x(today)} y1={TOP - 8} y2={h - 20} strokeWidth={2} className="stroke-accent" />
          <text x={x(today) + 5} y={TOP + waves.length * ROW - 2} className="fill-accent-text text-xs font-semibold">
            Today
          </text>
        </svg>
      ) : null}
    </div>
  );
}
