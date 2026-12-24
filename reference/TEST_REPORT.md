# Local verification

Tested on macOS ARM64 using Node.js 25.1.0, PostgreSQL 17 Alpine and Redis 8.12.2 core. The npm production build compiled and type-checked.

| Check | Result |
|---|---|
| Unit and integration suite | 62 passed, zero skipped with PostgreSQL and Redis enabled |
| 50 WebSocket clients across two local server listeners | 250 of 250 expected receives, ordered replay passed. Max 17.3 ms and p95 16.5 ms on the latest measured run |
| 200 WebSocket clients across two local server listeners | 1,000 of 1,000 expected receives, ordered replay passed. Max 18.2 ms and p95 17.6 ms in a separate run |
| Chrome layout | 25 routes fit each of 360, 390, 768, 1024 and 1440 px |
| Chrome interactions | Guest access, signup, password reveal, failed and successful login, reload, logout, predictions, chat, reactions, grounded answers, search, tabs, historical scorecards and recaps, archived delivery links, analytics, offline reload and rewind passed. |
| Browser integrations | Chrome played a streamed WAV fixture and switched to browser narration after HTTP 503. Permission, transcription, push subscription, and admin controls were verified with browser fixtures. |
| Gemini commentary and summaries | Original wording and verification tested with mocked model output. PostgreSQL tests exercise one durable recap across concurrent workers. |
| Radio and push | The automated suite uses a mocked speech response. HTTP audio content, partial ranges, and concurrent clip reuse passed against PostgreSQL. Push queuing and expired subscriptions passed with a stub transport. |

Stream timings are local elapsed time from the test initiating a database write to each client receiving it, without network distance. Both WebSocket tests switch from Redis-assisted hints to PostgreSQL notifications and polling for the final two deliveries.

Reproduce from `apps/web` using the commands in [README.md](../README.md). Set `TEST_FAN_COUNT=200` to repeat the higher concurrent-client run. See the public checks below. Physical phone push and microphone behaviour remain unverified.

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

## Public checks on 23–24 December 2026

The [Railway deployment](https://krikbuzz-web-production.up.railway.app) returned HTTP 200 and the expected health body. The initial strict public realtime check failed. See the subsequent release checks below.

- With 100 ms between connection attempts, 50 viewers received five consecutive deliveries each. A separate viewer replayed missed deliveries and resumed live updates. Across 250 receives the minimum was 113 ms, p95 was 257 ms and the maximum was 1,427 ms.
- Simultaneous connection attempts timed out during startup. One run reached 50 of 51 initial snapshots. After changing the test to reuse a viewer for replay, an IPv4-preferred run reached 42 of 50 snapshots with 42 sockets open after 25 seconds. Another attempt timed out fetching the match over HTTPS. These observations do not isolate the cause.
- These public runs precede deployment of the local serialization changes. The revised hub passed the local two-listener test with 250 ordered receives, 65.8 ms p95 and 66.2 ms maximum. No public performance improvement has been verified.

## Release checks on 24 December 2026

- The production build passed. The local suite passed 62 tests with PostgreSQL and Redis. The local production server delivered 250 of 250 ordered receives with a 121 ms maximum while Chrome tested the app. Chrome passed 25 views across five viewport sizes, offline reload, voice controls and replay.
- The deployed API answered “Whose bat has produced the most runs so far?” with both tied leaders. It recognized a paraphrased Kohli question, reported he had yet to bat and declined tomorrow’s weather. The automated test rejects extra model fields, forged player names, unknown intents, malformed output and requests after the daily cap.
- Chrome verified the public manifest, server push configuration, notification deep link and saved scorecard after offline reload. A separate temporary Chrome profile subscribed to the push provider with temporary keys. One remote test push returned HTTP 201 and arrived in that profile. This checks the transport and deployed worker. The production wicket queue uses separate server credentials. Physical phone microphone and notification delivery remain unverified.
- With the shared WebSocket reads and serialization deployed, one IPv4 burst passed with 250 ordered receives, p95 691 ms and maximum 885 ms, plus replay. Other runs showed a dropped group of sockets or incomplete connections. In one failed burst five connections were still waiting for TCP after 25 seconds. They had not reached the WebSocket upgrade.
- With four-second retries of unopened connections, six initial TCP stalls recovered and 50 concurrent viewers received 250 ordered deliveries, p95 669 ms and maximum 697 ms. Reconnect and live resumption passed. The app also recovered from a forced initial stall in a separate Chrome test. This measures delivery after all viewers have joined. First-attempt connections remain dependent on network conditions.
- On the next public run all 50 connected after 11 retries. All 250 messages arrived in order, but two took at least one second, with 800 ms p95 and 1,061 ms maximum. Replay passed. This prompted a change to queue all live delivery messages ahead of the larger scorecards. The local two-listener regression then received all 250 deliveries with a maximum of 29 ms.
- In Chrome on the public build, a deliberately stalled first connection was abandoned within eight seconds and the next native WebSocket reached Live. The service worker displayed the notification, then the saved scorecard and app icon loaded offline.
- The priority release passed all 62 local tests. Two public runs on this release reached 50 viewers and replay passed on both. The first had 50 late receives out of 250 with a maximum of 1,606 ms. The second had 12 initial handshake retries and no late receives, p95 577 ms and maximum 863 ms. Per-ball ranges were 202–863, 166–318, 494–529, 113–148 and 289–323 ms. Earlier runs did not log per-ball ranges, so the late results cannot be attributed to a specific ball or network segment. The public one-second target remains inconsistent.

## Singapore migration and two-network verification, 24 December 2026 IST

All three production services moved from Amsterdam to Singapore. The PostgreSQL and Redis volume IDs were preserved. Manual backups were unavailable on the workspace plan. The public health check recovered and all 111 sequences from 12813 through 12923 were present. The migration interrupted the simulator for one 18.148 s delivery interval. The pre-move sample at 12813 matched its timestamp, cycle and runs after the move.

The instrumented suite passed all 62 tests locally. The isolated Amsterdam runner used Node 26 and the project's ws version against the public HTTPS and WSS domain. The local runner used Node 25. These are small samples from two networks. A group shares a clock and network path.

| App region | Viewer network | WebSocket startup | Ordered receives | p95 | Maximum | Replay |
|---|---|---|---|---|---|---|
| Amsterdam | Amsterdam | 50, no retry | 250/250 | 530 ms | 899 ms | Passed |
| Singapore | Amsterdam | 50, no retry | 250/250 | 126 ms | 590 ms | Passed |
| Singapore | Local | 45, five TCP timeouts | Incomplete | — | — | Not reached |
| Singapore | Local | 50, six retries | 250/250 | 67 ms | 78 ms | Reconnect stalled at TCP |
| Singapore | Amsterdam | 50, no retry | 250/250 | 144 ms | 154 ms | Passed |
| Singapore | Local | 50, three retries | 500/500 | 159 ms | 259 ms | Passed |
| Singapore | Amsterdam | 50, no retry | 500/500 | 174 ms | 411 ms | Passed |

The last two tests ran together. The local test allowed retries for unopened connections at both startup and replay. Its replay needed none. The server logged 100 live recipients for 12973–12980. Across 12971–12982 the maximum COMMIT round trip was 54.5 ms and the maximum encoding and queueing time was 11.2 ms. The earlier connection failures remain relevant to first-attempt reliability.
