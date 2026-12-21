import { Links, View } from "./explore";
import { Trophy } from "lucide-react";
export function Results({ view }: { view: View }) {
  if (view === "summary")
    return (
      <>
        <section className="tile lilac">
          <small>Current match · AI summary preview</small>
          <h2>Australia 185/6</h2>
          <p>
            Australia finished at 9.25 runs per over. India need 186 to win.
          </p>
          <a href="#scorecard">See innings →</a>
        </section>
        <section className="tile">
          <h3>Three highlights</h3>
          {[
            "Ward and Lane added 52 before the first wicket.",
            "Maxwell hit 37 from 22 balls, including two sixes.",
            "Das took two wickets for 31 in four overs.",
          ].map((line, i) => (
            <p key={line}>
              <b>0{i + 1}</b> · {line}
            </p>
          ))}
          <a href="#live">Return to the chase →</a>
        </section>
      </>
    );
  return (
    <>
      <section className="tile green">
        <small>3 December 2024 · T20 · Completed</small>
        <Trophy size={38} />
        <h2>India won by 28 runs</h2>
        {["India · 192/4", "Australia · 164/8"].map((x, i) => (
          <div className="record" key={x}>
            <b>{x}</b>
            <span>20 ov · RR {i ? "8.20" : "9.60"}</span>
          </div>
        ))}
        {view === "history" ? (
          <a href="#results">Match details →</a>
        ) : (
          <p>
            Chasing 193, Australia finished on 164 with two wickets in hand.
            Individual player records are unavailable for this fixture.
          </p>
        )}
      </section>
      <section className="tile">
        <h3>{view === "history" ? "Now playing" : "Match highlights"}</h3>
        {view === "history" ? (
          <a href="#live">IND 148/3 · Watch live →</a>
        ) : (
          <>
            <p>
              India averaged 1.40 more runs per over and lost four fewer
              wickets.
            </p>
            <Links to={["history"]} />
          </>
        )}
      </section>
    </>
  );
}
