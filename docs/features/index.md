# Feature overview

The interface is a single match centre with five primary navigation areas:
Home, Live, Ask, Fans, and Profile. Match views and supporting screens use
hash routes so links can open a delivery, result, or innings recap directly.

## Match centre

| Feature | What it provides |
|---|---|
| Home | Current match summary, recent simulated results, and links to history, rankings, Radio, and rewind. No fixture schedule is currently provided. |
| Live | Current innings score, chase state, current and required run rates, and the delivery-by-delivery feed. |
| Scorecard | Batting and bowling tables, extras, partnerships, fall of wickets, and over totals. |
| Player stats | Over-by-over and innings insights derived from the simulator scorecard. |
| Commentary search | Find a delivery in the visible/retrievable match history and open its delivery anchor. |
| Results and history | Browse completed simulator cycles and their scorecards. |
| Innings summaries | Three scorecard-grounded highlights; optional Gemini narration is labeled and falls back to computed facts. |

## Fan participation

| Feature | Access |
|---|---|
| Over predictions | Signed-in fan; one pick per active over. |
| Personal picks and achievements | Signed-in fan. |
| Leaderboard | Public; settled points are ranked across demo match cycles. |
| Fan chat and reactions | Reading is public; posting and reacting require a signed-in fan. |

See [Predictions and fan chat](fan-engagement.md) for rules and moderation.

## Match intelligence and audio

- **Ask the Match:** signed-in fans can ask supported questions about the
  current scorecard. Answers are calculated from stored match facts and include
  scorecard or delivery evidence links.
- **Voice assistant:** uses browser speech recognition for input and browser
  speech synthesis for reading answers aloud. Browser support and microphone
  permission are required.
- **Krikbuzz Radio:** plays short clips for recent deliveries in English, Hindi,
  or Hinglish. Gemini audio generation is optional; browser speech is the
  fallback.
- **Rewind:** summarizes deliveries missed while a live connection was
  interrupted.
- **Analytics:** score worm, over momentum, and a clearly labeled illustrative
  chase estimate.
- **What if?:** a hypothetical chase calculator; it does not change match state.
- **Wagon wheel:** currently reports that shot coordinates are unavailable.

See [Ask, audio, and analysis](assistant-media.md).

## Offline, alerts, and administration

- The service worker caches the app shell and static assets. IndexedDB retains
  the most recently saved public score snapshot for offline viewing.
- Optional Web Push sends wicket notifications to a fan's subscribed browser.
- The admin screen reports service health and permits guarded simulator
  controls. The simulation endpoint is role-protected.

See [Offline, alerts, and accounts](offline-accounts-admin.md).

## Deliberate scope limits

- There is one public match ID (`demo`); cycles provide the match history.
- Upcoming fixtures, licensed live data, and shot coordinates are not currently
  implemented.
- Analytics probability is an illustrative estimate, not a betting or
  forecasting service.
- AI features are optional and have score-based or browser-native fallbacks.
