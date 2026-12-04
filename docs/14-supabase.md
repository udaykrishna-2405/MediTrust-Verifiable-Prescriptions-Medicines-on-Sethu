# 14 · Supabase (hosted Postgres)

MediTrust uses Supabase **only as its Postgres database**. Logins stay ours (email + password +
passkey, decision 011) and Sethu stays the trust layer. No Supabase client library, no anon key in any
app: only the backend talks to the database, through `DATABASE_URL`.

## Set up (once, about 10 minutes)

1. supabase.com → **New project**. Region: **Mumbai (ap-south-1)**. Save the database password in your
   password manager.
2. **Connect** → **Session pooler** → copy the URI (port 5432; works on IPv4 networks, keeps the
   advisory lock and transactions the backend uses). Replace `[YOUR-PASSWORD]`.
3. In your local `.env` only:
   ```bash
   DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
   ```
   TLS turns on automatically for Supabase hosts (`DATABASE_SSL` empty = `require`). For full
   certificate checking, download the CA from Database settings and set `DATABASE_SSL=verify`,
   `DATABASE_CA_CERT=./prod-ca-2021.crt` (keep the file out of Git).
4. Create the tables and the demo data:
   ```bash
   npm run db:check -w @meditrust/backend   # Host … (Supabase), TLS on
   npm run db:init  -w @meditrust/backend   # 25 tables, RLS on every one
   npm run seed     -w @meditrust/backend   # demo accounts, licences, health IDs, batches
   npm run db:check -w @meditrust/backend   # 25 tables, 9 accounts, RLS on for every table
   ```
5. `npm run dev:all` — the apps now read and write Supabase.

## Rules

- **RLS is on for every table with no policies**, so Supabase's anon and authenticated keys read
  nothing. Only the backend's `postgres` role (which bypasses RLS) uses the data. Don't add policies or
  use the Data API for MediTrust tables.
- Tests wipe their database: `DATABASE_URL_TEST` stays local; the test refuses a Supabase URL.
- `npm run seed -- --reset` wipes and reseeds: fine for a rehearsal project, never on a project
  someone else is demoing from.
- The connection string is a secret: `.env` only, never Git, chat or screenshots. Rotate the database
  password in Supabase if it leaks.
- Free projects pause after a week without activity; open the dashboard and **Restore** before a demo.

## What lives where

| Data | Where |
| --- | --- |
| DIDs, credentials, status, batch assets | Sethu |
| Accounts, passkeys, sessions, counters, audit chain, encrypted files and results | Supabase Postgres |
| Lab PDFs (decrypted) | Only in the patient's browser, never stored |
