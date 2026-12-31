---
paths:
  - "prisma/**"
---

# Database migrations

- Migrations are additive by default. A `DROP`, `TRUNCATE`, a column type change or a `DELETE` of data needs the owner's explicit go.
  Foreign keys written `ON DELETE SET NULL` or `RESTRICT` are not data deletion.
- Folder name: `prisma/migrations/YYYYMMDDHHMMSS_snake_case/migration.sql`.
- `prisma migrate dev` needs an interactive shell and fails without one. Generate the SQL instead:
  `prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`
  (with the local `DATABASE_URL` exported), save it as the migration, then apply it locally with `prisma migrate deploy`.
- `prisma format` realigns existing models. Read the diff so only intended lines changed.
- Production, in this order:
  1. `prisma migrate diff --from-url <production direct URL> --to-schema-datamodel prisma/schema.prisma --script`.
     The output must equal the migration file. Anything extra is drift: stop and tell the owner.
  2. The owner says go.
  3. `prisma migrate deploy` against production, before the code that needs the new columns is merged.
- The production URL is in the owner's `.env`. Never print it, log it or paste it into a file, commit or PR.
