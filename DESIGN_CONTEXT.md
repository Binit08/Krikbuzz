# Krikbuzz Live · Design context

## Paste into SuperDesign

Continue the existing **Krikbuzz Live** project. Use the approved Home, Match Centre, Scorecard and Predict & Fans screens as visual references. Generate only the missing flow requested below. Deliver flat, high-fidelity screens at 390 × 844 and 1440 × 960. Check 360 px and 768 px layouts. Show usable app screens without phone mockups. Preserve the current navigation, cricket seam wordmark, typography and sample match.

**Visual language**  
Use a warm #FAFAF7 background, forest #152B0C text, #4D5B48 secondary text, #D9E1D4 dividers and white data surfaces. Use pistachio #CDF6A8 for match information, lime #8BEA27 for primary actions, lavender #DED2FF for Radio and insight panels, yellow #FFE680 for predictions, peach #FFD6B5 for Rewind and coral #FF5858 for wicket emphasis. Keep body copy dark and legible. Use Archivo Black for short uppercase headings, Barlow Condensed Bold for scores and DM Sans for text and tabular data. Primary panels have 1.5–2 px ink outlines, 20–32 px corners and solid 3 px offset shadows. Use thin separators inside tables. Keep one dominant action per view.

**Navigation and layout**  
Desktop has an 80 px header and a centered content area up to 1240 px. Mobile uses a 54 px header, 16 px gutters and a floating lime bottom pill with Home, Live, Ask, Fans and Me. Reserve safe space for navigation and the keyboard. Match tabs are Live, Scorecard, Stats and Predict. Fans and Predict open the same space. Show a compact sticky score on secondary match screens. At small widths stack panels. Use labeled icons, visible focus, 44 px touch targets, reduced motion and explicit stale, unavailable and error states. Audio starts only on request.

**Data continuity**  
Simulated T20. Australia 185/6 after 20 overs. India 148/3 after 16.4 chasing 186. India need 38 from 20 balls. CRR 8.88, RRR 11.40. Rao 67* (42), Shah 24 (15), Cole 3.4–0–35–1. Current over 2, 4, dot, 6, two open slots. Over 17 is underway. Predict over 18 with 0–5, 6–10 or 11+. Award 10 for correct and 3 for adjacent. Label estimates and hypothetical outcomes. Show settled predictions in a later match snapshot. Do not imply a working connection or moderation service in a static preview.

## Remaining design requests

Append one numbered request at a time to the context above.

1. **Authentication and Me.** Create sign up, login, guest gate, invalid credentials, expired session, logout and profile. Guests watch freely. Restore the intended action after login and recheck prediction eligibility. Include history, accuracy, language, accessibility and notification preferences. Never expose an admin role picker.
2. **Leaderboard and Fans.** Extend the existing prediction panel with selected, submitting, locked, missed, correct, adjacent, incorrect and void states. Add ranked fans, own rank, points, ties and history. Include a desktop two-column Fans layout with chat beside predictions, moderation pending, rejected, rate limited, unread and retry states.
3. **Ask the Match.** Design a mobile sheet and desktop conversation with typed questions, microphone permission, listening, transcript edit, answer, read aloud, unsupported question and evidence links. Example question “What rate do India need?” Link 11.40 to the calculation 38 × 6 / 20 and return to the conversation.
4. **Radio and Rewind.** Expand the player with play, stop, captions, language, minimized playback, buffering and fallback. Show reconnect recovery after missing four balls, 12 runs, one four, one six and no wickets. Include replay links, listen and go live.
5. **Results and analytics.** Create a completed match detail, full historical scorecard and innings summary with three linked highlights. Add worm chart, momentum, shot map when data exists and an explicitly hypothetical What If view. Keep the 192/4 versus 164/8 historical result separate from the ongoing demo.
6. **Offline and alerts.** Design a cached scorecard with last update in IST, offline actions disabled, reconnecting, restored and unavailable states. Include wicket push permission, denied and unsupported variants and an alert inbox.
7. **Admin.** Create restricted diagnostics with actual metric labels, simulator health, active clients, delivery latency, replay counts, queue health and guarded simulator controls. Include access denied and degraded service states.

## Implementation map

| Local view | Current coverage |
|---|---|
| /#home | Home and discovery, upcoming empty state, expandable result summaries. The linked athlete image returned 404, so the local hero uses cricket artwork. |
| /#live | Match Centre, sample commentary, basic speech playback and question preview |
| /#scorecard | Both innings, batting, bowling, partnerships, wickets and illustrative analytics |
| /#stats | Same innings data with insights first |
| /#fans | Shared prediction selection, local chat and reactions. Desktop adapted from mobile. |

These are frontend previews with in-memory state. Full authentication, AI, persistent chat, realtime scoring, moderation and push delivery require backend or device integration. Use PROPOSAL.md for system requirements and SUPERDESIGN.md for the original detailed brief.
