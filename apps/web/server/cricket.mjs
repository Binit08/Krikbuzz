// Playing XIs from the 24 June 2024 T20 World Cup match. Bowling order is simulated.
const teams = [
  {
    name: "Australia",
    code: "AUS",
    players: [
      "Travis Head",
      "David Warner",
      "Mitchell Marsh",
      "Glenn Maxwell",
      "Marcus Stoinis",
      "Tim David",
      "Matthew Wade",
      "Pat Cummins",
      "Mitchell Starc",
      "Adam Zampa",
      "Josh Hazlewood",
    ],
    bowlingOrder: [8, 10, 7, 4, 9],
  },
  {
    name: "India",
    code: "IND",
    players: [
      "Rohit Sharma",
      "Virat Kohli",
      "Rishabh Pant",
      "Suryakumar Yadav",
      "Shivam Dube",
      "Hardik Pandya",
      "Ravindra Jadeja",
      "Axar Patel",
      "Kuldeep Yadav",
      "Jasprit Bumrah",
      "Arshdeep Singh",
    ],
    bowlingOrder: [10, 9, 5, 7, 8],
  },
];

export const overs = (balls) => Math.floor(balls / 6) + "." + (balls % 6);
export const rate = (runs, balls) => (balls > 0 ? (runs * 6) / balls : 0);

function innings(
  team,
  target = null,
  batting = teams[team],
  fielding = teams[1 - team],
) {
  return {
    team,
    batting,
    fielding,
    target,
    runs: 0,
    wickets: 0,
    legal: 0,
    deliveries: 0,
    overDeliveries: 0,
    overRuns: 0,
    bowlerRuns: 0,
    freeHit: false,
    striker: 0,
    partner: 1,
    next: 2,
    standRuns: 0,
    standBalls: 0,
    bat: batting.players.map((name) => ({
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      dismissal: null,
    })),
    bowl: (fielding.bowlingOrder ?? [6, 7, 8, 9, 10])
      .map((i) => fielding.players[i])
      .map((name) => ({ name, balls: 0, runs: 0, wickets: 0, maidens: 0 })),
    extras: { wide: 0, noBall: 0, bye: 0, legBye: 0 },
    falls: [],
    partnerships: [],
    timeline: [],
    overTotals: [],
  };
}

export function match(cycle = 1) {
  const first = (cycle - 1) % 2;
  return {
    id: "demo",
    cycle,
    toss: teams[first].name,
    innings: [innings(first)],
    result: null,
  };
}

const outcomes = [
  { bat: 0 },
  { bat: 0 },
  { bat: 0 },
  { bat: 0 },
  { bat: 1 },
  { bat: 1 },
  { bat: 1 },
  { bat: 1 },
  { bat: 1 },
  { bat: 2 },
  { bat: 2 },
  { bat: 3 },
  { bat: 4 },
  { bat: 4 },
  { bat: 4 },
  { bat: 6 },
  { bat: 6 },
  { extra: "wide", runs: 1 },
  { bat: 1, extra: "noBall", runs: 1 },
  { extra: "bye", runs: 1 },
  { extra: "legBye", runs: 1 },
  { wicket: "bowled" },
  { wicket: "caught" },
  { wicket: "run out" },
];

export function simulatedDelivery(seq) {
  const spread = Math.imul(seq ^ (seq >>> 16), 0x45d9f3b);
  const sample = Math.imul(spread ^ (spread >>> 16), 0x45d9f3b) >>> 0;
  return outcomes[sample % outcomes.length];
}

function swap(inn) {
  [inn.striker, inn.partner] = [inn.partner, inn.striker];
}

export function nextState(state, outcome, seq, at) {
  const previous = state;
  state = previous.result
    ? match(previous.cycle + 1)
    : structuredClone(previous);
  const position = state.innings.length;
  const inn = state.innings.at(-1);
  const overIndex = Math.floor(inn.legal / 6);
  const bowler = inn.bowl[overIndex % inn.bowl.length];
  const striker = inn.bat[inn.striker];
  const requiresLegal = outcome.extra !== "wide" && outcome.extra !== "noBall";
  // The match ends on the winning run. A boundary still earns its full
  // allowance unless the automatic penalty already won the chase.
  const needed = inn.target === null ? Infinity : inn.target - inn.runs;
  const extraRuns = Math.min(needed, outcome.runs ?? 0);
  const available = needed - extraRuns;
  const batRuns =
    available > 0 && [4, 6].includes(outcome.bat)
      ? outcome.bat
      : Math.min(available, outcome.bat ?? 0);
  const runs = batRuns + extraRuns;
  const canDismiss =
    (!inn.freeHit && requiresLegal) || outcome.wicket === "run out";
  const wicket = canDismiss && runs < needed ? (outcome.wicket ?? null) : null;
  const charged =
    outcome.extra === "bye" || outcome.extra === "legBye" ? batRuns : runs;

  inn.deliveries++;
  inn.overDeliveries++;
  inn.runs += runs;
  inn.overRuns += runs;
  inn.bowlerRuns += charged;
  inn.standRuns += runs;
  striker.runs += batRuns;
  bowler.runs += charged;
  if (outcome.extra) inn.extras[outcome.extra] += extraRuns;
  if (batRuns === 4) striker.fours++;
  if (batRuns === 6) striker.sixes++;
  if (outcome.extra !== "wide" && outcome.extra !== "noBall") striker.balls++;
  if (requiresLegal) {
    inn.legal++;
    bowler.balls++;
    inn.standBalls++;
  }
  if (wicket) {
    inn.wickets++;
    striker.dismissal = wicket;
    if (wicket !== "run out") bowler.wickets++;
    inn.falls.push({
      name: striker.name,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: overs(inn.legal),
      seq,
    });
    inn.partnerships.push({
      batters: [striker.name, inn.bat[inn.partner].name],
      runs: inn.standRuns,
      balls: inn.standBalls,
    });
    inn.standBalls = 0;
    inn.standRuns = 0;
    if (inn.legal < 120 && inn.next < inn.bat.length) inn.striker = inn.next++;
  } else {
    const completed =
      outcome.extra === "wide" || outcome.extra === "noBall" ? runs - 1 : runs;
    if (completed % 2) swap(inn);
  }

  const ball = {
    type: "ball",
    matchId: "demo",
    seq,
    cycle: state.cycle,
    innings: position,
    over: overIndex + 1,
    delivery:
      overIndex +
      "." +
      (requiresLegal ? ((inn.legal - 1) % 6) + 1 : (inn.legal % 6) + 1),
    legal: requiresLegal,
    runs,
    batRuns,
    extraRuns,
    extra: outcome.extra ?? null,
    wicket,
    freeHit: inn.freeHit,
    batsman: striker.name,
    bowler: bowler.name,
    at,
    score: {
      runs: inn.runs,
      wickets: inn.wickets,
      legal: inn.legal,
      overs: overs(inn.legal),
    },
  };
  if (outcome.extra === "noBall") inn.freeHit = true;
  else if (requiresLegal) inn.freeHit = false;
  const completeOver = requiresLegal && inn.legal % 6 === 0;
  const inningsEnd =
    inn.legal === 120 ||
    inn.wickets === 10 ||
    (inn.target !== null && inn.runs >= inn.target);
  if (completeOver || inningsEnd) {
    ball.overEnd = { runs: inn.overRuns, complete: completeOver };
    inn.overTotals.push(inn.overRuns);
    if (completeOver && inn.bowlerRuns === 0) bowler.maidens++;
    inn.overDeliveries = 0;
    inn.overRuns = 0;
    inn.bowlerRuns = 0;
    if (completeOver) swap(inn);
  }
  if (requiresLegal || inningsEnd)
    inn.timeline.push({ balls: inn.legal, runs: inn.runs, seq });
  if (inningsEnd) {
    ball.inningsEnd = true;
    if (position === 1)
      state.innings.push(
        innings(1 - inn.team, inn.runs + 1, inn.fielding, inn.batting),
      );
    else {
      state.result =
        inn.runs >= inn.target
          ? inn.batting.name +
            " won by " +
            (10 - inn.wickets) +
            (inn.wickets === 9 ? " wicket" : " wickets")
          : inn.runs === inn.target - 1
            ? "Match tied"
            : inn.fielding.name +
              " won by " +
              (inn.target - 1 - inn.runs) +
              (inn.target - inn.runs === 2 ? " run" : " runs");
      ball.result = state.result;
    }
  }
  return { state, ball };
}

export function snapshot(state, seq, at) {
  const inn = state.innings.at(-1);
  const remaining = 120 - inn.legal;
  const needed =
    inn.target === null ? null : Math.max(0, inn.target - inn.runs);
  const attempted = inn.overDeliveries > 0;
  const nextOver = Math.floor(inn.legal / 6) + 1 + Number(attempted);
  return {
    ...state,
    seq,
    at,
    active: state.innings.length,
    remaining,
    needed,
    overs: overs(inn.legal),
    crr: rate(inn.runs, inn.legal),
    rrr: state.result || needed === null ? null : rate(needed, remaining),
    predictionOver: state.result || nextOver > 20 ? null : nextOver,
  };
}

export function fallbackCommentary(ball) {
  const event = ball.wicket
    ? "wicket (" + ball.wicket + ")"
    : ball.extra
      ? ball.runs +
        (ball.runs === 1 ? " run" : " runs") +
        " including " +
        ({
          wide: "a wide",
          noBall: "a no-ball",
          bye: "a bye",
          legBye: "a leg bye",
        }[ball.extra] ?? ball.extra)
      : ball.batRuns === 0
        ? "dot ball"
        : ball.batRuns + (ball.batRuns === 1 ? " run" : " runs");
  return ball.bowler + " to " + ball.batsman + ", " + event + ".";
}
