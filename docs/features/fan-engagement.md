# Predictions and fan chat

## Accounts

Predictions, chat posting, reactions, Ask questions, and personal account
statistics require a signed-in account. Registration creates a `fan` role;
registration does not grant administrator privileges.

The browser stores the opaque session token in `sessionStorage`. Requests send
it as `Authorization: Bearer <token>`. Server sessions expire after seven days
and are revoked on logout.

## Over predictions

During an active innings, a fan can pick one run bucket for the upcoming over:

- `0-5`
- `6-10`
- `11+`

The prediction window closes when the first delivery of the over starts,
including an illegal delivery. Only one pick per user, match cycle, innings,
and over is allowed.

| Outcome | Points |
|---|---:|
| Exact bucket | 10 |
| Adjacent bucket | 3 |
| Non-adjacent bucket | 0 |
| Incomplete or unplayed over | Void, 0 points |

The server settles picks when an over completes. Pending and void picks do not
count in the accuracy or streak calculations. The client may retain an
unsubmitted draft in the current browser session so a fan can sign in and
return to the prediction.

## Picks, achievements, and rankings

**My predictions** shows up to the latest 100 picks. **Achievements** calculates
exact-pick streaks from that recent set and lists milestones for a first exact
pick, three exact picks in a row, and ten exact picks. The leaderboard ranks
settled points across demo cycles; tied point totals share a rank.

## Fan chat

Chat history is public and returns the latest 60 messages. Sending a message
requires authentication and accepts text up to 250 characters. Users may send
at most five messages per ten seconds and perform at most twenty reactions per
ten seconds.

The server applies deterministic text checks for empty input, control
characters, repeated links, and abusive content. When Gemini is configured, it
also performs moderation. Rejected messages are not saved. If configured
moderation is unavailable or its daily allowance is exhausted, publication
fails with a retryable service error rather than bypassing moderation.

The reaction API currently supports `🔥` and `🏏`. The composer emoji picker
can also insert emojis into message text.

## Leaderboard and privacy notes

Leaderboard rows expose display names and aggregate points, not email
addresses. Chat messages expose the sender's display name, message text, and
timestamp. Do not enter private or sensitive information into public chat.

For exact routes and request bodies, see [HTTP and WebSocket API](../api-reference.md).
