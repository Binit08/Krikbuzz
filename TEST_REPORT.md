# Local verification

Tested on macOS ARM64 using Node.js 25.1.0, PostgreSQL 17.9 and Redis 8.2.0. The npm production build compiled and type-checked.

| Check | Result |
|---|---|
| Unit and integration suite | 15 passed with PostgreSQL and Redis enabled |
| 50 WebSocket clients across two local server listeners | 250 of 250 expected receives, ordered replay passed. Max 6.1 ms and p95 5.8 ms on the latest run |
| 100 WebSocket clients across two local server listeners | 500 of 500 expected receives, ordered replay passed. Max 9.4 ms and p95 8.9 ms on the measured run |
| Chrome layout | 25 routes fit each of 360, 390, 768, 1024 and 1440 px |
| Chrome interactions | Guest access, signup, reload, logout, prediction, approved and blocked chat, reaction, grounded answer with evidence, admin denial, offline reload and reconnect rewind passed |
| Gemini and push | Gemini request and response mocked. Push queue and expiration handling tested with a stub transport |

Stream timings are local elapsed time from the test initiating a database write to each client receiving it, without network distance. Both WebSocket tests switch from Redis-assisted hints to PostgreSQL notifications and polling for the final two deliveries.

Reproduce from `apps/web` using the commands in [README.md](README.md). Set `TEST_FAN_COUNT=100` to repeat the higher concurrent-client run. Deployment is on hold. Public HTTPS and WebSocket load, credentialed Gemini calls, actual push delivery, and device microphone and audio behaviour remain unverified.
