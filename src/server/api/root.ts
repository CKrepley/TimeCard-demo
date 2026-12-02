import { timecardRouter } from "~/server/api/routers/timecard";
import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";

/** Primary router; add new routers from /api/routers here. */
export const appRouter = createTRPCRouter({
  timecard: timecardRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
