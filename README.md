# Dispatch Lab · Webhook Relay

A student reliability lab for experimenting with duplicate delivery, retries, dead letters and replay. It is not a general-purpose webhook relay: the only receiver is a bundled simulator, and there is no external delivery or public ingestion endpoint.

## Try the public demo

Run the **Outage drill**. The simulator returns a 503, and the first retry is scheduled 5 virtual seconds later. Run three more attempts while it stays offline, and the event goes to the dead-letter queue. Restore the receiver, replay the same event ID, and run the next attempt. Then send a duplicate and confirm that there is still one job and no extra attempt.

The public UI uses only bundled assets and browser memory. There is no login, live network delivery, browser database connection, analytics, or real data. Reload to reset. All times and status codes are simulated.

## Local quickstart

Requires Node.js 24 or later.

    npm ci
    npm test
    npm run build
    npm run dev

Then open http://localhost:4173. The build emits the static demo into `dist/`.

## How it works

- A synthetic event has a demo ID, one of two known event types and a synthetic flag. The same ID and type is a no-op; conflicting event types for the same ID are rejected.
- A failure waits 5, 20, then 60 simulated seconds. The fourth failed attempt dead-letters the job. Explicit replay retains the original event ID, preserves its attempt history, and starts a separate cycle.
- The browser and server-side CLI share the same deterministic state machine. The lab is deliberately bounded to 30 jobs and 5 cycles per job. Successful work cannot enter replay.
- When used with PostgreSQL, the CLI locks a single isolated lab row in a transaction and commits the queue and append-only attempt history together. This makes restarts and concurrent writes straightforward to validate, but the single row is a deliberate throughput trade-off, not a production scheduler. The clock advances only when requested; there are no external side effects.

## Optional durable Supabase lab

Use a dedicated Supabase project or test database, not an existing production app. There is no hosted database behind the public Pages demo.

1. In the dedicated project, apply only `supabase/migrations/0001_relay.sql`. It creates a non-public schema, enables row-level security with no public policies, and initializes one lab row. Do not expose the schema via the Data API. A server-side role must be authorized to query the lab.
2. Use the PostgreSQL connection information from the project's **Connect** panel. Configure `DATABASE_URL` privately in your terminal, without SSL options in the URL, and set `SUPABASE_CA_FILE` to the project CA certificate downloaded from the Supabase dashboard. The CLI verifies TLS. Set a separate `RELAY_SIGNING_SECRET` of at least 32 bytes locally. Never commit or expose any of these settings; the static build does not use them.
3. Run the lab CLI:

       npm run relay -- status
       npm run relay -- receiver unavailable
       npm run relay -- sample demo-order-1
       npm run relay -- tick 85
       npm run relay -- receiver healthy
       npm run relay -- replay demo-order-1
       npm run relay -- tick 0

A signed envelope can also be read from a local file using `receive`. Its JSON contains exact string fields `body` (the serialized synthetic event) and `signature` (HMAC-SHA-256 hex). The signing secret never belongs in an envelope. The CLI uses Node's standard cryptography library, checks the signature before reading the event, and never starts a listening HTTP endpoint. Duplicate IDs are enforced in durable state. This is a synthetic lab protocol, not a production signed-webhook protocol.

## Tests

Node tests cover backoff boundaries, recovery, deduplication, conflict rejection, dead-letter/replay, invalid signatures and strict synthetic input. The PostgreSQL test applies the real migration to isolated PGlite (embedded PostgreSQL), reopens the database from disk and confirms that attempts persist. It also checks access denial for a nonmember role. Supabase deployment and networking are not required for local tests.
