import { useState } from "react";
import { useLive, oversText } from "./live";
import { Links, type View } from "./explore";

function Scenario() {
  const { match } = useLive();
  const [runs, setRuns] = useState(12);
  if (!match || match.needed === null || match.result)
    return (
      <section className="tile gold">
        <h2>Chase calculator</h2>
        <p>Available during a chase.</p>
      </section>
    );
  const projectedBalls = Math.min(6, match.remaining);
  const remaining = match.remaining - projectedBalls;
  const needed = Math.max(0, match.needed - runs);
  return (
    <section className="tile gold">
      <small>
        Hypothetical · {match.needed} needed off {match.remaining}
      </small>
      <h2>
        Next {projectedBalls} {projectedBalls === 1 ? "ball" : "balls"}
      </h2>
      <label>
        Projected runs · {runs}
        <input
          type="range"
          min="0"
          max="36"
          value={runs}
          onChange={(event) => setRuns(Number(event.target.value))}
        />
      </label>
      <div className="numbers" aria-live="polite">
        <strong>
          {needed}
          <small>Off {remaining} balls</small>
        </strong>
        <strong>
          {remaining ? ((needed * 6) / remaining).toFixed(2) : "–"}
          <small>Required rate</small>
        </strong>
      </div>
      {needed === 0 && <p>The target would be reached.</p>}
      {needed > 0 && remaining === 0 && <p>The target would be missed.</p>}
      <button onClick={() => setRuns(12)}>Reset</button>
    </section>
  );
}

function Chart() {
  const { match } = useLive();
  const [momentum, setMomentum] = useState(false);
  if (!match)
    return (
      <section className="tile lilac">
        <p>Waiting for match data.</p>
      </section>
    );
  const inn = match.innings.at(-1)!;
  const peak = Math.max(
    1,
    ...match.innings.map((innings) =>
      momentum ? Math.max(0, ...innings.overTotals) : innings.runs,
    ),
  );
  const scale = Math.max(
    4,
    Math.ceil(peak / (momentum ? 4 : 20)) * (momentum ? 4 : 20),
  );
  const chance =
    match.rrr !== null && !match.result
      ? Math.round(
          100 /
            (1 + Math.exp((match.rrr - 7.5 - 0.2 * (10 - inn.wickets)) / 2)),
        )
      : null;
  return (
    <section className="tile lilac">
      <h3>{momentum ? "Runs by over" : "Cumulative score"}</h3>
      <button aria-pressed={!momentum} onClick={() => setMomentum(false)}>
        Worm
      </button>{" "}
      <button aria-pressed={momentum} onClick={() => setMomentum(true)}>
        Momentum
      </button>
      <svg
        viewBox="0 0 340 185"
        role="img"
        aria-label={
          (momentum ? "Runs by over. " : "Cumulative runs. ") +
          match.innings
            .map(({ batting, runs }) => batting.name + " " + runs + " runs")
            .join(". ")
        }
      >
        {[0, 1, 2, 3, 4].map((index) => (
          <g key={index}>
            <path d={"M30 " + (155 - index * 35) + "h300"} stroke="#b6acd1" />
            <text x="0" y={159 - index * 35} fontSize="11">
              {(scale * index) / 4}
            </text>
            <text x={25 + index * 74} y="178" fontSize="11">
              {5 * index}
            </text>
          </g>
        ))}
        {match.innings.map(({ batting, overTotals, timeline }, index) => {
          const points = momentum
            ? overTotals.map((runs, index) => ({
                balls: (index + 1) * 6,
                runs,
              }))
            : timeline;
          return (
            <polyline
              key={batting.code}
              points={
                "30,155 " +
                points
                  .map(
                    ({ balls, runs }) =>
                      30 + 2.5 * balls + "," + (155 - (runs * 140) / scale),
                  )
                  .join(" ")
              }
              fill="none"
              stroke={index ? "#7651af" : "#152b0c"}
              strokeDasharray={index ? "5 3" : ""}
              strokeWidth={3}
            />
          );
        })}
      </svg>
      <small>
        Overs ·{" "}
        {match.innings
          .map(
            ({ batting }, index) =>
              batting.code + (index ? " dashed" : " solid"),
          )
          .join(" · ")}
      </small>
      <p>
        {match.innings
          .map(
            ({ batting, runs, wickets, legal }) =>
              batting.code +
              " " +
              runs +
              "/" +
              wickets +
              " (" +
              oversText(legal) +
              ")",
          )
          .join(" · ")}
      </p>
      {chance !== null && (
        <>
          <div
            className="prob"
            style={{
              backgroundImage: `linear-gradient(90deg, var(--lime) ${chance}%, white ${chance}%)`,
            }}
          >
            {inn.batting.code} {chance}%{" "}
            <span>
              {inn.fielding.code} {100 - chance}%
            </span>
          </div>
          <small>
            Illustrative estimate based on required run rate and wickets
            remaining.
          </small>
        </>
      )}
      <a href="#stats">See over totals →</a>
    </section>
  );
}

export function Analysis({ view }: { view: View }) {
  return (
    <>
      {view === "wheel" ? (
        <section className="tile green">
          <h2>Wagon wheel</h2>
          <p>Shot coordinates are unavailable for this simulated match.</p>
        </section>
      ) : view === "scenario" ? (
        <Scenario />
      ) : (
        <Chart />
      )}
      <section className="tile">
        <Links
          to={(["analytics", "wheel", "scenario", "summary"] as View[]).filter(
            (item) => item !== view,
          )}
        />
      </section>
    </>
  );
}
