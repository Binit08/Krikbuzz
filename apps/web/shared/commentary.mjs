function choose(ball, lines) {
  const seq = Number.isSafeInteger(ball.seq) ? Math.max(0, ball.seq) : 0;
  return lines[seq % lines.length];
}

function runsText(runs) {
  return runs + (runs === 1 ? " run" : " runs");
}

export function fallbackCommentary(ball) {
  const batter = ball.batsman || "The batter";
  const bowler = ball.bowler || "The bowler";
  const matchup = bowler + " to " + batter;
  const batRuns = ball.batRuns ?? 0;
  const extraRuns = ball.extraRuns ?? ball.runs ?? 0;

  if (ball.wicket === "caught")
    return choose(ball, [
      "Gone! " + batter + " is caught out.",
      "A wicket for " + bowler + "; " + batter + " is caught.",
      "Caught, and " + batter + " has to go.",
    ]);
  if (ball.wicket === "bowled")
    return choose(ball, [
      "Bowled! " + batter + " is out.",
      "Cleaned up! " + bowler + " gets " + batter + ".",
      "The stumps are hit; " + batter + " is gone.",
    ]);
  if (ball.wicket === "run out")
    return choose(ball, [
      "Run out! " + batter + " is gone.",
      "A run-out sends " + batter + " back.",
      "That's a run-out! " + batter + " has to go.",
    ]);
  if (ball.wicket)
    return "Wicket! " + batter + " is out (" + ball.wicket + ").";

  if (ball.extra === "wide")
    return choose(ball, [
      "Wide called; " + runsText(extraRuns) + " added.",
      bowler +
        " strays wide, and the batting side gets " +
        runsText(extraRuns) +
        ".",
      "That's wide. " + runsText(extraRuns) + " to the total.",
    ]);
  if (ball.extra === "noBall") {
    const bat = batRuns
      ? runsText(batRuns) + " off the bat"
      : "no runs off the bat";
    return choose(ball, [
      "No-ball from " +
        bowler +
        "; " +
        bat +
        ", plus " +
        runsText(extraRuns) +
        " in extras.",
      "No-ball called. " + runsText(extraRuns) + " in extras.",
      bowler +
        " concedes a no-ball; " +
        runsText(extraRuns) +
        " in extras, " +
        bat +
        ".",
    ]);
  }
  if (ball.extra === "bye")
    return choose(ball, [
      matchup + ": " + runsText(extraRuns) + " in byes, none off the bat.",
      runsText(extraRuns) + " bye" + (extraRuns === 1 ? "" : "s") + " added.",
      bowler + " to " + batter + ": " + runsText(extraRuns) + " in byes.",
    ]);
  if (ball.extra === "legBye")
    return choose(ball, [
      matchup + ": " + runsText(extraRuns) + " in leg byes.",
      runsText(extraRuns) +
        " leg bye" +
        (extraRuns === 1 ? "" : "s") +
        "; none off the bat.",
      batter + " gets " + runsText(extraRuns) + " in leg byes.",
    ]);
  if (batRuns === 0)
    return choose(ball, [
      "No run. " + bowler + " keeps it tight.",
      "Dot ball; " + batter + " can't get it away.",
      matchup + ": nothing off that one.",
    ]);
  if (batRuns === 6)
    return choose(ball, [
      "That's gone all the way! Six to " + batter + ".",
      "Six! " + batter + " clears the boundary.",
      "What a hit! " + batter + " sends it over the rope for six.",
    ]);
  if (batRuns === 4)
    return choose(ball, [
      "That's four! " + batter + " finds the boundary.",
      "Boundary! " + batter + " picks up four.",
      "Four runs; " + batter + " moves the score along.",
    ]);
  if (batRuns === 1)
    return choose(ball, [
      "Just the one for " + batter + ".",
      "A single; " + batter + " keeps the board moving.",
      "One taken by " + batter + ".",
    ]);
  if (batRuns === 2)
    return choose(ball, [
      "A couple for " + batter + ".",
      "Two runs, worked away by " + batter + ".",
      batter + " picks up a pair.",
    ]);
  return choose(ball, [
    runsText(batRuns) + " for " + batter + ".",
    batter + " works " + batRuns + " runs from that delivery.",
    batter + " adds " + runsText(batRuns) + ".",
  ]);
}

export function ballCommentary(ball) {
  const commentary = ball.commentary?.trim();
  const mentionsBatter =
    ball.batsman &&
    commentary?.toLocaleLowerCase().includes(ball.batsman.toLocaleLowerCase());
  return ball.commentarySource === "ai" &&
    commentary &&
    !ball.wicket &&
    !ball.extra &&
    !ball.reusedPhrase &&
    mentionsBatter &&
    !/\b(?:the batter|the batsman|the bowler|the delivery)\b/i.test(commentary)
    ? commentary
    : fallbackCommentary(ball);
}

export function spokenCommentary(ball, language = "en") {
  if (language === "en") return ballCommentary(ball);

  const batter = ball.batsman || "बल्लेबाज़";
  const bowler = ball.bowler || "गेंदबाज़";
  const batRuns = ball.batRuns ?? 0;
  const extraRuns = ball.extraRuns ?? ball.runs ?? 0;

  if (language === "hi") {
    if (ball.wicket) {
      const dismissal =
        {
          caught: "कैच आउट",
          bowled: "बोल्ड",
          "run out": "रन आउट",
        }[ball.wicket] ?? "विकेट";
      return batter + " आउट! " + dismissal + "।";
    }
    if (ball.extra === "wide")
      return bowler + " की वाइड; " + extraRuns + " अतिरिक्त रन।";
    if (ball.extra === "noBall")
      return (
        bowler +
        " की नो-बॉल; " +
        batRuns +
        " रन बल्ले से, " +
        extraRuns +
        " अतिरिक्त।"
      );
    if (ball.extra === "bye") return extraRuns + " बाई, बल्ले से कोई रन नहीं।";
    if (ball.extra === "legBye") return extraRuns + " लेग बाई।";
    if (batRuns === 6) return batter + " का छक्का!";
    if (batRuns === 4) return batter + " का चौका!";
    if (batRuns === 0)
      return bowler + " ने " + batter + " को कोई रन नहीं लेने दिया।";
    return batter + " के " + batRuns + " रन।";
  }

  if (ball.wicket) return batter + " out! " + ball.wicket + ".";
  if (ball.extra === "wide")
    return "Wide from " + bowler + "; " + extraRuns + " extra runs.";
  if (ball.extra === "noBall")
    return (
      "No-ball from " +
      bowler +
      "; " +
      extraRuns +
      " extra, " +
      batRuns +
      " off the bat."
    );
  if (ball.extra === "bye") return extraRuns + " byes, no runs off the bat.";
  if (ball.extra === "legBye") return extraRuns + " leg byes.";
  if (batRuns === 6) return "Six! " + batter + " ne chhakka lagaya.";
  if (batRuns === 4) return "Four! " + batter + " ne boundary maari.";
  if (batRuns === 0)
    return "Dot ball; " + bowler + " keeps " + batter + " quiet.";
  return batter + " scores " + batRuns + " runs.";
}
