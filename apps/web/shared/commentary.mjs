export function fallbackCommentary(ball) {
  if (ball.wicket) return "Wicket (" + ball.wicket + ").";

  const extraRuns = ball.extraRuns ?? ball.runs;
  if (ball.extra === "wide")
    return extraRuns + (extraRuns === 1 ? " wide." : " wides.");
  if (ball.extra === "noBall") {
    const noBall = extraRuns + (extraRuns === 1 ? " no-ball" : " no-balls");
    const batRuns = ball.batRuns
      ? ", " +
        ball.batRuns +
        (ball.batRuns === 1 ? " run" : " runs") +
        " off the bat"
      : "";
    return noBall + batRuns + ".";
  }
  if (ball.extra === "bye")
    return extraRuns + (extraRuns === 1 ? " bye." : " byes.");
  if (ball.extra === "legBye")
    return extraRuns + (extraRuns === 1 ? " leg bye." : " leg byes.");
  if (ball.batRuns === 0) return "Dot ball.";
  return (
    ball.batRuns + (ball.batRuns === 1 ? " run" : " runs") + " off the bat."
  );
}

export function ballCommentary(ball) {
  const commentary = ball.commentary?.trim();
  const mentionsPlayer = [ball.bowler, ball.batsman].some(
    (name) =>
      name &&
      commentary?.toLocaleLowerCase().includes(name.toLocaleLowerCase()),
  );
  return ball.commentarySource === "ai" &&
    commentary &&
    !ball.wicket &&
    !ball.extra &&
    !mentionsPlayer
    ? commentary
    : fallbackCommentary(ball);
}
