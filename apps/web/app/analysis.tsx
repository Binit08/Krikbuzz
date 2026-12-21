import { useState } from "react";
import { innings } from "./screens";
import { Links, View } from "./explore";

function Scenario() {
  const [runs, set] = useState(12);
  const left = 38 - runs;
  return (
    <section className="tile gold">
      <small>Hypothetical · 38 needed off 20</small>
      <h2>Next six balls</h2>
      <label>
        {runs} runs
        <input
          type="range"
          min="0"
          max="36"
          value={runs}
          onChange={(e) => set(+e.target.value)}
        />
      </label>
      <div className="numbers" aria-live="polite">
        <strong>
          {left}
          <small>Off 14 balls</small>
        </strong>
        <strong>
          {((left * 6) / 14).toFixed(2)}
          <small>Required rate</small>
        </strong>
      </div>
      <button onClick={() => set(12)}>Reset</button>
    </section>
  );
}
function Wheel() {
  const [shot, set] = useState(2);
  const shots = [
    [79, 42, "16.1 · Two runs"],
    [157, 28, "16.2 · Four through cover"],
    [51, 19, "16.4 · Six over long-on"],
  ] as const;
  return (
    <section className="tile green">
      <small>Rao · Illustrative shot directions</small>
      <h3>Scoring shots</h3>
      <svg
        className="wheel"
        viewBox="0 0 200 200"
        aria-label="Current over scoring directions"
        role="img"
      >
        <circle cx="100" cy="100" r="97" fill="#76bc50" stroke="currentColor" />
        <circle
          cx="100"
          cy="100"
          r="52"
          fill="none"
          stroke="white"
          strokeDasharray="3 4"
        />
        <rect x="92" y="77" width="16" height="46" fill="#fff2c1" />
        {shots.map(([x, y, label], i) => (
          <g key={label}>
            <line
              x1="100"
              y1="100"
              x2={x}
              y2={y}
              stroke={shot === i ? "#152b0c" : "white"}
              strokeWidth={shot === i ? 4 : 2}
            />
            <circle cx={x} cy={y} r="5" />
          </g>
        ))}
      </svg>
      <p>{shots[shot][2]}</p>
      {shots.map(([, , label], i) => (
        <button key={label} aria-pressed={shot === i} onClick={() => set(i)}>
          {label.slice(0, 4)}
        </button>
      ))}
    </section>
  );
}
function Chart() {
  const [momentum, set] = useState(false);
  return (
    <section className="tile lilac">
      <h3>{momentum ? "Runs by over" : "Cumulative score"}</h3>
      <button aria-pressed={!momentum} onClick={() => set(false)}>
        Worm
      </button>{" "}
      <button aria-pressed={momentum} onClick={() => set(true)}>
        Momentum
      </button>
      <svg
        viewBox="0 0 340 185"
        role="img"
        aria-label="India solid and Australia dashed by over"
      >
        {[0, 1, 2, 3, 4].map((n) => (
          <g key={n}>
            <path d={"M30 " + (155 - n * 35) + "h300"} stroke="#b6acd1" />
            <text x="0" y={159 - n * 35} fontSize="11">
              {n * (momentum ? 4 : 50)}
            </text>
            <text x={25 + n * 74} y="178" fontSize="11">
              {5 * n}
            </text>
          </g>
        ))}
        {innings.map(({ overs, team }, i) => {
          let sum = 0;
          return (
            <polyline
              key={team}
              points={
                "30,155 " +
                overs
                  .map((r, j) => {
                    sum += r;
                    return (
                      30 +
                      15 * (j === 16 && !i ? 16 + 4 / 6 : j + 1) +
                      "," +
                      (155 - (momentum ? r * 8.75 : sum * 0.7))
                    );
                  })
                  .join(" ")
              }
              fill="none"
              stroke={i ? "#7651af" : "#152b0c"}
              strokeDasharray={i ? "5 3" : ""}
              strokeWidth={3}
            />
          );
        })}
      </svg>
      <small>Overs · IND solid · AUS dashed</small>
      <p>IND 148/3 (16.4) · AUS 185/6 (20)</p>
      <div className="prob">
        IND 60% <span>AUS 40%</span>
      </div>
      <small>Illustrative win estimate</small>
      <a href="#stats">See over totals →</a>
    </section>
  );
}
export function Analysis({ view }: { view: View }) {
  return (
    <>
      {view === "wheel" ? (
        <Wheel />
      ) : view === "scenario" ? (
        <Scenario />
      ) : (
        <Chart />
      )}
      <section className="tile">
        <h3>Explore the chase</h3>
        <p>India scored 12 runs off the first four balls of over 17.</p>
        <Links
          to={(["analytics", "wheel", "scenario", "summary"] as View[]).filter(
            (x) => x !== view,
          )}
        />
      </section>
    </>
  );
}
