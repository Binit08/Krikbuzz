# Krikbuzz Live · SuperDesign guide

## How to use this brief

1. Attach the badminton app screenshot from our conversation as a visual reference. It is separate from this file.
2. Paste the **Master prompt** below, stopping at **Follow-up prompts**. Start with the live match screen on mobile and desktop. It has the tightest space constraints and sets the style for the rest of the product.
3. Review those screens against the checklist at the end. Once satisfied, use the follow-up prompts in order in the same project. Keep the approved match screen as a reference throughout. If you want the whole design in one pass, include all the follow-up prompts with the master prompt.
4. Ask for the final audit and handoff. Review the screens at actual phone width. Use PROPOSAL.md for backend and competition requirements. This brief proposes the light sports theme in place of the earlier navy concept.

---

## Master prompt

Design **Krikbuzz Live**, a mobile-first cricket match centre for fans in India. Create an original, high-fidelity, responsive web app with connected screens and reusable components. The first deliverable is the **Live Match Centre** at 390 × 844 and 1440 × 960, plus a compact 360 px mobile check. Show flat, front-facing app screens at actual viewport size. Exclude device shells, tilted phones, background scenery, presentation boards and marketing landing pages.

### Art direction

Use the attached badminton reference for its warm white canvas, heavy forest-green headings, pale pistachio panels, fine dark outlines, small solid offset shadows, crisp athlete cutouts and bright lime floating navigation. Translate the sports language into cricket. Replace the booking offer with a live score, the tournament promo with match photography, and the racket motif with the stitched seam of a cricket ball. Do not reproduce the reference's text, person or branding.

Make the score the strongest element. The app should feel like a sports magazine on Home and a clear live broadcast on Match. Use bold type for short headlines, precise numbers and generous breathing room around important actions. Keep long commentary and tables quiet. Reserve thick shadows for the score panel, selected actions and bottom navigation. Avoid glowing gradients, glass panels, decorative dashboards, excessive chips, emoji icons, repeated card grids and outlines around every row.

### Shared design system

| Token | Value and use |
|---|---|
| Canvas / surface | #FAFAF7 / #FFFFFF |
| Ink / secondary text | #152B0C / #4D5B48 |
| Action lime | #8BEA27 with dark ink |
| Score pistachio | #CDF6A8 |
| Radio lavender | #DED2FF |
| Prediction yellow | #FFE680 |
| Rewind peach | #FFD6B5 |
| Wicket coral | #FF5858 with dark text and W label |
| Rules | #D9E1D4 for separators, #152B0C for primary outlines |

- Use Archivo Black for 24–32 px mobile headings, Barlow Condensed Bold for 54–64 px scores and DM Sans for 15–17 px body text. Use tabular numerals. Keep small supporting labels at least 12 px. Use sentence case for controls and body text.
- Use a 4 px spacing grid, 16 px mobile gutters, 12–16 px vertical gaps and 16–20 px panel padding. Use 20–24 px corner radii on hero panels, 12–16 px on smaller elements and fully rounded primary controls. Outlines 1–1.5 px, offset shadows 2–3 px down and right without blur.
- Draw a custom compact wordmark with a cricket seam suggesting motion. Use consistent 20–24 px outline icons with visible navigation labels and 44 px minimum touch areas.
- Use a maximum content width of 1240 px on desktop. At 768–1023 px, allow the secondary panel to stack. Check 360, 390, 768, 1024 and 1440 px widths. Avoid page-level horizontal scrolling.
- Use original or licensed cutout photography of fictional cricketers in unbranded kits. Use one strong photo on editorial cards. Keep faces, buttons and text clear of each other. Never put an athlete behind score numerals. Provide a seam illustration fallback.
- Let one accent dominate each view. Use lavender for Radio, yellow for predictions and peach for Rewind sparingly. Use dark text on bright surfaces. Check WCAG AA contrast and visible keyboard focus.

### Consistent sample match

Use fictional players and a clearly marked simulated T20. Use these exact numbers everywhere showing this snapshot.

| Field | Value |
|---|---|
| Match | India vs Australia · T20 · Demo |
| First innings | AUS 185/6 (20.0) |
| Chase | IND 148/3 (16.4) |
| Situation | India need 38 off 20 balls |
| Run rates | CRR 8.88 · RRR 11.40 |
| Striker | Aarav Rao 67* (42) |
| Non-striker | Dev Shah 24 (15) |
| Bowler | Liam Cole 3.4–0–35–1 |
| This over | 2, 4, dot, 6, empty, empty |
| Latest | 16.4 · SIX · Rao sends it over long-on! |
| Previous | 16.3 · Dot · Rao defends back to Cole. |
| Previous | 16.2 · FOUR · Rao drives through cover. |
| Previous | 16.1 · 2 runs · Rao comes back for two. |
| Prediction open | Over 18. Over 17 is in progress. |

16.4 means 16 overs and four legal balls. Show wides and no-balls as extra delivery markers without consuming legal slots. Separate the upcoming over number from the score notation. Never present the demo as a real ongoing match.

### First screens to deliver

**Mobile Live Match Centre**

1. Slim header with back, compact wordmark, Demo label, connection status and bell. Keep the live score visible without a login wall.
2. Pistachio scoreboard with an offset forest shadow. Put IND 148/3 and 16.4 overs in large type, AUS 185/6 (20) as the comparison and “India need 38 off 20 balls” in bold. Include CRR and RRR. Add a small seam accent in an empty corner. No generic welcome headline or search bar here.
3. Short tabs for Live, Scorecard, Stats and Predict. Use a heavy underline and text weight to mark selection.
4. Compact batting rows with a bat icon and accessible striker label, bowler line and six delivery slots. Filled circles for completed balls, dashed rings for upcoming ones. Use “•” for dot with a text alternative.
5. A slim lavender Radio strip with an explicit play button, “Krikbuzz Radio”, a small waveform and language selector. Start paused. Render the latest commentary immediately below. Avoid duplicating the same sentence in two panels.
6. Chronological feed with newest first, over number, outcome, commentary and optional evidence link. Preserve reading position when scrolled away and offer “3 new balls · Go live”.
7. Floating lime bottom pill with Home, Live, Ask, Fans and Me. Mark Live with a filled icon and dot. Respect device safe areas and reserve enough scroll padding to reveal the final row.
8. Fit score, chase equation, ball strip and latest commentary in the first 844 px when feasible. On scroll collapse the hero to a sticky score strip. Keep it clear of the tab bar and any sheet.

**Desktop Live Match Centre**

Use a compact top navigation with wordmark, Home, Live, Ask, Fans, connection status and profile. Hide mobile bottom navigation. Use a wide scoreboard across the content area. Below it, use a roughly 2:1 layout. Put tabs, players, this over and feed on the left. Put Radio, next-over prediction and a compact Ask/Chat switcher on the right. Show one active conversation panel at a time. Keep the score dominant and align column edges. Avoid large unused whitespace.

Create named components and variants wherever supported. Keep copy realistic. Deliver the two primary screens before expanding the rest of the app.

---

## Follow-up prompts

### 1 · Home, match discovery and navigation

Continue the approved Krikbuzz visual system. Create mobile and desktop Home, match list and match result views. Home should most closely echo the supplied sports reference. Add a small avatar and greeting, bell, a bold two-line “LIVE CRICKET” heading, and a large pistachio featured match panel with a cutout batter, score, chase equation and “Watch live”. Use a subtle ball seam behind the athlete. Make the entire card open the existing match screen.

Below, show compact Upcoming and Results sections with dates in IST, team names, format and reminders. Label simulated fixtures as examples. Include a realistic state with only one demo and no upcoming fixtures. Hide search when there is only one match. Show a completed result with winner, margin, innings totals and a route to highlights. Show how the looping demo returns to a new match cycle. Home, Live, Ask, Fans and Me must have consistent destinations and active states.

### 2 · Scorecard, analytics and innings summary

Extend the approved match centre. Build the Scorecard and Stats tabs at phone and desktop widths, preserving the compact sticky match header. Include an innings switcher, batting columns for runs, balls, fours, sixes and strike rate, bowling columns for overs, maidens, runs, wickets and economy, extras, total, partnerships and fall of wickets. Keep player names visible and numeric columns aligned. On narrow screens prioritize essential columns and offer row expansion for details. Reconcile totals with extras. Show batting yet to come and an empty second innings.

Design over-by-over bars, a cumulative runs comparison, wicket markers and an estimated win probability with a short explanation of uncertainty. Label both series directly and use distinct line patterns. Provide a readable data table alternative. Add a wagon wheel only when shot data exists. For What If, show a clearly labeled hypothetical change, separate from the real score. At 38 needed off 20, scoring 12 off the next six legal deliveries leaves 26 off 14 with a required rate of 11.14. Include Reset.

Design a first-innings summary for AUS 185/6 with exactly three linked highlights and a target of 186. Use a separate innings-end snapshot. Avoid invented precise statistics beyond the supplied fixture unless you also create consistent supporting data for them.

### 3 · Predictions, rankings and fan chat

Build the Predict tab and Fans area using the approved components. In a butter-yellow panel show “Predict over 18”, three large options “0–5”, “6–10”, “11+”, a clear selected state and “Lock prediction”. Explain “10 points for correct · 3 for an adjacent range”. At 16.4 show “Closes when over 18 starts”. Avoid a fixed time countdown because illegal deliveries can extend the over.

Show open, selected, submitting, confirmed, already entered, locked, missed, settled and void states. Use a separate later snapshot for settlement. Example: selected 6–10, actual 9, +10 points. Display live rank, player, total points, own highlighted row, ties and empty leaderboard. Include history and optional streak badges.

Create moderated match chat with avatars, timestamps, quick reactions, unread count, send field and keyboard-safe composer. Add guest sign-in, pending moderation, rejected abuse, temporary moderation outage, retry and rate-limit states. Limit is five messages per ten seconds. Preserve unsent text. Keep incoming messages from disrupting someone reading older messages. Show Fans navigation from the live screen and a return route.

### 4 · Radio, Ask the Match and Rewind

Create the expanded lavender Radio player as a mobile bottom sheet and desktop side panel. Include play/pause, language, volume, subtitles, optional crowd audio and minimize. Show paused, playing, buffering, unavailable and text-only fallback states. Animate the waveform only while playing. English is the initial language. Show Hindi and Hinglish as selectable only in a variant where available.

Create Ask the Match with text entry, microphone, suggested questions, listening, editable transcript, cancel, answer, read-aloud, permission denied and text fallback. Example question “How fast must India score?” Answer “India need 38 from 20 balls, or 11.40 runs per over.” Link to the scorecard and a small calculation disclosure. For “Where will the next ball go?” show “I can’t tell from the match data.” Clicking a delivery citation opens the relevant ball and provides a route back. Keep the live score accessible.

Create peach Rewind as a dismissible card after reconnecting. Use the four deliveries at 16.1–16.4. Show “You missed 4 balls”, “12 runs · 1 four · 1 six · 0 wickets”, “Rao finished the stretch with a six over long-on”, plus Listen, View balls and Go live. The live score recovers independently. Include a summary-loading state that already shows the verified counts.

### 5 · Authentication, profile, settings and admin

Design guest, signup, login, profile and settings. Guests can watch scores, listen and view rankings. Ask for login only when entering a protected interaction. Preserve the intended destination and draft after authentication. Signup uses name, email and password with no role picker. Include inline errors, show password, submitting, session expired and logout. Profile includes prediction history, accuracy, badges and notification preferences.

Design opt-in wicket alerts, supported and unsupported browser states, denied permission, audio language and reduced motion. Include an offline PWA scorecard with “Last updated [time] IST”, stale status, disabled live actions and automatic return to live.

Create a separate admin-only operational view with active fans, server instances, delivery latency, last delivery, database and Redis health, queue depth, AI errors and replay counts. Distinguish sample values from real measurements. Show guarded simulator controls, confirmation and recovery, and access denied for fans. Preserve the always-live demo. Keep admin controls out of fan navigation.

### 6 · Interactive flows, resilience and handoff

Connect the approved designs as an interactive prototype where supported. Otherwise provide a screen map and a table listing each trigger, destination, feedback and return action. Demonstrate these paths.

1. Guest opens Home → watches demo → plays Radio → minimizes player → opens scorecard.
2. Guest selects Predict → signs in → returns to over 18 → submits once → sees locked state → views result and leaderboard.
3. Fan loses network → reads cached score → reconnects → sees Rewind → opens missed deliveries → returns live.
4. Fan asks by voice → checks transcript → sees grounded answer → follows citation → returns to conversation.
5. Fan posts a message → sees moderation feedback → edits and retries.
6. Admin opens diagnostics → sees a degraded service → returns to normal status.

Build reusable variants for loading, empty, error, retry, stale, reconnecting, offline, permission denied and reduced motion. Design a subtle score change, brief boundary emphasis and wicket label. Avoid full-screen flashes. Use short transitions around 150–250 ms. Keep navigation, score and focus stable during updates. Support keyboard dismiss and focus return on sheets, accessible labels and polite announcements for important events.

Deliver a component sheet, token list, page inventory, responsive rules, interaction map, asset list with usage rights, and developer notes for Next.js, Tailwind and shadcn/ui. Document which interactions are simulated, which data is illustrative and which states still need implementation. Do not claim working APIs, speech, moderation or WebSocket performance from a prototype.

---

## Review checklist

- [ ] The first screen is an actual live match. Score, chase equation and latest ball can be found in seconds.
- [ ] The reference is recognizable through type, ink outlines, lime navigation and limited shadows. No badminton or booking content remains.
- [ ] At 360 px, long names, keyboard, browser controls and bottom navigation do not obscure the score, actions or composer.
- [ ] Desktop uses available width without stretching a phone screen or duplicating navigation.
- [ ] Every number agrees across the scoreboard, feed, Rewind and Ask. Different match moments are explicitly labeled.
- [ ] Guest viewing works conceptually without an account. Every protected action has a return path.
- [ ] Every visible action has a destination or an explained disabled state.
- [ ] Audio starts by choice. Motion, sound and color are never the only way to convey an event.
- [ ] The UI distinguishes live, simulated, hypothetical, estimated and cached data.
- [ ] Review P0 and P1 screens before spending time on decorative features.
