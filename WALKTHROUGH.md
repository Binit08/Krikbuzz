# Krikbuzz Live walkthrough

## Demo sequence for 20 minutes

1. **Match centre, 3 minutes.** Open a fresh tab. Explain the [2024 World Cup lineups](https://www.cricketworld.com/cricket/australia-vs-india/match/players/72877) and the simulated deliveries. Follow a ball into the scorecard. Show how a wide affects the total and legal ball count.
2. **Accounts and predictions, 3 minutes.** Register a fan, make a pick and try again. Explain the unique pick constraint, first-delivery lock and settlement in the match transaction. Show standings and the difference between fan and admin access.
3. **Realtime delivery, 4 minutes.** Disconnect for 30 seconds. Reload the offline scorecard, reconnect and open Rewind. Trace a sequence number from PostgreSQL through Redis and WebSockets. Explain that missed hints can be recovered from the delivery log.
4. **AI and evidence, 5 minutes.** Ask for the current score and top scorer. Ask about the weather to demonstrate a refusal. Show verified commentary and an innings recap. Play Radio and demonstrate browser speech when streamed audio fails. Explain viewer gating and daily limits. Show that chat moderation fails closed when configured.
5. **Operations and limits, 5 minutes.** Show the local test report, explain the two-listener load test and distinguish it from public network latency. Cover duplicate requests, reconnects, slow readers, unavailable Gemini and historical storage growth. Explain how a licensed feed would map provider events, corrections and stable match IDs.

## Questions to rehearse

**How does a fan catch up?** The client sends its last sequence. Each listener fetches later rows in order from PostgreSQL, sends them in batches and then publishes a snapshot. A Redis message wakes listeners. A dropped message is recoverable through database notifications and reconciliation. Rewind covers the missed range.

**How do answers stay grounded?** Show a player score, then ask about the last five complete overs and open both delivery links. Ask for “Yadav's score” to show disambiguation. Try “Whose bat has produced the most runs so far?” Gemini can map unfamiliar wording to a supported calculation. The server computes the figures. Gemini writes and reviews commentary separately. Cached outcome text is labelled. Unsupported questions get a refusal.

**What breaks first at 100,000 fans?** This has not been measured. Likely pressure points are outbound bandwidth, concurrent replay reads, slow socket buffers and chat history reloads. Measure event-loop delay, per-client bytes, database waits and p99 latency before scaling. The hub already shares serialized frames. Send smaller deltas, coalesce chat refreshes and shard fan-out by match as demand grows.

## Draft submission copy

Krikbuzz Live runs a simulated India–Australia T20 with live scores, predictions, fan chat and evidence-backed match answers.
Next.js, Node.js, PostgreSQL, Redis and WebSockets support ordered replay and offline scorecards.
Gemini adds verified commentary, three-highlight recaps, moderation and multilingual radio.

## Before submission

- Verify the public repository, commit history, secret exclusions, deployed HTTPS link and live WebSocket measurements. Leave private keys and admin credentials out of public instructions.
- Confirm provider quotas, database storage, billing dates and uptime for the required evaluation period. Check both the simultaneous connection burst and the retry-enabled results in TEST_REPORT.md.
- Verify real push delivery and microphone behaviour on a physical phone. Recheck guest and signup flows in an incognito window.
- Review the competition form and authorship declaration personally before submitting.
