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

Chat history is public and returns up to 60 recent messages. Sending a message
requires authentication and accepts text up to 250 characters. Users may send
at most five messages per ten seconds and perform at most twenty reactions per
ten seconds.

Before publishing a message, the server checks for control characters,
repeated links, insults, slurs, and threats. The checks cover common English,
Hindi, and Hinglish abuse, including variants that use spaces, punctuation,
or number substitutions. Normal match criticism is allowed. Chat history also
filters messages that match these rules.

The local filter includes a curated copy of the upstream Hindi blocklist.
Common cricket terms such as `chakke` are excluded from unconditional
blocking. [LDNOOBW Hindi source](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/blob/165de96d5b3c960a3bf4cd33a38e535648c88504/hi) ·
[Shutterstock attribution and CC BY 4.0 license](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/blob/master/README.md)

When Gemini is configured, it reviews the messages that pass these checks.
Rejected submissions stay out of the chat. If the review service is
unavailable or its daily allowance is exhausted, the server returns a retryable
error and leaves the message unpublished.

The reaction API currently supports `🔥` and `🏏`. The composer emoji picker
can also insert emojis into message text.

Select **Delete** beside one of your own messages and confirm. The message and
its reactions are removed from the public thread for everyone.

## Leaderboard and privacy notes

Leaderboard rows expose display names and aggregate points, not email
addresses. Chat messages expose the sender's display name, message text, and
timestamp. Do not enter private or sensitive information into public chat.

For exact routes and request bodies, see [HTTP and WebSocket API](../api-reference.md).
