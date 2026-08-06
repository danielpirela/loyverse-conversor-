# Loyverse Pricing Desk

A local operations dashboard for keeping USD as the source of truth, previewing
BCV USD-to-VES prices, and synchronizing approved VES values to Loyverse.

## What it does

- Stores editable USD cost and price values locally.
- Stores one BCV rate per calendar day and previews VES amounts in the browser.
- Uses decimal math for USD x rate and rounds VES half-up to two decimal places.
- Reads existing Loyverse items with paginated `GET /items`, but persists and reports
  only new variants, changed metadata, or safe fills for empty local USD values.
- Imports valid cost and fixed-price values only into empty local USD fields. Composite
  cost is derived only when every component cost and quantity is available.
- Runs one Loyverse item update at a time with a 1.25 second minimum interval.
- Records a rate snapshot, calculated values, idempotency key, request context,
  and an outcome for every catalog variant.
- Does not automatically retry an uncertain POST result. Review the item in
  Loyverse first, then start a new run if a retry is appropriate.

## Local setup

Prerequisites: Node.js 22 or newer, pnpm, Docker, and the Supabase CLI.

1. Install dependencies.

   ```bash
   pnpm install
   ```

2. Create an untracked local environment file from the names-only template.

   ```bash
   cp .env.example .env.local
   ```

3. Start this project's isolated local Supabase stack. It uses API port `55321`
   rather than the Supabase default. Use the local CLI output to fill the
   corresponding service-role key in `.env.local`; never commit that file.

   ```bash
   supabase start
   ```

4. Apply migrations and reset local data whenever a clean database is needed.

   ```bash
   supabase db reset --local
   ```

5. Regenerate the typed local database contract after migrations change.

   ```bash
   pnpm supabase:types
   ```

6. Run the application.

   ```bash
   pnpm dev
   ```

The required environment variable names are listed in `.env.example`:
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `LOYVERSE_API_TOKEN`.
Set `SUPABASE_URL=http://127.0.0.1:55321` for this local stack.

### Local Supabase ports

| Service | Port |
| --- | ---: |
| Shadow database | `55320` |
| API and Auth | `55321` |
| PostgreSQL | `55322` |
| Studio | `55323` |
| Local email viewer | `55324` |
| Analytics | `55327` |

## Code quality

Biome formats TypeScript, TSX, JSON, and CSS; it also organizes imports and
runs the project's lint rules.

```bash
pnpm format        # Apply safe formatting, lint fixes, and import organization.
pnpm format:check  # Check formatting without writing files.
pnpm lint          # Run Biome lint rules without writing files.
pnpm check         # Run Biome format, lint, and assist checks for CI.
```

## Safe workflow

1. Use **Import catalog from Loyverse** only when you choose to populate the
   new local database. It is never automatic.
2. Save the USD source cost and price for each imported item.
3. Save the BCV rate for the selected date, then use **Recalculate preview**.
4. Review the VES columns and readiness badges.
5. Choose **Sync to Loyverse**, review the confirmation dialog, and explicitly
   confirm the run.

The browser never receives the Supabase service-role key or the Loyverse token.
All database access and all Loyverse requests run through TanStack Start server
functions. The local Supabase migration enables RLS and intentionally defines no
permissive public policies; the server uses the local service-role key only.

## Verification

```bash
pnpm format:check
pnpm typecheck
pnpm lint
pnpm check
pnpm test
pnpm build
```

Unit tests cover decimal parsing, half-up rounding, incremental catalog selection,
composite cost derivation, and safe Loyverse update mapping. They do not call
Loyverse. A local Supabase/Docker runtime is only needed to run the
migration-backed dashboard end to end.
