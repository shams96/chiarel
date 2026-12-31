# CHIAREL

Skincare e-commerce: Next.js 15 (App Router), Prisma on Postgres, Stripe, Tailwind, Vitest.
Pre-launch: pre-order only. This repo is public, so nothing secret goes in a file, a commit message or a PR.

## Commands

- `npm run dev -- -p 4600` (the port in `.claude/launch.json`)
- Before a PR, the same checks CI runs: `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`.
  The required GitHub check is named `check`.
- Local database: `npm run db:dev:start` (Docker container `chiarel-postgres`, port 5434), then `npm run db:migrate` and `npm run db:seed`.
- The Prisma CLI does not read `.env.local`. Export `DATABASE_URL` and `DIRECT_URL` from it first, and confirm the host is localhost before any migration command.
- `npm run db:prod:status` reads the production database. Read-only commands only.

## Shipping

- `main` is protected: pull request plus a green `check`. Never merge around CI.
- Hostinger deploys `main` automatically (allow 5 to 10 minutes). Afterwards, `/api/health` should show a small `uptimeSeconds` (a fresh process). Hostinger can keep serving the old build.
- Production schema has drifted from the migrations twice. Any migration needs a drift diff against production,
  the owner's explicit go, and `prisma migrate deploy` run before the code that reads the new columns merges.
  Details in `.claude/rules/prisma-migrations.md`.
- The production Stripe key is a test key until launch. Going live is a separate step the owner does in the hosting panel.
  Never enter card details anywhere; the owner enters test cards on Stripe's own page.
- Never use the Hostinger connector's environment-variable replace tool. It replaces the whole set. Add or change variables one at a time through the panel.
- Mail: `/api/health?mail=1` reports booleans for whether SMTP is configured, never values.

## Working here

- The owner's main checkout can be on a stale branch with many untracked files. Do work in a worktree:
  `git worktree add ../_wt-<name> -b <branch> origin/main`.
  `.worktreeinclude` copies `.env.local` into it. `.env` is never copied: it holds production credentials.
- Many source files use CRLF line endings. Keep each file's existing endings; do not reformat whole files.
- Non-trivial features go through `claudedocs/specs/<feature>/` (SPEC, PLAN, TASKS, CONVERGE), principles in
  `claudedocs/specs/CONSTITUTION.md`. Runbooks live in `claudedocs/runbooks/`, foundation docs in `claudedocs/foundation/`.
- Claude Code is the only agent used here. Skills live in `.claude/skills/`; there is no `.agents/` or `.codex/` copy.
- `.trail/learnings/` records decisions and dead ends from earlier sessions. Read the relevant ones before a large change.

## Brand and copy

Rules for what the site may say are in `.claude/rules/copy-claims.md` and load when you edit pages or copy.

- The name is CHIAREL. "Chiarelle" is a retired name: never write it.
- `components/Footer.tsx` is not to be edited without the owner asking.
- A visual change applies site-wide through the shared style, not as a one-page tweak.
