# Local verification

Tested on macOS ARM64 using Node.js 25.1.0, PostgreSQL 17 Alpine and Redis 8.12.2 core. The npm production build compiled and type-checked.

| Check | Result |
|---|---|
| Unit and integration suite | 59 passed, zero skipped with PostgreSQL and Redis enabled |
| 50 WebSocket clients across two local server listeners | 250 of 250 expected receives, ordered replay passed. Max 17.3 ms and p95 16.5 ms on the latest measured run |
| 200 WebSocket clients across two local server listeners | 1,000 of 1,000 expected receives, ordered replay passed. Max 18.2 ms and p95 17.6 ms in a separate run |
| Chrome layout | 25 routes fit each of 360, 390, 768, 1024 and 1440 px |
| Chrome interactions | Guest access, signup, password reveal, failed and successful login, reload, logout, predictions, chat, reactions, grounded answers, search, tabs, historical scorecards and recaps, archived delivery links, analytics, offline reload and rewind passed. |
| Browser integrations | Chrome played a streamed WAV fixture and switched to browser narration after HTTP 503. Permission, transcription, push subscription, and admin controls were verified with browser fixtures. |
| Gemini commentary and summaries | Original wording and verification tested with mocked model output. PostgreSQL tests exercise one durable recap across concurrent workers. |
| Radio and push | The automated suite uses a mocked speech response. HTTP audio content, partial ranges, and concurrent clip reuse passed against PostgreSQL. Push queuing and expired subscriptions passed with a stub transport. |

Stream timings are local elapsed time from the test initiating a database write to each client receiving it, without network distance. Both WebSocket tests switch from Redis-assisted hints to PostgreSQL notifications and polling for the final two deliveries.

Reproduce from `apps/web` using the commands in [README.md](README.md). Set `TEST_FAN_COUNT=200` to repeat the higher concurrent-client run. Deployment is on hold. Public HTTPS and WebSocket load, actual push delivery, and physical microphone behaviour remain unverified.

## Local checks on 23 December 2026

- A separate credentialed Gemini check returned verified delivery commentary, three AI highlights, HTTP 201 for moderated cricket chat and HTTP 200 with RIFF/WAVE audio in English, Hindi and Hinglish. Audio format was checked programmatically. Pronunciation quality remains unverified. No production database or user messages were used.
- Three of twenty concurrent reservations succeeded under a three-attempt cap. The fallback made no provider call. Tests also cover stale replica heartbeats, 1,100 ordered deliveries across HTTP pages and both bowling lineups.
- The ARM Redis image crashed while loading optional modules. The local Compose file starts Redis core directly. Both services passed health checks and the app reported Redis ready during Chrome verification.
- Production dependency audit reported zero known vulnerabilities. Neither the configured Gemini key nor the private VAPID key appeared in the 28 static build files checked. Local VAPID signing passed. No external push was sent.

## Regression coverage

- A void over no longer changes accuracy or leaderboard membership. The test includes legacy zero-point ledger rows as well as current settlement.
- A second account cannot reassign an existing push subscription. Browser requests with mismatched origins fail the origin check. Malformed display strings are refused.
- Chrome checked frame restrictions and local logout during a simulated HTTP 503. Local credentials are cleared immediately. If revocation fails, the server session can remain valid until expiry.
- Ask the Match declines out-of-scope questions including unrelated scores and leading wicket takers. Answers remain limited to supported scorecard queries.
- The local production server delivered all five simulator balls to 50 continuously connected clients, 250 ordered receives with a maximum 82 ms delay from the recorded ball timestamp. A separate client reconnected, replayed the missed deliveries and continued receiving live events. Redis was ready and Gemini was disabled for this check.

## Additional local checks

- Across 1,000 complete simulated matches, totals reconciled with deliveries, batters, extras, bowlers, partnerships and overs. Tests include the winning penalty on a no-ball, full boundary credit, partial run completion and a dismissal on the final ball.
- A 100-question fixture exercised named players, completed overs and unsupported requests. The fixture tests scorecard calculations and refusals, not model accuracy. Separate tests cover ambiguous surnames, partnerships, extras, best economy and hypothetical chases.
- Of 50 competing submissions for one prediction, one was accepted and 49 returned HTTP 409. The chat tests cover multilingual rules, simultaneous requests and separate reaction throttling.
- The contract check exercised two HTTP and WebSocket listeners against one database. Both saw chat events and the same ordered ball. It verified signup, login, fan and admin permissions, prediction locking, rankings, answers with evidence, replay, logout and expiry cleanup.
- Chrome verified the keyboard skip control, expanded player questions and mobile layouts. The workflow has been added to the repository. Its hosted GitHub Actions run remains unverified.
