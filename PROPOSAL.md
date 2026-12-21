# Krikbuzz Live — Project proposal

**India AI Open 2026 · Round 2 · Full Stack Developer · Solo submission**

**Status** — Proposed for review. No implementation or performance results yet.  
**Submission deadline** — 27 December 2026, 11:59 PM IST. Keep the live link working through at least 31 January 2027.  
**Evaluation** — 50% live project and 50% 20-minute AI walkthrough. The project has 100 core points and up to 30 bonus points, capped at 100.

## 1. Product and scope

A fan opening Krikbuzz on a phone should see the score, match situation and latest delivery immediately. They can listen to the match, predict the next over, talk to other fans or ask a question. After a network interruption, they can return to live play and see what they missed.

| Priority | Deliverables |
|---|---|
| P0 — Required | M1–M7, exact API contract, tested public deployment, documentation and walkthrough preparation |
| P1 — Official extras and signature experiences | Two WebSocket instances, innings summaries, wicket notifications, offline scorecard, voice questions, Radio, Rewind and evidence links |
| P2 — Differentiators | Hindi and Hinglish audio, win probability, momentum and worm charts, what-if scenarios, engineering dashboard and reactions |
| P3 — Polish | Wagon wheel, achievements, prediction streaks, stadium effects and commentary personalities |

Finish and verify each priority before extending scope. If time runs short, cut P3 first, then P2. Keep the permanent simulator available even after integrating a real cricket feed.

## 2. Acceptance criteria and scoring

| Area | Points | What must work on the public link |
|---|---:|---|
| M1 — Authentication | 10 | Signup, login, secure password storage, bearer tokens and server-enforced fan/admin permissions |
| M2 — Live feed | 12 | Stored, sequenced deliveries and correct runs, wickets, legal overs and run rate |
| M3 — Realtime | 20 | Every delivery reaches all 50 test clients within one second. Reconnecting clients receive all missed balls in order before live events |
| M4 — Predictions | 15 | One prediction per fan per over, locked at the start, scored once after the over, with live rankings |
| M5 — Chat | 10 | Persistent match chat, realtime delivery, rate limiting and AI moderation with HTTP 422 for abuse |
| M6 — AI | 18 | One nonblocking AI commentary line per delivery, grounded answers and refusal when data is insufficient |
| M7 and engineering | 15 | Mobile usability, accessibility, loading, empty and error states, contract and unit tests, documentation and incremental commits |

**Good to have** — Redis Pub/Sub across two instances and an AI innings summary with exactly three highlights.  
**Official bonus** — Wicket push notifications, offline PWA scorecard and voice Ask the Match. Spoken commentary is a separate enhancement.

## 3. Fan experience

### Match centre

The first screen shows teams, innings, score, overs, target, runs and balls remaining, current and required run rates, partnership, striker, non-striker, bowler and recent deliveries. Show connection status and a Radio toggle. Keep scores readable while commentary arrives independently.

- **Home** lists live matches and makes the always-live demo easy to find.
- **Live** shows the scoreboard, recent overs and ball-by-ball feed.
- **Scorecard** covers batting, bowling, strike rates, economy, extras, wickets and partnerships.
- **Analytics** compares innings and individual overs.
- **Predictions** shows the open over, available buckets, lock status, results and leaderboard.
- **Fan Zone** contains moderated chat and reactions.
- **AI Assistant** accepts typed or spoken questions and links answers to evidence.
- **Profile and settings** include prediction history, accuracy, language, sound and notification preferences.
- **Admin** provides simulator controls and operational health.

Use match tabs and mobile bottom navigation. Proposed palette uses midnight navy (#080D16), raised surfaces (#111927), lime (#B7FF39), cyan (#36D9FF), primary text (#F8FAFC), muted text (#94A3B8) and wicket red (#FF5263). Check contrast, use tabular score digits, label events beyond color, support keyboard navigation, reduced motion and screen-reader updates. Include loading, empty, error, reconnecting and offline states.

### Access model

Guests can watch, listen and read public scorecards and rankings in incognito. Fans can also predict, chat and ask questions. Admins can manage simulation and view diagnostics. Enforce permissions on the server. Signup creates fans only. Provide logout and protected profile access.

## 4. Cricket and realtime engine

### Always-live demo

Run a continuous two-innings T20 match at match ID `demo`. Schedule a delivery at least every three seconds, including across innings and match restarts. Use one active simulator per match. Persist the toss, teams, batting order, innings, results and match cycle. Keep sequence numbers increasing across cycles so older reconnect cursors still work.

Model dot balls, runs, boundaries, wides, no-balls, free hits, byes, leg byes, wickets, run-outs, strike changes and maidens. Track legal balls separately from delivery sequence. For example, 17 legal balls display as 2.5 overs and run rate uses 17/6 overs. Handle all-out innings, successful chases, ties and automatic restarts. Test each rule and transition.

### Delivery and replay

1. Normalize and validate a provider event. Deduplicate by provider identity.
2. Atomically store the delivery, updated score and pending publication event in PostgreSQL.
3. Publish committed events through Redis to API instances. Fan out only to subscribers of that match.
4. Run commentary, voice, summaries and notifications independently. Keep prediction locking synchronized with the first delivery.
5. On reconnect, subscribe and buffer incoming events, capture the latest committed sequence, then replay stored balls after the client's cursor through that sequence.
6. Merge buffered events in order, discard duplicates and recover gaps from PostgreSQL. Continue live delivery.

A fan reconnecting after sequence 150 when 158 is committed receives 151–158 before 159. Use heartbeats, automatic reconnect and persistent cursors. PostgreSQL remains authoritative if Redis loses a message.

## 5. Predictions and fan chat

### Predictions

Accept a bucket for the next over before its first delivery, including an illegal first ball. Enforce a unique key on user, match cycle, innings and over. Use the same transactional boundary for admission and over start. Include extras in the team runs scored during the over. Settle completed overs once, record points in a ledger and publish updated rankings.

| Predicted / actual | 0–5 | 6–10 | 11+ |
|---|---:|---:|---:|
| 0–5 | 10 | 3 | 0 |
| 6–10 | 3 | 10 | 3 |
| 11+ | 0 | 3 | 10 |

The brief leaves incomplete final overs unspecified. Proposed default for review is to void predictions when an innings ends partway through an over. Document the rule in the UI and tests.

### Chat

Authenticate, validate message length, limit each user to five messages per ten seconds across instances, then moderate with AI. Store and broadcast only approved messages. Return 400 for invalid input, 401 for missing authentication, 422 for abuse and 429 for excess requests. If moderation is unavailable, reject temporarily or hold for review. Test ordinary cricket banter as well as abuse.

## 6. AI experiences

### Krikbuzz Radio

Generate one short AI commentary line for each delivery using only that ball's data. Never describe shot direction, crowd reaction or a milestone as fact without supporting fields. Publish text separately from the score. Retry failed generation and mark temporary fallback text distinctly.

Offer opt-in English audio first. Benchmark Hindi and Hinglish next. Stream short clips, share generated audio across listeners of the same language, reuse suitable clips and cancel stale playback. Use browser speech when supported. Preserve text if voice fails. Provide mute, volume and audio-only controls. Avoid exposing future outcomes to clients.

At a three-second interval the simulator produces 28,800 deliveries per day or 864,000 in 30 days. Benchmark generation cost and latency before selecting providers. Generate speech on demand for active languages and monitor quotas. Keep text commentary running independently.

### Krikbuzz Intelligence

Classify the question, select approved statistics queries, compute values from stored deliveries, then present an answer with scorecard or ball references. Validate numerical claims against the evidence. Restrict retrieval to the requested match and visible deliveries. Never execute arbitrary model-generated SQL. Refuse unsupported questions and test prompt injection.

For example, a question about the leading scorer should return the player's runs and balls faced with a scorecard link. A question about the player's breakfast should receive a clear explanation that match data cannot answer it.

Support microphone input, text fallback and optional spoken answers. At innings end, generate a grounded summary with exactly three highlights, including relevant partnerships, individual performances or turning points.

### Krikbuzz Rewind

After reconnect, restore live state immediately. Use the missed sequence range to calculate deliveries, runs, wickets and boundaries. Offer a short recap, optional narration and links to key moments. Keep the recap separate from the live scoreboard so the fan can return instantly.

### Analytics and scenarios

- Estimate win probability from score, target, wickets, balls remaining and simulated outcomes. Label estimates and document assumptions and limitations.
- Chart scoring momentum, wicket impact, cumulative innings scores and over comparisons.
- Use shot coordinates for a wagon wheel only when available.
- Keep hypothetical calculations separate from actual events. For example, scoring 18 when 54 are required from 30 balls leaves 36 from 24, reducing the required rate from 10.80 to 9.00.

### Offline and notifications

Cache the application shell and last scorecard in IndexedDB. Show the last update time and a stale-data warning offline. Restore the stream on reconnect. Request permission for wicket notifications and use Web Push through a service worker.

## 7. Architecture and stack

Use a TypeScript modular monolith with separate workers and a shared set of contracts.

~~~text
Mobile or desktop
        |
Next.js web app + same-origin routing
        |
HTTP /api and WebSocket /ws
        |
Load balancer -> Fastify API instances 1 and 2
                         |                |
                  Redis Pub/Sub       PostgreSQL
                  and BullMQ          event log + state
                         |                |
                  Simulator and background workers
                         |
                  AI, speech and push providers
~~~

| Layer | Proposed technology |
|---|---|
| Workspace | TypeScript, pnpm workspaces |
| UI | Next.js, React, Tailwind CSS, shadcn/ui, Motion, Lucide, Recharts |
| Client state | Zustand and TanStack Query |
| API | Fastify, ws, Zod, JWT, bcrypt |
| Persistence | PostgreSQL and Prisma |
| Messaging and jobs | Redis Pub/Sub and BullMQ |
| AI | Groq or Gemini behind a provider interface, streaming TTS and browser fallback |
| Offline | IndexedDB, service worker and Web Push |
| Verification | Vitest, Playwright and k6 |
| Delivery | Docker, GitHub Actions and Railway |

### Real cricket integration

The first provider is the simulator. A future adapter translates external teams, match IDs, innings, deliveries and corrections into the same internal format. The engine and UI consume normalized events. Keep provider-specific polling, retries, quotas and mappings inside the adapter.

Plan for duplicate and late deliveries, revised scores, overturned wickets, rain interruptions and simultaneous matches. Reconcile corrections against stored events and recompute affected aggregates. Keep the demo independent. ODI and Test formats require additional rules.

Use `CRICKET_PROVIDER=simulator` initially. A future `real_api` option requires a licensed provider, credentials, adapter implementation and contract tests. Configuration alone cannot provide a live feed. Provider coverage and latency determine which analytics and prediction windows are viable.

### Storage

| Tables | Responsibility |
|---|---|
| users, teams, players | Identity, roles and rosters |
| matches, match_cycles, innings, balls | Stable match identity, repeated games and sequenced deliveries |
| batting_stats, bowling_stats | Rebuildable scorecard aggregates |
| predictions, points_ledger, achievements | Picks, settlement history and rewards |
| chat_messages | Approved match chat |
| commentaries, audio_assets, innings_summaries, ai_interactions | Commentary, speech metadata, recaps and AI reliability measurements |
| push_subscriptions, outbox_events | Push delivery and reliable event publication |

Enforce unique emails, match sequences, provider delivery identities, predictions and settlements. Index replay and leaderboard queries.

### Repository layout

~~~text
apps/
  web/       UI, match tabs, client state and offline support
  api/       auth, matches, predictions, chat, AI, WebSockets and admin
  worker/    simulator, commentary, voice, summaries and notifications
packages/
  cricket-engine/     rules and scoring
  cricket-providers/  simulator and future external adapters
  ai-providers/       model and speech integrations
  database/           schema and migrations
  realtime/           event publication and replay
  contracts/          shared API and event schemas
  shared/             common utilities
  config/             environment validation
tests/                unit, integration, contract, e2e and load
docs/                 decisions, API, testing, AI usage and interview notes
.github/workflows/    CI
README.md
ARCHITECTURE.md
.env.example
docker-compose.yml
~~~

## 8. Required public contract

Preserve these paths, field names and shapes for automated evaluation. Use bearer tokens for protected requests.

| Method | Path | Required data or behaviour |
|---|---|---|
| GET | `/api/health` | `{"status":"ok"}` |
| POST | `/api/auth/signup` | email, password, name → token and user |
| POST | `/api/auth/login` | email, password → token and user |
| GET | `/api/matches` | Include demo |
| GET | `/api/matches/:id/balls?since=<seq>` | `{"balls":[...]}` containing every later delivery |
| WS | `/ws?matchId=<id>&since=<seq>` | JSON with `"type":"ball"` and increasing integer `seq` |
| POST | `/api/matches/:id/predictions` | innings, over, bucket. Exact bucket strings are `0-5`, `6-10`, `11+` |
| GET | `/api/matches/:id/leaderboard` | Current rankings |
| POST | `/api/matches/:id/chat` | text |
| POST | `/api/matches/:id/ask` | question → `{"answer":"..."}` |
| POST | `/api/matches/:id/simulate` | Admin only |

Additional GET routes under `/api/matches/:id` cover match details, scorecard, analytics, commentary, chat history, summary and rewind. Add POST for what-if scenarios, GET for user profile and predictions, POST for notification subscriptions and protected GET for admin metrics.

Additional WebSocket events may include `score_update`, `commentary`, `audio_ready`, `wicket`, `over_end`, `innings_end`, `match_end`, `match_restart`, `leaderboard_update`, `prediction_result`, `chat_message`, `reaction` and `summary_ready`. Preserve the required ball stream and keep private results scoped to the relevant fan.

## 9. Reliability, operations and testing

Deploy the web app, two API replicas, workers, PostgreSQL and Redis on Railway. Verify HTTPS, WebSocket upgrades, secrets, migrations, automatic restarts, persistent storage, health checks, usage alerts and continuous availability. Check hosting costs and service limits before committing to the deployment.

| Failure | Response |
|---|---|
| Connection or API instance lost | Reconnect and replay from the last sequence |
| Simulator crash | Resume from persisted state under a single active leader |
| Redis interruption | Reconcile missed events from PostgreSQL and retry queued work |
| Database outage | Pause unsafe writes, retry and restore from committed state |
| AI or speech timeout | Continue scoring, retry text separately and skip stale audio |
| Moderation outage | Prevent unreviewed publication |
| Duplicate prediction or settlement | Reject duplicate writes using database constraints |

The admin dashboard should report measured client counts, active instances, simulator interval, delivery latency, database and Redis health, replay requests, queue depth and AI latency and failures. Protect controls against extended demo downtime.

### Verification plan

- **Unit** — Cricket rules, rates, innings transitions, scoring boundaries, AI number validation and scenarios.
- **Integration** — Role enforcement, simultaneous predictions, settlement retries, rate limits across replicas, moderation, provider failure and Redis distribution.
- **Contract** — Exact methods, paths, fields, responses and status codes for every required endpoint.
- **Browser** — Incognito access, mobile layout, keyboard navigation, screen readers, speech fallback, offline restoration and notifications.
- **Realtime** — Run 50 clients on the deployed link, then 100+ for headroom. Record every client receipt against publication time with clock offsets accounted for. Report maximum and p95 latency, missing sequences and duplicates. The official target applies to every delivery. The internal p95 goal is under 300 ms.
- **Recovery** — Disconnect for 30 seconds, reconnect during publication, restart an instance, inject duplicate events and check sequence continuity across match restarts.
- **AI** — Test known answers, missing data, numerical accuracy, prompt injection, abuse versus cricket banter, narration latency and stale clips.

Publish measured results, environment, commands and limitations in the test report.

## 10. Delivery schedule

The brief says five days but lists 21–27 December. Target a working core in the first five calendar days and reserve the final two for testing and submission.

| Date, IST | Milestone |
|---|---|
| 21 Dec | Repository, design foundation, database, authentication and initial deployment |
| 22 Dec | T20 engine, simulator, scoreboard, WebSockets and replay |
| 23 Dec | Predictions, rankings, chat, moderation and reconnect tests |
| 24 Dec | Commentary, grounded answers, evidence validation and voice integration |
| 25 Dec | Verify P0, then Rewind, summaries, two instances, offline support and notifications |
| 26 Dec | Load and failure tests, documentation, UX refinement and remaining analytics if time permits |
| 27 Dec | Regression tests, incognito verification, interview rehearsal and submission before 11:59 PM IST |

## 11. Walkthrough and submission

Prepare to demonstrate reconnect replay during a live delivery, grounded AI refusals, duplicate prediction protection, cricket edge cases and recovery from AI outages. Explain Redis versus PostgreSQL responsibilities, single-leader simulation, real-provider integration and the first likely bottlenecks at 100,000 fans. Record decisions, alternatives, limitations and corresponding tests as work progresses.

### Submission checklist

- [ ] Public GitHub repository created after 21 December, 12 AM IST, with genuine incremental commits across the build.
- [ ] No secrets in files or Git history.
- [ ] README.md covers setup, .env.example, test logins, feature status and AI usage log.
- [ ] ARCHITECTURE.md includes diagrams, data model, event flow, replay, AI grounding and trade-offs.
- [ ] Automated contract, unit, integration, browser and load tests run with recorded results.
- [ ] Live link works independently in incognito and stays available through 31 January.
- [ ] Recheck both links before submission because they lock once submitted.
- [ ] Update the three-line description to reflect shipped features, within 600 characters.
- [ ] Confirm solo authorship and understanding of every shipped line before checking the form declaration.

### Draft three-line description

Krikbuzz Live combines real-time cricket scores, multilingual AI commentary, predictions, fan chat and evidence-backed match intelligence.  
Built with Next.js, Fastify, PostgreSQL, Redis and WebSockets, it supports ordered reconnect replay and asynchronous AI processing.  
Next, I would integrate licensed cricket feeds and scale the platform for major tournaments.

## 12. Decisions still open

- Benchmark AI and speech providers for latency, cricket vocabulary, language quality, quotas and cost.
- Confirm the proposed treatment of incomplete overs and document how leaderboard resets work across demo cycles.
- Verify Railway capacity, routing and budget through January.
- Select a licensed real-data provider only when starting the external integration.

Full marks are a target. The deployed application, measured tests and technical walkthrough will determine the outcome.
