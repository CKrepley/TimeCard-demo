# TimeCard (demo)

A small time card app: clock in/out, lunch and break stamps, live decimal hours, totals, manual entries, and light/dark/system themes.

This is the **demo edition** — no password and no database.

- Each visitor gets a private, in-memory time card (keyed by a random id kept in their browser's `localStorage`).
- Data is temporary and is lost when the server restarts. Don't enter anything sensitive.

Built with Next.js, tRPC, Tailwind CSS and TypeScript (T3 stack).

## Run locally

```bash
npm install
npm run dev   # http://localhost:3001
```

## Deploy

Deploys to Vercel with no configuration or environment variables.
