export type StampDTO = {
  id: string;
  kind: "LUNCH" | "BREAK";
  start: Date;
  end: Date | null;
};

export type EntryDTO = {
  id: string;
  clockIn: Date;
  clockOut: Date | null;
  note: string | null;
  stamps: StampDTO[];
};

const HOUR = 3_600_000;
const span = (a: Date, b: Date) => Math.max(0, b.getTime() - a.getTime());

export const stampMs = (e: EntryDTO, now: Date, kind?: StampDTO["kind"]) =>
  e.stamps
    .filter((s) => !kind || s.kind === kind)
    .reduce((sum, s) => sum + span(s.start, s.end ?? now), 0);

export const grossMs = (e: EntryDTO, now: Date) =>
  span(e.clockIn, e.clockOut ?? now);

export const workedMs = (e: EntryDTO, now: Date) =>
  Math.max(0, grossMs(e, now) - stampMs(e, now));

export const toHours = (ms: number) => ms / HOUR;
export const fmtDec = (ms: number) => toHours(ms).toFixed(2);

export function fmtHM(ms: number) {
  const m = Math.floor(ms / 60_000);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Weeks start on Monday. */
export function startOfWeek(d: Date) {
  const s = startOfDay(d);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
}

export const startOfMonth = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), 1);

export type Totals = { worked: number; lunch: number; breaks: number; count: number };

function totalsFor(entries: EntryDTO[], now: Date): Totals {
  return entries.reduce<Totals>(
    (t, e) => ({
      worked: t.worked + workedMs(e, now),
      lunch: t.lunch + stampMs(e, now, "LUNCH"),
      breaks: t.breaks + stampMs(e, now, "BREAK"),
      count: t.count + 1,
    }),
    { worked: 0, lunch: 0, breaks: 0, count: 0 },
  );
}

/** Entries are attributed to the day/week/month they were clocked in. */
export function summarize(entries: EntryDTO[], now: Date) {
  const since = (from: Date) =>
    totalsFor(
      entries.filter((e) => e.clockIn >= from),
      now,
    );
  const all = totalsFor(entries, now);
  const days = new Set(entries.map((e) => startOfDay(e.clockIn).getTime())).size;
  return {
    today: since(startOfDay(now)),
    week: since(startOfWeek(now)),
    month: since(startOfMonth(now)),
    all,
    avgPerDay: days ? all.worked / days : 0,
    days,
  };
}
