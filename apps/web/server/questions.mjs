// Each intent has a closed grammar and a scorecard calculation. No model-supplied
// queries or player names are passed to storage.
export function scorecardLinks(match, positions = [match.active]) {
  const unique = [...new Set(positions)];
  return unique.map((position) => ({
    label:
      unique.length > 1
        ? "Scorecard · " + match.innings[position - 1].batting.name
        : "Scorecard",
    href:
      (match.result ? "#result-" + match.cycle : "#scorecard") + "-" + position,
  }));
}
const total = (values) => values.reduce((sum, n) => sum + n, 0);
const counts = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10 };
const recent =
  /^how many (boundaries|fours|sixes|runs|wickets) (?:were (?:hit|scored|taken) )?in (?:the )?last (one|two|three|four|five|six|ten|[1-9]|1[0-9]|20) overs?$/i;
export function needsHistory(question) {
  return recent.test(normalize(question));
}
export function normalize(text) {
  return text
    .trim()
    .replace(/[?.!]+$/u, "")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}
export function scorecardAnswer(q, match, history = []) {
  const inn = match.innings.at(-1);
  const card = (answer, positions) => ({
    answer,
    evidence: scorecardLinks(match, positions),
  });
  const bowlingInnings = (leaders) =>
    match.innings.flatMap((innings, index) =>
      innings.bowl.some((bowler) => leaders.includes(bowler))
        ? [index + 1]
        : [],
    );
  if (q === "current run rate" || q === "what is the current run rate")
    return card(
      inn.legal
        ? inn.batting.name +
            " are scoring " +
            match.crr.toFixed(2) +
            " runs per over."
        : "No legal ball yet.",
    );
  if (q === "most wickets" || q === "who has taken the most wickets") {
    const bowlers = match.innings.flatMap((i) => i.bowl);
    const best = Math.max(0, ...bowlers.map((b) => b.wickets));
    const leaders = bowlers.filter((b) => b.wickets === best);
    return card(
      best
        ? leaders.map((b) => b.name).join(", ") +
            " — most wickets in the match (" +
            best +
            ")."
        : "No bowler has taken a wicket yet.",
      best ? bowlingInnings(leaders) : undefined,
    );
  }
  const player =
    /^how many runs (?:has|did) ([a-z ]+) (?:score|scored|made|make)$/.exec(
      q,
    ) ?? /^([a-z ]+)'s (?:score|runs)$/.exec(q);
  if (player) {
    const names = [...inn.batting.players, ...inn.fielding.players].filter(
      (name) =>
        [name.toLowerCase(), name.split(" ").at(-1).toLowerCase()].includes(
          player[1],
        ),
    );
    if (names.length > 1)
      return {
        answer: "Please specify " + names.join(" or ") + ".",
        evidence: [],
      };
    if (names.length !== 1) return;
    const name = names[0];
    const index = match.innings.findIndex((i) =>
      i.batting.players.includes(name),
    );
    const team = match.innings[index];
    const b = team?.bat.slice(0, team.next).find((b) => b.name === name);
    if (!b)
      return card(
        name + " has not batted yet.",
        team ? [index + 1] : undefined,
      );
    return card(
      name +
        " has " +
        b.runs +
        " runs from " +
        b.balls +
        " balls, including " +
        b.fours +
        " fours and " +
        b.sixes +
        " sixes.",
      [index + 1],
    );
  }
  if (
    /^(?:who has (?:the )?(?:best|lowest) (?:bowling )?economy(?: rate)?|most economical bowler)$/.test(
      q,
    )
  ) {
    const bowlers = match.innings
      .flatMap((i) => i.bowl)
      .filter((b) => b.balls > 0);
    if (!bowlers.length) return card("No legal balls have been bowled yet.");
    const best = bowlers.reduce((a, b) =>
      a.runs * b.balls <= b.runs * a.balls ? a : b,
    );
    const leaders = bowlers.filter(
      (b) => b.runs * best.balls === best.runs * b.balls,
    );
    return card(
      leaders
        .map(
          (b) =>
            b.name + " (" + b.runs + " runs off " + b.balls + " legal balls)",
        )
        .join(", ") +
        " — best economy of " +
        ((6 * best.runs) / best.balls).toFixed(2) +
        " runs per over.",
      bowlingInnings(leaders),
    );
  }
  if (/^(?:(?:what is|what's) (?:the )?)?(?:current )?partnership$/.test(q)) {
    if (match.result)
      return card("The match is over. There is no current partnership.");
    return card(
      inn.bat[inn.striker].name +
        " and " +
        inn.bat[inn.partner].name +
        " have added " +
        inn.standRuns +
        " runs off " +
        inn.standBalls +
        " legal balls.",
    );
  }
  if (
    /^(?:extras|how many (?:extras|runs (?:came )?from extras)(?: (?:in )?this innings)?)$/.test(
      q,
    )
  ) {
    const e = inn.extras;
    return card(
      inn.batting.name +
        " have " +
        total(Object.values(e)) +
        " extras, including " +
        e.wide +
        " wides, " +
        e.noBall +
        " no-balls, " +
        e.bye +
        " byes and " +
        e.legBye +
        " leg byes.",
    );
  }
  if (
    /^(?:which over was (?:the )?most expensive|most expensive over|highest scoring over)$/.test(
      q,
    )
  ) {
    const totals = match.innings.flatMap((i, inningsIndex) =>
      i.overTotals.map((runs, index) => ({
        runs,
        over: index + 1,
        position: inningsIndex + 1,
        team: i.batting.name,
      })),
    );
    if (!totals.length) return card("No over has ended yet.");
    const max = Math.max(...totals.map((o) => o.runs));
    const leaders = totals.filter((o) => o.runs === max);
    return card(
      "Highest total among ended overs is " +
        max +
        " runs. " +
        leaders.map((o) => o.team + " over " + o.over).join(", ") +
        ".",
      leaders.map((o) => o.position),
    );
  }
  const scenario =
    /^what (?:happens )?if (india|australia|we|the chasing team) scores? (\d{1,2}) (?:runs )?in (?:the )?next over$/.exec(
      q,
    );
  if (scenario) {
    const runs = Number(scenario[2]);
    if (
      match.result ||
      inn.target === null ||
      match.remaining < 6 ||
      runs > 36 ||
      !["we", "the chasing team", inn.batting.name.toLowerCase()].includes(
        scenario[1],
      )
    )
      return;
    const needed = match.needed - runs,
      left = match.remaining - 6;
    const outcome =
      needed <= 0
        ? "the target would be reached"
        : left
          ? needed +
            " would be needed off " +
            left +
            " balls at " +
            ((6 * needed) / left).toFixed(2) +
            " per over"
          : needed === 1
            ? "the scores would be tied"
            : "the chase would fall short";
    return card(
      "Hypothetical — with " +
        runs +
        " runs in the next 6 legal balls, " +
        outcome +
        ".",
    );
  }
  const window = recent.exec(q);
  if (window) {
    const count = counts[window[2]] ?? Number(window[2]);
    const last = Math.floor(inn.legal / 6);
    if (last < count)
      return card(
        "Only " + last + " complete overs have been bowled in this innings.",
      );
    const balls = history.filter(
      (b) =>
        b.cycle === match.cycle &&
        b.innings === match.active &&
        b.seq <= match.seq &&
        b.over > last - count &&
        b.over <= last,
    );
    if (balls.filter((b) => b.legal).length !== count * 6) return;
    const metric = window[1];
    const value = total(
      balls.map((b) =>
        metric === "runs"
          ? b.runs
          : Number(
              metric === "wickets"
                ? !!b.wicket
                : metric === "boundaries"
                  ? [4, 6].includes(b.batRuns)
                  : b.batRuns === (metric === "fours" ? 4 : 6),
            ),
      ),
    );
    const result = card(
      inn.batting.name +
        " — " +
        value +
        " " +
        metric +
        " in the last " +
        count +
        " completed " +
        (count === 1 ? "over" : "overs") +
        " of this innings.",
    );
    result.evidence.push(
      { label: "First delivery", href: "#ball-" + balls[0].seq },
      { label: "Last delivery", href: "#ball-" + balls.at(-1).seq },
    );
    return result;
  }
}
