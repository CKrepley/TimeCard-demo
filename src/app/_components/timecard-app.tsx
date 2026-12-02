"use client";

import { useEffect, useMemo, useState } from "react";

import { api } from "~/trpc/react";
import {
  fmtDec,
  fmtHM,
  grossMs,
  stampMs,
  summarize,
  toHours,
  workedMs,
  type EntryDTO,
  type Totals,
} from "~/lib/time";
import { ThemeToggle } from "./theme-toggle";

const WEEK_TARGET_HOURS = 40;

const dateFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
});
const timeFmt = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

function useNow(intervalMs: number) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function TimeCardApp() {
  const now = useNow(5_000);
  const utils = api.useUtils();
  const [error, setError] = useState<string | null>(null);

  const storage = api.timecard.storage.useQuery();
  const list = api.timecard.list.useQuery();

  const mutationOpts = {
    onMutate: () => setError(null),
    onError: (e: { message: string }) => setError(e.message),
    onSettled: () => utils.timecard.list.invalidate(),
  };
  const clockIn = api.timecard.clockIn.useMutation(mutationOpts);
  const clockOut = api.timecard.clockOut.useMutation(mutationOpts);
  const startStamp = api.timecard.startStamp.useMutation(mutationOpts);
  const endStamp = api.timecard.endStamp.useMutation(mutationOpts);
  const addManual = api.timecard.addManual.useMutation(mutationOpts);
  const remove = api.timecard.remove.useMutation(mutationOpts);

  const entries = useMemo<EntryDTO[]>(() => list.data ?? [], [list.data]);
  const open = entries.find((e) => e.clockOut === null) ?? null;
  const openStamp = open?.stamps.find((s) => s.end === null) ?? null;
  const busy =
    clockIn.isPending ||
    clockOut.isPending ||
    startStamp.isPending ||
    endStamp.isPending;

  const summary = useMemo(
    () => (now ? summarize(entries, now) : null),
    [entries, now],
  );

  return (
    <main className="mx-auto w-full max-w-[120rem] px-4 py-5 sm:px-6 sm:py-8 xl:px-10 3xl:py-10">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 3xl:mb-8">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-accent text-accent-fg">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              TimeCard
            </h1>
            <p className="text-sm text-muted">
              {now ? dateFmt.format(now) : " "}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {storage.data === "memory" && (
            <span
              title="Demo: your data is private to this browser and resets when the server restarts."
              className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-lunch"
            >
              Demo mode
            </span>
          )}
          <ThemeToggle />
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12 3xl:gap-6">
        <ClockCard
          now={now}
          open={open}
          openKind={openStamp?.kind ?? null}
          busy={busy || !list.isSuccess}
          onClockIn={() => clockIn.mutate()}
          onClockOut={() => clockOut.mutate()}
          onStart={(kind) => startStamp.mutate({ kind })}
          onEnd={() => endStamp.mutate()}
          className="md:col-span-2 xl:col-span-5"
        />

        <Metrics
          summary={summary}
          className="md:col-span-2 xl:col-span-7"
        />

        <ManualForm
          pending={addManual.isPending}
          onSubmit={(v) => addManual.mutateAsync(v).then(() => true, () => false)}
          className="md:col-span-1 xl:col-span-4"
        />

        <Log
          entries={entries}
          now={now}
          loading={list.isLoading}
          onDelete={(id) => remove.mutate({ id })}
          className="md:col-span-1 xl:col-span-8"
        />
      </div>
    </main>
  );
}

/* ------------------------------ Clock card ------------------------------ */

function ClockCard({
  now,
  open,
  openKind,
  busy,
  onClockIn,
  onClockOut,
  onStart,
  onEnd,
  className,
}: {
  now: Date | null;
  open: EntryDTO | null;
  openKind: "LUNCH" | "BREAK" | null;
  busy: boolean;
  onClockIn: () => void;
  onClockOut: () => void;
  onStart: (k: "LUNCH" | "BREAK") => void;
  onEnd: () => void;
  className?: string;
}) {
  const worked = open && now ? workedMs(open, now) : 0;
  const status = !open
    ? { label: "Off the clock", color: "bg-muted" }
    : openKind === "LUNCH"
      ? { label: "On lunch", color: "bg-lunch" }
      : openKind === "BREAK"
        ? { label: "On break", color: "bg-break" }
        : { label: "Working", color: "bg-ok live-dot" };

  return (
    <section className={`card p-5 sm:p-7 3xl:p-8 ${className ?? ""}`} aria-label="Clock">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-sm font-medium">
          <span className={`size-2.5 rounded-full ${status.color}`} />
          {status.label}
        </span>
        {open && (
          <span className="text-sm text-muted">
            Since {timeFmt.format(open.clockIn)}
          </span>
        )}
      </div>

      <div className="my-6 text-center 3xl:my-8">
        <div
          className="tabular text-[clamp(4rem,16vw,7.5rem)] leading-none font-semibold tracking-tight md:text-[clamp(4rem,8vw,6.5rem)] xl:text-[clamp(4rem,6vw,7rem)]"
          aria-live="off"
        >
          {now ? toHours(worked).toFixed(2) : "0.00"}
        </div>
        <div className="mt-2 text-sm text-muted">
          hours worked this session
          {open && now ? ` · ${fmtHM(worked)}` : ""}
        </div>
      </div>

      {open && now && (
        <dl className="mb-6 grid grid-cols-3 gap-2 text-center">
          <Mini label="Gross" value={fmtDec(grossMs(open, now))} />
          <Mini label="Lunch" value={fmtDec(stampMs(open, now, "LUNCH"))} tone="text-lunch" />
          <Mini label="Breaks" value={fmtDec(stampMs(open, now, "BREAK"))} tone="text-break" />
        </dl>
      )}

      {!open ? (
        <button
          onClick={onClockIn}
          disabled={busy}
          className="min-h-14 w-full rounded-2xl bg-accent text-lg font-semibold text-accent-fg transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
        >
          Clock in
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {openKind ? (
            <button
              onClick={onEnd}
              disabled={busy}
              className="col-span-2 min-h-14 rounded-2xl bg-ok text-lg font-semibold text-bg transition hover:brightness-110 disabled:opacity-50"
            >
              End {openKind === "LUNCH" ? "lunch" : "break"}
            </button>
          ) : (
            <>
              <button
                onClick={() => onStart("LUNCH")}
                disabled={busy}
                className="min-h-12 rounded-2xl border border-lunch/50 bg-lunch/10 font-semibold text-lunch transition hover:bg-lunch/20 disabled:opacity-50"
              >
                Start lunch
              </button>
              <button
                onClick={() => onStart("BREAK")}
                disabled={busy}
                className="min-h-12 rounded-2xl border border-break/50 bg-break/10 font-semibold text-break transition hover:bg-break/20 disabled:opacity-50"
              >
                Start break
              </button>
            </>
          )}
          <button
            onClick={onClockOut}
            disabled={busy}
            className="col-span-2 min-h-12 rounded-2xl border border-danger/50 bg-danger/10 font-semibold text-danger transition hover:bg-danger/20 disabled:opacity-50"
          >
            Clock out
          </button>
        </div>
      )}
    </section>
  );
}

function Mini({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 px-2 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`tabular text-lg font-semibold ${tone ?? ""}`}>{value}</dd>
    </div>
  );
}

/* -------------------------------- Metrics -------------------------------- */

type Summary = ReturnType<typeof summarize>;

function Metrics({ summary, className }: { summary: Summary | null; className?: string }) {
  const weekHours = summary ? toHours(summary.week.worked) : 0;
  const pct = Math.min(100, (weekHours / WEEK_TARGET_HOURS) * 100);

  return (
    <section className={`grid grid-cols-2 content-start gap-3 3xl:gap-5 xl:grid-cols-4 ${className ?? ""}`} aria-label="Totals">
      <Stat label="Today" t={summary?.today} />
      <Stat label="This week" t={summary?.week} />
      <Stat label="This month" t={summary?.month} />
      <Stat label="All time" t={summary?.all} />

      <div className="card col-span-2 p-4 sm:p-5 xl:col-span-2">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-medium text-muted">Week target</h3>
          <span className="tabular text-sm text-muted">
            {weekHours.toFixed(2)} / {WEEK_TARGET_HOURS} h
          </span>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-muted">
          {pct >= 100
            ? "Target reached"
            : `${Math.max(0, WEEK_TARGET_HOURS - weekHours).toFixed(2)} h to go`}
        </p>
      </div>

      <Plain label="Daily average" value={summary ? fmtDec(summary.avgPerDay) : "–"} unit="h / day" />
      <Plain label="Days logged" value={summary ? String(summary.days) : "–"} unit={`${summary?.all.count ?? 0} entries`} />
    </section>
  );
}

function Stat({ label, t }: { label: string; t?: Totals }) {
  return (
    <div className="card p-4 sm:p-5">
      <h3 className="text-sm font-medium text-muted">{label}</h3>
      <div className="tabular mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
        {t ? fmtDec(t.worked) : "–"}
        <span className="ml-1 text-sm font-normal text-muted">h</span>
      </div>
      <div className="tabular mt-2 flex flex-wrap gap-x-3 text-xs text-muted">
        <span className="text-lunch">Lunch {t ? fmtDec(t.lunch) : "–"}</span>
        <span className="text-break">Breaks {t ? fmtDec(t.breaks) : "–"}</span>
      </div>
    </div>
  );
}

function Plain({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="card p-4 sm:p-5">
      <h3 className="text-sm font-medium text-muted">{label}</h3>
      <div className="tabular mt-1 text-3xl font-semibold tracking-tight">{value}</div>
      <div className="mt-2 text-xs text-muted">{unit}</div>
    </div>
  );
}

/* ------------------------------ Manual entry ------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function ManualForm({
  pending,
  onSubmit,
  className,
}: {
  pending: boolean;
  onSubmit: (v: {
    clockIn: Date;
    clockOut: Date;
    lunchMinutes: number;
    breakMinutes: number;
    note?: string;
  }) => Promise<boolean>;
  className?: string;
}) {
  const [date, setDate] = useState("");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [lunch, setLunch] = useState(30);
  const [brk, setBrk] = useState(0);
  const [note, setNote] = useState("");

  useEffect(() => setDate(todayStr()), []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clockIn = new Date(`${date}T${start}`);
    let clockOut = new Date(`${date}T${end}`);
    if (clockOut <= clockIn) clockOut = new Date(clockOut.getTime() + 86_400_000); // overnight
    const ok = await onSubmit({
      clockIn,
      clockOut,
      lunchMinutes: lunch,
      breakMinutes: brk,
      note: note || undefined,
    });
    if (ok) setNote("");
  };

  return (
    <form onSubmit={submit} className={`card p-5 sm:p-6 ${className ?? ""}`}>
      <h2 className="text-lg font-semibold">Add time</h2>
      <p className="mb-4 text-sm text-muted">Enter a past shift manually.</p>
      <div className="grid grid-cols-2 gap-3">
        <Label className="col-span-2" text="Date">
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="field" />
        </Label>
        <Label text="Start">
          <input type="time" required value={start} onChange={(e) => setStart(e.target.value)} className="field" />
        </Label>
        <Label text="End">
          <input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} className="field" />
        </Label>
        <Label text="Lunch (min)">
          <input type="number" min={0} max={720} step={5} value={lunch} onChange={(e) => setLunch(Number(e.target.value) || 0)} className="field" />
        </Label>
        <Label text="Breaks (min)">
          <input type="number" min={0} max={720} step={5} value={brk} onChange={(e) => setBrk(Number(e.target.value) || 0)} className="field" />
        </Label>
        <Label className="col-span-2" text="Note (optional)">
          <input type="text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className="field" />
        </Label>
      </div>
      <button
        type="submit"
        disabled={pending || !date}
        className="mt-4 min-h-12 w-full rounded-xl bg-accent font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-50"
      >
        {pending ? "Saving…" : "Add entry"}
      </button>
    </form>
  );
}

function Label({ text, className, children }: { text: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`flex flex-col gap-1 text-sm text-muted ${className ?? ""}`}>
      {text}
      {children}
    </label>
  );
}

/* ----------------------------------- Log ----------------------------------- */

const COLS = "md:grid-cols-[1.3fr_0.9fr_0.9fr_0.7fr_0.7fr_0.9fr_auto]";

function Log({
  entries,
  now,
  loading,
  onDelete,
  className,
}: {
  entries: EntryDTO[];
  now: Date | null;
  loading: boolean;
  onDelete: (id: string) => void;
  className?: string;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <section className={`card p-5 sm:p-6 ${className ?? ""}`} aria-label="Time log">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Log</h2>
        <span className="text-sm text-muted">{entries.length} entries · hours in decimal</span>
      </div>

      <div className={`hidden gap-3 border-b border-line px-3 pb-2 text-xs font-medium tracking-wide text-muted uppercase md:grid ${COLS}`}>
        <span>Date</span>
        <span>In</span>
        <span>Out</span>
        <span>Lunch</span>
        <span>Breaks</span>
        <span>Worked</span>
        <span className="w-16" />
      </div>

      {loading || !now ? (
        <p className="py-10 text-center text-muted">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="py-10 text-center text-muted">
          No time logged yet. Clock in or add a past shift.
        </p>
      ) : (
        <ul className="max-h-[36rem] divide-y divide-line overflow-y-auto">
          {entries.map((e) => (
            <li
              key={e.id}
              className={`grid grid-cols-3 items-center gap-x-3 gap-y-1 px-3 py-3 md:gap-y-0 ${COLS}`}
            >
              <div className="col-span-3 md:col-span-1">
                <div className="font-medium">{dateFmt.format(e.clockIn)}</div>
                {e.note && <div className="truncate text-xs text-muted">{e.note}</div>}
              </div>
              <Cell label="In">{timeFmt.format(e.clockIn)}</Cell>
              <Cell label="Out">
                {e.clockOut ? (
                  timeFmt.format(e.clockOut)
                ) : (
                  <span className="text-ok">Active</span>
                )}
              </Cell>
              <Cell label="Lunch" tone="text-lunch">{fmtDec(stampMs(e, now, "LUNCH"))}</Cell>
              <Cell label="Breaks" tone="text-break">{fmtDec(stampMs(e, now, "BREAK"))}</Cell>
              <Cell label="Worked" strong>{fmtDec(workedMs(e, now))} h</Cell>
              <div className="flex justify-end">
                {confirming === e.id ? (
                  <button
                    onClick={() => {
                      onDelete(e.id);
                      setConfirming(null);
                    }}
                    onBlur={() => setConfirming(null)}
                    autoFocus
                    className="min-h-9 rounded-lg bg-danger px-3 text-sm font-medium text-bg"
                  >
                    Confirm
                  </button>
                ) : (
                  <button
                    onClick={() => setConfirming(e.id)}
                    aria-label={`Delete entry from ${dateFmt.format(e.clockIn)}`}
                    className="min-h-9 rounded-lg px-3 text-sm text-muted hover:bg-surface-2 hover:text-danger"
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Cell({
  label,
  tone,
  strong,
  children,
}: {
  label: string;
  tone?: string;
  strong?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`tabular ${tone ?? ""} ${strong ? "font-semibold" : ""}`}>
      <span className="block text-xs text-muted md:hidden">{label}</span>
      {children}
    </div>
  );
}
