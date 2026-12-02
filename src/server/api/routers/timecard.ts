import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";

const kind = z.enum(["LUNCH", "BREAK"]);
const MIN = 60_000;

export const timecardRouter = createTRPCRouter({
  /** "database" when Postgres is attached, "memory" for the temporary test ctx.store. */
  storage: publicProcedure.query(({ ctx }) => ctx.store.mode),

  list: publicProcedure.query(({ ctx }) => ctx.store.list()),

  clockIn: publicProcedure.mutation(async ({ ctx }) => {
    if (await ctx.store.findOpen()) {
      throw new TRPCError({ code: "CONFLICT", message: "Already clocked in." });
    }
    await ctx.store.createEntry({ clockIn: new Date() });
  }),

  clockOut: publicProcedure.mutation(async ({ ctx }) => {
    const open = await ctx.store.findOpen();
    if (!open) {
      throw new TRPCError({ code: "CONFLICT", message: "Not clocked in." });
    }
    await ctx.store.closeEntry(open.id, new Date());
  }),

  startStamp: publicProcedure
    .input(z.object({ kind }))
    .mutation(async ({ ctx, input }) => {
      const open = await ctx.store.findOpen();
      if (!open) {
        throw new TRPCError({ code: "CONFLICT", message: "Clock in first." });
      }
      if (open.stamps.some((s) => s.end === null)) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "End your current lunch/break first.",
        });
      }
      await ctx.store.createStamp(open.id, input.kind, new Date());
    }),

  endStamp: publicProcedure.mutation(async ({ ctx }) => {
    const open = await ctx.store.findOpen();
    const stamp = open?.stamps.find((s) => s.end === null);
    if (!stamp) {
      throw new TRPCError({ code: "CONFLICT", message: "Nothing to end." });
    }
    await ctx.store.closeStamp(stamp.id, new Date());
  }),

  addManual: publicProcedure
    .input(
      z.object({
        clockIn: z.date(),
        clockOut: z.date(),
        lunchMinutes: z.number().int().min(0).max(720),
        breakMinutes: z.number().int().min(0).max(720),
        note: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const span = input.clockOut.getTime() - input.clockIn.getTime();
      const off = (input.lunchMinutes + input.breakMinutes) * MIN;
      if (span <= 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "End must be after start.",
        });
      }
      if (off >= span) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Lunch + breaks must be shorter than the shift.",
        });
      }
      // Centre the off-clock time inside the shift: breaks first, then lunch.
      let cursor = input.clockIn.getTime() + (span - off) / 2;
      const stamps: { kind: "LUNCH" | "BREAK"; start: Date; end: Date }[] = [];
      for (const [k, mins] of [
        ["BREAK", input.breakMinutes],
        ["LUNCH", input.lunchMinutes],
      ] as const) {
        if (mins <= 0) continue;
        stamps.push({
          kind: k,
          start: new Date(cursor),
          end: new Date(cursor + mins * MIN),
        });
        cursor += mins * MIN;
      }
      await ctx.store.createEntry({
        clockIn: input.clockIn,
        clockOut: input.clockOut,
        note: input.note?.trim() ?? null,
        stamps,
      });
    }),

  remove: publicProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ ctx, input }) => ctx.store.remove(input.id)),
});
