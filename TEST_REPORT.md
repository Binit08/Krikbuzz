# Local verification

Tested on macOS ARM64 using Node.js 25.1.0, PostgreSQL 17.9 and Redis 8.2.0. The npm production build compiled and type-checked.

| Check | Result |
|---|---|
| Unit and integration suite | 21 passed with PostgreSQL and Redis enabled |
| 50 WebSocket clients across two local server listeners | 250 of 250 expected receives, ordered replay passed. Max 6.7 ms and p95 6.4 ms on the latest measured run |
| 100 WebSocket clients across two local server listeners | 500 of 500 expected receives, ordered replay passed. Max 430.6 ms and p95 366.4 ms in the latest run, with backend tests running simultaneously |
| Chrome layout | 25 routes fit each of 360, 390, 768, 1024 and 1440 px |
| Chrome interactions | Guest access, signup, password reveal, failed and successful login, reload, logout, predictions, chat, reactions, grounded answers, search, tabs, historical scorecards and recaps, archived delivery links, analytics, offline reload and rewind passed. |
| Browser integrations | Chrome played a streamed WAV fixture and switched to browser narration after HTTP 503. Permission, transcription, push subscription, and admin controls were verified with browser fixtures. |
| Gemini commentary and summaries | Original wording and verification tested with mocked model output. PostgreSQL tests exercise one durable recap across concurrent workers. |
| Radio and push | Gemini WAV synthesis was mocked. HTTP audio content, partial ranges, and concurrent clip reuse passed against PostgreSQL. Push queuing and expired subscriptions passed with a stub transport. |

Stream timings are local elapsed time from the test initiating a database write to each client receiving it, without network distance. Both WebSocket tests switch from Redis-assisted hints to PostgreSQL notifications and polling for the final two deliveries.

Reproduce from `apps/web` using the commands in [README.md](README.md). Set `TEST_FAN_COUNT=100` to repeat the higher concurrent-client run. Deployment is on hold. Public HTTPS and WebSocket load, credentialed Gemini calls, actual push delivery, and physical microphone behaviour remain unverified.
