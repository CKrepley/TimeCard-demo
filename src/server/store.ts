export type StampKind = "LUNCH" | "BREAK";

export type StampRow = {
  id: string;
  entryId: string;
  kind: StampKind;
  start: Date;
  end: Date | null;
};

export type EntryRow = {
  id: string;
  clockIn: Date;
  clockOut: Date | null;
  note: string | null;
  stamps: StampRow[];
};

export type NewEntry = {
  clockIn: Date;
  clockOut?: Date | null;
  note?: string | null;
  stamps?: { kind: StampKind; start: Date; end: Date }[];
};

/** Primitive persistence operations; business rules live in the router. */
export interface Store {
  mode: "memory";
  list(): Promise<EntryRow[]>;
  findOpen(): Promise<EntryRow | null>;
  createEntry(input: NewEntry): Promise<void>;
  closeEntry(id: string, at: Date): Promise<void>;
  createStamp(entryId: string, kind: StampKind, start: Date): Promise<void>;
  closeStamp(id: string, at: Date): Promise<void>;
  remove(id: string): Promise<void>;
}

const MAX_SESSIONS = 200;
const MAX_ENTRIES = 500;
const sessions = new Map<string, EntryRow[]>();

function rowsFor(sessionId: string): EntryRow[] {
  let rows = sessions.get(sessionId);
  if (!rows) {
    rows = [];
    // Bound memory: evict the oldest session once the cap is reached.
    if (sessions.size >= MAX_SESSIONS) {
      const oldest = sessions.keys().next().value;
      if (oldest !== undefined) sessions.delete(oldest);
    }
  } else {
    sessions.delete(sessionId); // re-insert so recently used sessions stay last
  }
  sessions.set(sessionId, rows);
  return rows;
}

/** Demo store: in memory and private to each visitor's browser session. */
export function getStore(sessionId: string): Store {
  const rows = rowsFor(sessionId);
  const uid = () => crypto.randomUUID();
  return {
    mode: "memory",
    async list() {
      return [...rows].sort(
        (a, b) => b.clockIn.getTime() - a.clockIn.getTime(),
      );
    },
    async findOpen() {
      return rows.find((r) => r.clockOut === null) ?? null;
    },
    async createEntry(i) {
      if (rows.length >= MAX_ENTRIES) throw new Error("Demo entry limit reached.");
      const id = uid();
      rows.push({
        id,
        clockIn: i.clockIn,
        clockOut: i.clockOut ?? null,
        note: i.note ?? null,
        stamps: (i.stamps ?? []).map((s) => ({ ...s, id: uid(), entryId: id })),
      });
    },
    async closeEntry(id, at) {
      const row = rows.find((r) => r.id === id);
      if (!row) return;
      for (const s of row.stamps) s.end ??= at;
      row.clockOut = at;
    },
    async createStamp(entryId, kind, start) {
      rows
        .find((r) => r.id === entryId)
        ?.stamps.push({ id: uid(), entryId, kind, start, end: null });
    },
    async closeStamp(id, at) {
      for (const r of rows) {
        const s = r.stamps.find((x) => x.id === id);
        if (s) s.end = at;
      }
    },
    async remove(id) {
      const i = rows.findIndex((r) => r.id === id);
      if (i >= 0) rows.splice(i, 1);
    },
  };
}
