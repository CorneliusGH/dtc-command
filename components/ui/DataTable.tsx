'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type SortValue = string | number | null;

export type Column = {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  /** IDs render in the mono face. */
  mono?: boolean;
};

export type Row = {
  id: string;
  /** Rendered cells by column key. Server components pass finished nodes. */
  cells: Record<string, ReactNode>;
  /** Sort keys by column key. Falls back to the cell when it is a string or number. */
  sort?: Record<string, SortValue>;
};

type DataTableProps = {
  /** Read by screen readers as the table's name. */
  caption: string;
  columns: Column[];
  rows: Row[];
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  /** The quiet line shown when there are no rows. */
  empty?: ReactNode;
  className?: string;
};

function sortValue(row: Row, key: string): SortValue {
  const explicit = row.sort?.[key];
  if (explicit !== undefined) return explicit;
  const cell = row.cells[key];
  return typeof cell === 'string' || typeof cell === 'number' ? cell : null;
}

function compare(a: SortValue, b: SortValue): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1; // blanks last, in both directions
  if (b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'en-US', { numeric: true, sensitivity: 'base' });
}

export function DataTable({ caption, columns, rows, initialSort, empty, className }: DataTableProps) {
  const [sort, setSort] = useState(initialSort ?? null);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((x, y) => {
      const a = sortValue(x, sort.key);
      const b = sortValue(y, sort.key);
      if (a === null || b === null) return compare(a, b);
      return dir * compare(a, b);
    });
  }, [rows, sort]);

  function toggle(key: string) {
    setSort((current) =>
      current?.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' },
    );
  }

  return (
    // The table scrolls inside this wrapper, never the page.
    <div
      className={cn('overflow-x-auto', className)}
      role="region"
      aria-label={caption}
      tabIndex={0}
    >
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line-strong bg-surface-2">
            {columns.map((col) => {
              const active = sort?.key === col.key;
              const right = col.align === 'right';
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={
                    col.sortable
                      ? active
                        ? sort.dir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                      : undefined
                  }
                  className={cn(
                    'px-3 py-2 text-xs font-semibold whitespace-nowrap text-ink-2',
                    right ? 'text-right' : 'text-left',
                  )}
                >
                  {col.sortable ? (
                    <button
                      type="button"
                      onClick={() => toggle(col.key)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-sm hover:text-ink',
                        right && 'flex-row-reverse',
                      )}
                    >
                      {col.header}
                      <span aria-hidden="true" className={active ? 'text-ink' : 'text-line-strong'}>
                        {active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}
                      </span>
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.id} className="border-b border-line last:border-b-0 hover:bg-surface-2">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn(
                    'px-3 py-1.5 align-top text-ink',
                    col.align === 'right' && 'text-right whitespace-nowrap tabular-nums',
                    col.mono && 'font-mono text-xs whitespace-nowrap',
                  )}
                >
                  {row.cells[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 ? (
        <p className="px-3 py-6 text-sm text-ink-3">{empty ?? 'No rows.'}</p>
      ) : null}
    </div>
  );
}
