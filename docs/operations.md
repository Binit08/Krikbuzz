# Deployment and operations

## Deployment shape

The root `Dockerfile` builds the web app using Node 24 and starts
`npm start`. The container requires `DATABASE_URL`; configure optional Redis,
Gemini, and Web Push variables in the deployment environment as needed.
PostgreSQL must be reachable before the app starts because startup applies
schema setup and initializes the match.

The app listens on `HOST` and `PORT`; Railway supplies the port in production.
The Docker image runs as the non-root `node` user.

## Railway topology

The production web service runs two replicas in Singapore. Each replica
serves the same app and runs its own simulator loop and background workers.

```mermaid
flowchart TB
    fan["Browser"] <-->|HTTPS and WSS| edge["Railway public domain"]
    subgraph web["Krikbuzz Web"]
        a["Node replica A"]
        b["Node replica B"]
    end
    edge <--> a
    edge <--> b
    a <--> pg[("PostgreSQL")]
    b <--> pg
    a <-.-> redis[("Redis")]
    b <-.-> redis
    classDef core fill:#d9f9b0,stroke:#39601c,color:#152c0c
    class pg core
```

Both replicas share one match clock. A database row lock lets only one
advance a delivery. Redis carries optional wake-up messages. Railway checks
`/api/health` before routing traffic to a release. The documentation site
runs separately on GitHub Pages.

## Deploying to Railway

Deploy from the repository root and target the intended service/environment
explicitly when the project has more than one service:

```sh
railway up --service <web-service> --environment <environment> \
  --detach -m "Describe the release"
```

An upload or queued state is not a successful release. Follow the exact
deployment ID until Railway reports `SUCCESS`; report `FAILED`, `CRASHED`,
`NEEDS_APPROVAL`, or other terminal states accurately. A deployment list
example:

```sh
railway deployment list --service <web-service> \
  --environment <environment> --json
```

After success, verify the production readiness endpoint:

```sh
curl -fsS https://krikbuzz-web-production.up.railway.app/api/health
```

The health endpoint checks PostgreSQL. It does not prove that optional Gemini,
Redis, or Web Push integrations are healthy.

## Health and diagnostics

- `GET /api/health` returns `{"status":"ok"}` only if PostgreSQL answers
  `SELECT 1`.
- The admin diagnostics screen and `GET /api/admin/metrics` show recently
  reported instance health, connected viewers, replay and latency metrics,
  queues, Redis state, and AI configuration.
- Server logs are JSON for delivery timing events (`ball_commit`,
  `ball_broadcast`) and human-readable for startup/worker failures.
- Database state is authoritative; Redis is optional and its unavailability
  should not stop single-instance match delivery.

## Backup and retention

The application does not create database backups or enforce a delivery-log
retention window. Use the database provider's backup and restore features and
test restore procedures independently. The append-only ball history grows over
time; plan an archival policy before operating a long-lived high-volume
deployment.

Do not remove the PostgreSQL volume as a deployment cleanup step. It contains
the current match, user accounts, predictions, and history.

## Safe release checklist

1. Confirm the working tree is clean and the intended changes are committed.
2. Build and run the relevant tests before uploading.
3. Target the web service and correct environment explicitly.
4. Record the deployment ID and wait for `SUCCESS`.
5. Check `/api/health` and inspect runtime logs if the service does not become
   healthy.
6. Confirm a live socket, predictions, and any enabled optional integrations
   with a deliberate smoke test.
