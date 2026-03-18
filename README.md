# CodeHorse

CodeHorse is an AI-assisted code review and repository intelligence platform. It connects to your GitHub repositories, indexes the codebase with Pinecone-powered RAG, and uses Gemini-backed reviewers to leave detailed comments on pull requests while surfacing personal activity insights inside a Next.js dashboard.

## Why it exists
- Eliminate the wait for code reviews by automatically posting actionable AI feedback on every PR.
- Keep a personal overview of commits, pull requests, and generated reviews via an activity dashboard.
- Centralize repository management (connect/disconnect, usage tracking) without leaving the browser.
- Blend contextual retrieval, structured review prompts, and GitHub webhooks so feedback stays relevant to the codebase.

## Feature highlights
- **Dashboard analytics**: Charts, contribution graph, and counters for repos, commits, PRs, and AI reviews ([app/dashboard](app/dashboard/page.tsx)).
- **Repository manager**: Infinite-scroll view of GitHub repos with one-click connect that provisions webhooks and triggers indexing jobs ([app/dashboard/repository/page.tsx]).
- **AI review history**: Access recently generated reviews, status, and deep links back to GitHub ([app/dashboard/reviews/page.tsx]).
- **Background jobs with Inngest**: `repository.connected` events stream files into Pinecone; `pr.review.requested` events fetch diffs, RAG context, and post Gemini reviews back to GitHub ([inngest/functions](inngest/functions/index.ts)).
- **Stack**: Next.js App Router (16), React 19, TypeScript, Prisma + PostgreSQL, BetterAuth (GitHub OAuth), Pinecone, Inngest, TanStack Query, Tailwind CSS 4.

## Prerequisites
- Node.js 20+
- PostgreSQL database URL (Neon, Supabase, etc.)
- Pinecone index (dimensions must match your embeddings config)
- GitHub OAuth app (for BetterAuth) and GitHub App/webhook secret for PR events
- Optional: `ngrok` or similar tunnel so GitHub can reach your local `/api/webhooks/github`

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_BASE_URL` | ✅ | Public origin used for auth redirects and webhook URLs. |
| `BETTER_AUTH_URL` | ✅ | Same as base URL unless proxied; consumed by the BetterAuth client. |
| `DATABASE_URL` | ✅ | PostgreSQL connection string used by Prisma. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | ✅ (prod) | GitHub OAuth credentials for production. |
| `GITHUB_CLIENT_ID_DEV` / `GITHUB_CLIENT_SECRET_DEV` | ✅ (dev) | Separate OAuth creds for local development. |
| `PINECONE_DB_API_KEY` | ✅ | API key used to talk to your Pinecone index. |

> Tip: keep `NEXT_PUBLIC_APP_BASE_URL` and `BETTER_AUTH_URL` in sync (`http://localhost:3000` during development). Update GitHub OAuth callback + homepage URLs whenever you change tunnels or deploy to Vercel.

## Local development

```bash
# Install deps & generate the Prisma client
npm install

# Apply database schema (creates tables + seed state if configured)
npx prisma migrate dev

# Run the Next.js dev server
npm run dev

# In another terminal, start the Inngest dev server for background jobs
npx inngest dev

# (Optional) expose the app publicly so GitHub can deliver webhooks
ngrok http 3000
```

- Connecting a repo from the dashboard will call GitHub, store metadata in Prisma, enqueue `repository.connected`, and immediately start Pinecone indexing.
- Opening or updating a PR will hit the `/api/webhooks/github` route, fire `pr.review.requested`, gather diff/context, generate the Gemini review, post it back to GitHub, and persist the review in PostgreSQL for the dashboard.

## Project structure

```
app/                # Next.js App Router routes (auth, dashboard, API handlers)
components/         # Reusable UI primitives (Radix-based)
lib/                # Auth, DB, Pinecone clients, shared utilities
module/             # Domain modules (github integration, AI/RAG utils, dashboard)
inngest/            # Background functions for indexing + review generation
prisma/             # Prisma schema and migrations
```

## Deployment notes
- Set `NEXT_PUBLIC_APP_BASE_URL` and `BETTER_AUTH_URL` to your production domain before deploying to Vercel.
- Recreate the GitHub OAuth + webhook URLs inside your GitHub app to point at the live domain.
- Provision the same Pinecone index + PostgreSQL database that you used locally; run `npx prisma migrate deploy` as part of your CI/CD workflow.
