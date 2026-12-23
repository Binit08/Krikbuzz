# Security Review

Review date: 2026-12-23

Scope: the Krikbuzz application in `apps/web/`, including server routes,
authentication, authorization, database schemas, client session handling,
provider integrations, and dependencies. This document records the complete
review status for the nine requested security categories.

## Summary

Four actionable findings were identified and fixed:

1. CSP/HSTS hardening
2. Proxy-trusted authentication throttling
3. Production AI cost fail-safe
4. Persistent administrative audit trail

No confirmed critical or high-severity vulnerability was identified in the
reviewed code. Deployment TLS termination, proxy configuration, secret rotation,
and dependency advisories remain operational controls outside the application
source.

## 1. Secrets and Configuration

**Status:** OK, with deployment controls documented.

| Item | Result |
|---|---|
| Hardcoded credentials | No application credentials or provider keys were found in tracked source. |
| Environment files | `apps/web/.env` is ignored by Git and not tracked. |
| Git history | No common API-key/private-key formats were found in reachable Git history. |
| Security headers | CSP, frame denial, MIME sniffing protection, referrer policy, permissions policy, and conditional HSTS are configured. |
| TLS | The application relies on the deployment/edge proxy for public TLS. HSTS is emitted for direct encrypted connections or verified forwarded HTTPS. |

**Location:** [HTTP security headers](apps/web/server/http.mjs:69),
[environment example](apps/web/.env.example:1),
[Git ignore](apps/web/.gitignore:7).

**Prior risk:** The CSP was limited to frame and resource restrictions and did
not include HSTS. A script injection or TLS downgrade could broaden impact.

**Fix:** Added a restrictive `default-src 'self'` CSP, explicit resource-source
rules, `frame-ancestors 'none'`, and conditional HSTS with a one-year lifetime.
Deployment secrets must remain in the hosting environment rather than source
control.

**Residual action:** Configure TLS/HSTS at the public edge and rotate provider
keys according to provider policy.

**Reference:** OWASP Transport Layer Security Cheat Sheet; CWE-693,
CWE-319.

## 2. Authentication and Sessions

**Status:** OK for the implemented bearer-session model.

Passwords use a random 16-byte salt and Node scrypt, producing the
`salt:scrypt` stored format. Sessions use 32 cryptographically random bytes,
store only the SHA-256 digest, expire after seven days, and are revoked on
logout. Login and signup have database-backed IP throttling and dummy password
derivation helps reduce account-presence timing differences.

**Location:** [password and session implementation](apps/web/server/auth.mjs:32),
[session validation](apps/web/server/auth.mjs:39),
[proxy-aware throttling](apps/web/server/auth.mjs:57),
[session expiration](apps/web/server/auth.mjs:149).

**Prior risk:** `TRUST_PROXY=1` could accept a client-supplied forwarding chain
and allow attackers to change the throttling key.

**Fix:** Added exact allowlisting of trusted proxy IPs with
`TRUSTED_PROXY_IPS`, reject untrusted proxy sources, and only accept a valid
forwarded IP under the trusted-proxy gate. Proxy settings are disabled by
default.

**Residual action:** Run only behind a proxy that strips inbound forwarding
headers and set an exact proxy allowlist in production.

**Reference:** OWASP Authentication Cheat Sheet; CWE-307.

## 3. Authorization and Access Control

**Status:** OK.

Admin routes call `requireUser(pool, request, "admin")` before changing match
state or reading administrative metrics. Signup ignores submitted role fields,
and object-specific endpoints filter predictions and push subscriptions by the
authenticated user.

**Locations:** [admin route enforcement](apps/web/server/admin.mjs:55),
[grant-admin CLI](apps/web/server/grant-admin.mjs:1),
[push ownership](apps/web/server/notifications.mjs:150),
[prediction ownership](apps/web/server/predictions.mjs:78).

**Prior risk:** Administrative actions had no durable audit trail, and the
role grant utility did not record its action.

**Fix:** Added an `admin_audit` table with actor, action, target, details,
timestamp, and success/failure. Both web admin actions and the `grant-admin`
CLI now write audit records.

**Residual action:** Restrict database and shell access to an audited deployment
identity and back up the audit table independently.

**Reference:** OWASP Broken Access Control; CWE-862, CWE-778.

## 4. Input Validation and Injection

**Status:** OK.

Database operations use parameterized PostgreSQL queries. JSON request payloads
are object-checked and capped at 16 KB. Public strings validate UTF-8 form,
length, control characters, and bidirectional overrides. There is no file-upload
handler, raw HTML sink, shell execution, or dynamic `eval`/`exec` path in the
application.

**Locations:** [JSON and string validation](apps/web/server/http.mjs:17),
[public route parameterization](apps/web/server/auth.mjs:126),
[AI output validation](apps/web/server/editorial.mjs:12).

**Prior risk:** Oversized JSON iterators could leave a keep-alive body unread.

**Fix:** Oversized JSON bodies now resume the request stream before returning
413 so the HTTP connection can be recycled.

**Residual action:** Continue using parameterized queries and structured
rendering for future features.

**Reference:** OWASP Injection; CWE-89, CWE-79.

## 5. Cryptography and Randomness

**Status:** OK.

Session and salt values use `node:crypto` functions rather than JavaScript
pseudo-random number generators. Passwords use scrypt, and bearer tokens are
hashed before database storage.

**Locations:** [cryptographic implementation](apps/web/server/auth.mjs:1),
[session token creation](apps/web/server/auth.mjs:80).

**Prior risk:** None confirmed.

**Fix:** None required beyond preserving current scrypt and `randomBytes`
usage. Do not replace these with weaker hashes or `Math.random`.

**Residual action:** Rotate VAPID and database credentials periodically.

**Reference:** OWASP Cryptographic Storage Cheat Sheet; CWE-326.

## 6. Business Logic and Abuse

**Status:** OK for implemented controls, with one provider-cost fix.

Predictions are validated server-side, compound database keys prevent duplicate
picks, and settlement is row-locked and ledger-backed. Chat and reactions use
database transaction locks. AI and provider attempts are charged before network
calls, and radio generation uses shared leases.

**Locations:** [prediction validation](apps/web/server/predictions.mjs:139),
[chat abuse limits](apps/web/server/chat.mjs:80),
[provider budgets](apps/web/server/budget.mjs:10),
[radio generation lease](apps/web/server/radio.mjs:105).

**Prior risk:** When Gemini limit variables were absent, provider calls were
unlimited outside explicitly configured environments.

**Fix:** Missing limits now fail closed outside `test` and `development`.
Invalid values fail closed, and `0` prevents provider calls.

**Residual action:** Configure all Gemini feature limits in production and set
alert thresholds for provider usage and worker queue growth.

**Reference:** OWASP API Security Abuse Prevention; CWE-770.

## 7. Supply Chain and Dependencies

**Status:** OK.

The repository contains `apps/web/package-lock.json` with package integrity
values. No known malicious package, risky install hook, or hallucinated package
was found in the reviewed application dependencies.

**Locations:** [dependency manifest](apps/web/package.json),
[lockfile](apps/web/package-lock.json).

**Prior risk:** Dependency advisories can change after release.

**Fix:** Run `npm ci` and `npm audit --omit=dev` in CI and block releases on
new critical advisories.

**Residual action:** Pin CI action versions, enable automated dependency
updates, and review lockfile changes in pull requests.

**Reference:** OWASP Software Supply Chain Security; CWE-1395.

## 8. AI and LLM Boundaries

**Status:** OK.

Untrusted user/chat text is JSON-encoded inside model input and accompanied by
explicit instruction boundaries. Generated commentary and recaps are validated
for facts, names, lengths, forbidden assertions, and review approval. AI output
is not given shell, database, or administrative tool access.

**Locations:** [model boundary](apps/web/server/model.mjs:7),
[moderation boundary](apps/web/server/chat.mjs:55),
[editorial fact and review validation](apps/web/server/editorial.mjs:12).

**Prior risk:** No confirmed prompt-injection or destructive-tool boundary issue
was found in the audited code.

**Fix:** No direct model-output authorization change was required. Budget,
schema, and deterministic content validation remain required.

**Residual action:** Keep provider keys server-only and preserve the existing
deterministic validation before storing or displaying model output.

**Reference:** OWASP LLM01 Prompt Injection; CWE-918.

## 9. Logging, Errors, and Recovery

**Status:** OK for application errors; admin audit logging is fixed.

API responses return controlled errors instead of internal stack traces.
Provider/database failures are logged with names or codes rather than full
request payloads. Session, budget, chat, and queue records support cleanup and
retry recovery.

**Locations:** [API error handling](apps/web/server/api.mjs:31),
[session cleanup](apps/web/server/auth.mjs:149),
[admin audit schema](apps/web/server/admin.mjs:10).

**Prior risk:** Admin simulation actions and role grants were not attributable
in a persistent audit trail.

**Fix:** Added success/failure audit records for web admin actions and
`grant-admin` CLI role grants. Logs do not include bearer tokens or provider
keys.

**Residual action:** Centralize structured logs, define retention, add alerting,
and add a tested rollback/restore runbook for database and deployment incidents.

**Reference:** OWASP Logging Cheat Sheet; CWE-778.

## Verification

The fixes were verified with:

- Focused HTTP and budget security tests
- Full Node test suite: 50 passed, 11 environment-dependent tests skipped
- Production Next.js build
- Standalone TypeScript check
- Git diff whitespace validation

Database-dependent admin audit tests require `TEST_DATABASE_URL`.

## Prioritized Shipping Blockers

1. Configure public TLS and HSTS at the deployed edge.
2. Set `TRUSTED_PROXY_IPS` and verify proxy forwarding behavior.
3. Configure every `GEMINI_*_DAILY_LIMIT` in production.
4. Protect database credentials and provider key access.
5. Centralize audit log monitoring and incident recovery.
