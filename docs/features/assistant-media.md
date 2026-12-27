# Ask, audio, and analysis

## Ask the Match

Ask requires a signed-in fan and accepts a question up to 250 characters. The
server normalizes the question and maps supported phrasing to fixed
scorecard-backed calculations. Answers can cover:

- Current score, target, required/current run rate, and the last delivery.
- Top scorer, a named batter's score, most wickets, and best bowling economy.
- Current partnership, extras, and the highest-scoring completed over.
- Counts of runs, wickets, fours, sixes, or boundaries in recent completed
  overs.
- A limited hypothetical next-over chase question.

Answers include evidence links to the scorecard or relevant deliveries where
available. Unsupported, ambiguous, unrelated, or future-looking questions
receive a refusal. Optional Gemini use only classifies an unfamiliar question
into an approved calculation; the model does not provide the answer or query
the database.

### Following an answer

During a chase, the leading batter may belong to the first innings. Open the
scorecard link in the answer to see that innings. If the simulator has moved
on to a new match while the answer is open, the link leads to the completed
match. Recaps also link to the innings they describe.

## AI processing

Ask the Match uses the model only when the built-in parser cannot classify a
question. For example, a request for the top scorer becomes a calculation over
the stored batting figures.

```mermaid
flowchart TD
    Q["Fan question"] --> P{"Known wording?"}
    P -->|Yes| C["Run approved calculation"]
    P -->|No| G{"AI available?"}
    G -->|Yes| M["Classify with Gemini"]
    M --> V{"Valid intent?"}
    V -->|Yes| C
    G -->|No| R["Explain the limitation"]
    V -->|No| R
    D[("Stored scorecard")] --> C
    C --> A["Answer with evidence links"]
    classDef success fill:#d9f9b0,stroke:#39601c,color:#152c0c
    class A success
```

Classification requires a configured key and remaining daily budget. The server
checks the intent and any player name, then discards model-written answers. Commentary and innings
recaps use separate writing and review jobs, each with its own attempt budget.

## Voice assistant

The browser Speech Recognition API can turn speech into an editable question.
The user reviews the transcript before submitting it. **Read aloud** uses the
configured Gemini voice to narrate the stored-scorecard answer in English.
It generates audio on request and shares the Radio audio allowance. If Gemini
audio is unavailable, fans can read the answer or select **Use browser voice**.
Microphone input depends on browser support and permissions.

## Krikbuzz Radio

Radio plays commentary for the latest delivery, with English, Hindi, and
Hinglish choices and a saved volume preference. If Gemini TTS is configured,
the server generates shared WAV clips and caches them for reuse. Radio does
not fall back to browser speech; unavailable Gemini audio is reported to the
viewer. Spoken commentary uses event-specific transcripts with player names
and guides TTS toward a lively, conversational live-radio delivery with
event-specific emphasis.

The compact Radio card on the live screen also provides a language selector.
Starting commentary keeps it on for incoming deliveries until it is stopped or
the user navigates away from the live screen.

Generated audio is limited to recent deliveries: new clips are generated only
for the most recent seven deliveries, while cached clips may remain available
within the 90-delivery window. Audio responses support byte ranges for
streaming.

## Match rewind

When the live connection recovers, the app records the missed sequence range.
Rewind summarizes runs, wickets, fours, and sixes for that range, shows the
most recent missed deliveries, and can read a non-empty recap aloud using
Gemini TTS. Browser speech is not used. Rewind does not change the match state.

## Innings summaries and commentary

Score-based commentary is always available. When Gemini is enabled, background
workers may write commentary and three-highlight innings recaps. The app
verifies generated text against scorecard evidence and labels AI-written
content. If generation is pending, fails, or reaches its daily limit, computed
scorecard text remains available.

When outcome reuse is enabled, a context-free phrase can be reused for a
matching delivery outcome and combined with current player and score data.
This reduces provider calls but can make phrasing repeat.

## Analytics and what-if

Analytics displays cumulative score and per-over runs. The chase estimate is
an illustrative formula, not a validated prediction.

The What if? screen lets a viewer change projected runs for the next six
deliveries during an active chase. It is local hypothetical UI and never writes
to the database. The API also supports a bounded hypothetical number of runs
and balls.

The Wagon wheel view is intentionally unavailable because the simulator does
not record shot coordinates.
