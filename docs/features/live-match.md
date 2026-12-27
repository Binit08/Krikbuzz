# Live match

## Home and navigation

Home shows the current simulated match and the latest completed result. The
primary navigation opens Home, Live, Ask, Fans, and Profile. Live match tabs
switch between the live feed, scorecard, player stats, and predictions.

Deep links use hash fragments:

- `#live`, `#scorecard`, `#stats`, `#fans`, and `#home` open the main match
  sections.
- `#ball-<seq>` selects a delivery, including an older delivery fetched from
  the API when it is outside the in-memory feed.
- `#result-<cycle>` opens a completed cycle's scorecard.
- Append `-1` or `-2` to a scorecard, stats or result link to open a specific
  innings, for example `#scorecard-1`, `#stats-2` or `#result-7-1`.
- `#summary-<cycle>-<innings>` opens an innings recap.

## Score and scorecard

The live header shows the batting side, runs/wickets, overs, chase requirement,
and current/required run rates when applicable. The scorecard includes:

- Batter runs, balls, boundaries, strike rate, and dismissal.
- Bowler overs, maidens, runs, wickets, and economy.
- Extras, partnerships, fall of wickets, and runs per over.

The scorecard can switch between innings. All figures come from the stored
simulator state; the app does not infer unavailable shot placement.

## Delivery feed

The live feed is ordered by a monotonically increasing sequence number. On
desktop, the history is shown in a bounded scroll area and older deliveries
load in batches of 25 as the viewer approaches the history boundary. The
maximum history page size is 30. On narrow/mobile layouts, the feed returns to
normal page scrolling.

**Go Live** returns to the newest delivery and releases paged history. A delivery
anchor from Ask, notifications or search highlights the selected ball. Older
selections appear above the feed so loading history still continues in order.
The live window and offline cache hold up to 60 deliveries. While older pages
are open, the viewer also keeps the intervening deliveries until leaving Live
or choosing Go live.

Delivery events distinguish legal balls, wides, no-balls, byes, leg byes,
boundaries, and wickets. An over separator appears at completed-over
boundaries. Persisted delivery fields are documented in the
[API reference](../api-reference.md#match-and-delivery-apis).

Commentary uses the recorded batter and bowler names, varies wording by
outcome, and keeps descriptions grounded in the delivery data. Cached generic
AI phrases fall back to player-aware score commentary.

## Reconnect and replay

The browser opens `/ws?matchId=demo&since=<seq>`. It expects a score snapshot
and then every subsequent ball in sequence. If a socket closes, the client
reconnects with its last accepted sequence; the server replays committed balls
before marking the viewer live again.

The app also reconciles through PostgreSQL notifications and periodic polling.
Redis is an optional cross-replica delivery hint, not the source of truth. A
client more than 250 deliveries behind is replayed separately so a large
history does not hold current viewers behind.

## Simulator and completed results

The simulator advances approximately every 2.8 seconds while running. It
models two 20-over innings, strike rotation, extras, wickets, targets, innings
completion, and results. A new cycle starts after a completed result, while
delivery sequence numbers continue increasing.

Home has no scheduled fixtures. Completed simulated cycles are available in
Match history. Results link to scorecards and innings recaps.

## Search and analysis

Commentary search finds deliveries and navigates to the matching delivery
anchor. Player stats include over totals and partnerships. The analytics screen
provides a cumulative score view and a runs-by-over momentum view. Its chase
percentage is an illustrative estimate based on required rate and wickets
remaining; it should not be treated as a calibrated probability.
