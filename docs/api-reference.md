# HTTP and WebSocket API

The API is served from the same origin as the web app. The current supported
match ID is `demo`.

## Conventions

- JSON request bodies must be objects and are limited to 16 KiB.
- JSON responses use `Content-Type: application/json`, `Cache-Control:
  no-store`, and `X-Content-Type-Options: nosniff`.
- Errors use `{ "error": "Readable message" }`.
- The web client uses same-origin requests. Mutating requests and Radio/summary
  GETs enforce origin checks; non-browser clients may omit `Origin`.
- Protected routes require `Authorization: Bearer <token>`.

Common error statuses include `400` invalid input, `401` missing/expired
session, `403` insufficient role or origin, `404` unavailable resource, `409`
closed/duplicate state, `413` oversized body, `422` rejected content, `429`
rate limited, and `503` temporarily unavailable dependency.

## Authentication and profile

| Method | Path | Access | Result |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | `{token, user}`; creates a fan, returns `201`. |
| `POST` | `/api/auth/login` | Public | `{token, user}`. |
| `POST` | `/api/auth/logout` | Bearer | `{status:"ok"}`; revokes this session. |
| `GET` | `/api/me` | Bearer | `{user}`. |
| `GET` | `/api/me/predictions` | Bearer | `{predictions}`; latest 100. |
| `GET` | `/api/me/stats` | Bearer | `{stats}` with points, settled, exact picks, and rank. |

Signup body:

```json
{"email":"fan@example.test","password":"at-least-8-characters","name":"Cricket Fan"}
```

Login body:

```json
{"email":"fan@example.test","password":"at-least-8-characters"}
```

Signup accepts email up to 254 characters, name up to 35 characters, and
passwords from 8 to 128 characters. Signup never grants an admin role.

## Match and delivery APIs

| Method | Path | Access | Result |
|---|---|---|---|
| `GET` | `/api/health` | Public | `{"status":"ok"}` after a PostgreSQL query succeeds. |
| `GET` | `/api/matches` | Public | `{matches}` current projections. |
| `GET` | `/api/matches/:id` | Public | `{match}` current projection. |
| `GET` | `/api/matches/:id/scorecard` | Public | `{match}` scorecard projection. |
| `GET` | `/api/matches/:id/balls?since=:seq` | Public | `{balls}` with every ball after `seq`. |
| `GET` | `/api/matches/:id/balls?before=:seq&limit=25` | Public | `{balls}` older history page; default 25, allowed 1-30. |
| `GET` | `/api/matches/:id/balls/:seq` | Public | `{ball}` one delivery. |
| `GET` | `/api/matches/:id/commentary` | Public | `{balls}` latest 30 commentary deliveries. |
| `GET` | `/api/matches/:id/results` | Public | `{results}` with the latest 10 completed cycles. Pass `?cycle=<number>` for a specific completed cycle. |

The `since` history response is bounded in memory internally and streamed when
the requested range is large; its JSON shape remains `{balls:[...]}`. `before`
is used by the desktop feed to load older history without reloading the live
edge.

## Predictions and leaderboard

| Method | Path | Access | Result |
|---|---|---|---|
| `POST` | `/api/matches/:id/predictions` | Bearer | `{prediction}`, `201`. |
| `GET` | `/api/matches/:id/leaderboard` | Public | `{leaderboard}`; up to 100 ranked users. |

Prediction body:

```json
{"cycle":1,"innings":1,"over":3,"bucket":"6-10"}
```

`cycle` is optional for older clients. `innings` must be 1 or 2, `over` must
be 1-20, and `bucket` must be `0-5`, `6-10`, or `11+`. The server validates
that this is the current open prediction window and rejects duplicate or
closed picks with `409`.

## Chat and reactions

| Method | Path | Access | Result |
|---|---|---|---|
| `GET` | `/api/matches/:id/chat` | Public; bearer optional | `{messages}` with up to 60 recent messages, including reaction counts. |
| `POST` | `/api/matches/:id/chat` | Bearer | `{message}`, `201`. |
| `DELETE` | `/api/matches/:id/chat/:messageId` | Message author | `{status:"ok"}`. Returns `404` if the message is unavailable to that author. |
| `POST` | `/api/matches/:id/chat/:messageId/reactions` | Bearer | `{status:"ok"}`. |

Message body: `{"text":"Good bowling!"}`. Text is limited to 250 characters.
Reaction body: `{"emoji":"🔥","selected":true}`. Supported reaction values are
`🔥` and `🏏`; set `selected:false` to remove a reaction.

## Match tools

| Method | Path | Access | Result |
|---|---|---|---|
| `POST` | `/api/matches/:id/ask` | Bearer | `{answer,evidence,cycle}` with a short-lived `speechToken` when Gemini is configured. |
| `POST` | `/api/matches/:id/ask/audio` | Bearer | Accepts `{token}` from the same fan's Ask response and returns `audio/wav`. |
| `GET` | `/api/matches/:id/summary?innings=1&cycle=1` | Public | Three scorecard-grounded highlights and source state. |
| `GET` | `/api/matches/:id/analytics` | Public | `{match}` current projection for analytics. |
| `POST` | `/api/matches/:id/what-if` | Public | `{needed,remaining,requiredRate,hypothetical:true}`. |
| `GET` | `/api/matches/:id/rewind?since=:seq&through=:seq` | Public | Missed-range totals, recent balls, and range cursors. |

Ask body: `{"question":"What is the required run rate?"}`. The question is
limited to 250 characters. Supported questions are calculated from the
scorecard. Unsupported questions return a safe refusal with empty evidence.

What-if body: `{"runs":12,"balls":6}`. `runs` must be 0-200 and `balls` must
be 1 through the current remaining balls. It is hypothetical and has no
side-effects.

Rewind accepts `since` and optional `through`; it reports totals for the
sequence range and includes up to the last 12 deliveries.

## Radio and notifications

| Method | Path | Access | Result |
|---|---|---|---|
| `GET` | `/api/matches/:id/radio` | Public | `{streaming:boolean}` availability. |
| `GET` | `/api/matches/:id/radio/:seq?lang=en` | Public | WAV audio; supports HTTP byte ranges. |
| `GET` | `/api/matches/:id/radio/rewind?since=:seq&through=:seq&lang=en` | Public | Gemini-generated WAV recap for a non-empty missed-delivery range. |
| `GET` | `/api/notifications` | Public | `{publicKey,wickets}`; key is `null` when push is disabled. |
| `POST` | `/api/notifications/subscriptions` | Bearer | `{status:"ok"}` saves a browser subscription. |
| `DELETE` | `/api/notifications/subscriptions` | Bearer | `{status:"ok"}` removes the user's endpoint. |

Radio `lang` values are `en`, `hi`, and `hinglish`; omitted language defaults
to `en`. New audio is generated only for recent deliveries and requires
Gemini/TTS configuration. Rewind audio uses the same language values and daily
radio limit. A byte-range request may return `206`; unsupported ranges return
`416`. A rewind range with no deliveries returns `404`.

Subscription requests use the browser Push API subscription object, including
`endpoint` and `keys.p256dh`/`keys.auth`.

## Administrator APIs

| Method | Path | Access | Result |
|---|---|---|---|
| `GET` | `/api/admin/metrics` | Admin bearer | Recent instance, queue, dependency, and simulator metrics. |
| `POST` | `/api/matches/:id/simulate` | Admin bearer | `{status:"ok"}` after an allowed control. |

Simulation body: `{"action":"pause"}`, `{"action":"resume"}`, or
`{"action":"step"}`. An empty body defaults to `step`. Pause is limited to ten
seconds with a cooldown. Simulator rules and current state are enforced by the
server.

## WebSocket

Connect to:

```text
wss://<host>/ws?matchId=demo&since=<last-sequence>
```

Use `ws://` for local HTTP. The server validates the match ID, cursor, and
browser origin. Sequence numbers must be accepted in order.

| Event | Shape / purpose |
|---|---|
| Initial and caught-up snapshot | `{"type":"score_update","match":{...}}` |
| Delivery | `{"type":"ball","seq":123,...}`; `seq` increases by one. |
| Commentary update | `{"type":"commentary","ball":{...}}` |
| Chat changed | `{"type":"chat_message"}`; fetch chat history for message data. |

The live ball frame can include `dispatchAtMs` for latency diagnostics. It is
not part of the persisted ball and clients should not depend on it for cricket
state.
