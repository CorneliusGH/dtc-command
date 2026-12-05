// An agent proposal's payload as tables (PRD 5.7: "what the agent saw"). The payload is the
// data that produced the proposal; this turns any payload into labelled rows without knowing
// its shape, so a new agent needs no new screen code. Pure: no database, no clock.
import { formatDate } from '@/lib/dates';
import { count, pct, usd } from '@/lib/format';

export type PayloadTable = { title: string; columns: string[]; rows: string[][] };
export type PayloadView = { facts: Array<{ label: string; value: string }>; tables: PayloadTable[] };
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const CODE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const UPPER: Record<string, string> = { id: 'ID', usd: '(USD)', pct: '%', ref: 'reference' };

/** unitsLeftAtExit → "Units left at exit"; netUsd → "Net (USD)"; clientId → "Client ID". */
export function labelOf(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .toLowerCase()
    .split(' ')
    .map((w) => UPPER[w] ?? w);
  const text = words.join(' ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function scalar(key: string, v: Json): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') {
    if (/Usd$/.test(key)) return usd(v);
    if (/Pct$/.test(key)) return pct(v, Number.isInteger(v) ? 0 : 1);
    return Number.isInteger(v) ? count(v) : v.toFixed(1);
  }
  if (typeof v === 'string') {
    if (ISO_DAY.test(v)) return formatDate(v);
    if (CODE.test(v) && !/(^|[a-z])(Id|Ref)$/.test(key) && key !== 'id' && key !== 'ref') return labelOf(v);
    return v;
  }
  return Array.isArray(v) ? v.map((x) => scalar(key, x)).join(', ') : JSON.stringify(v);
}

const isObject = (v: Json): v is { [key: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Top-level values and nested records become label and value rows; a list of records becomes
 * its own table. Keys in `skip` are left out (an outreach draft is shown as an editable message).
 */
export function payloadView(payload: unknown, skip: string[] = []): PayloadView {
  const facts: PayloadView['facts'] = [];
  const tables: PayloadTable[] = [];
  if (!isObject(payload as Json)) return { facts, tables };
  for (const [key, value] of Object.entries(payload as { [key: string]: Json })) {
    if (skip.includes(key)) continue;
    if (Array.isArray(value) && value.length > 0 && value.every(isObject)) {
      const rows = value as Array<{ [key: string]: Json }>;
      const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !skip.includes(k));
      tables.push({ title: labelOf(key), columns: keys.map(labelOf), rows: rows.map((r) => keys.map((k) => scalar(k, r[k] ?? null))) });
    } else if (isObject(value)) {
      for (const [k, v] of Object.entries(value)) {
        if (!skip.includes(k)) facts.push({ label: `${labelOf(key)} · ${labelOf(k).toLowerCase()}`, value: scalar(k, v) });
      }
    } else {
      facts.push({ label: labelOf(key), value: scalar(key, value) });
    }
  }
  return { facts, tables };
}
