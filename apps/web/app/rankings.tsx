import { Trophy, Award } from "lucide-react";
import { Links, View } from "./explore";
export function Rankings({ view, pick }: { view: View; pick: string }) {
  return (
    <>
      <section className="tile gold">
        <Trophy size={36} />
        <h2>23 points</h2>
        <small>India vs Australia · Sample standings</small>
        {["Riya", "Vikram", "You", "CricketFan99", "Arun"].map((name, i) => (
          <div className={"record " + (i === 2 ? "mine" : "")} key={name}>
            <span>
              #{i + 1}　{name}
            </span>
            <b>{[36, 30, 23, 20, 16][i]} pts</b>
          </div>
        ))}
      </section>
      <section className="tile">
        <h3>
          {view === "achievements" ? "Your badges" : "Prediction history"}
        </h3>
        {view === "achievements" ? (
          [
            "First pick · Unlocked",
            "Back to back · 2 correct",
            "Hat-trick · 2 of 3",
          ].map((x) => (
            <p key={x}>
              <Award /> {x}
            </p>
          ))
        ) : (
          <>
            <p>
              Over 18 · {pick ? "Locked · " + pick : "Open"}{" "}
              <a href="#fans">View pick</a>
            </p>
            {[
              "16 · 6–10 · 9 runs · Correct +10",
              "15 · 6–10 · 10 runs · Correct +10",
              "14 · 11+ · 6 runs · Adjacent +3",
              "13 · 0–5 · 11 runs · Miss +0",
            ].map((x) => (
              <p key={x}>Over {x}</p>
            ))}
            <small>
              Over 17 in progress · 10 points for exact range, 3 for adjacent
            </small>
          </>
        )}
        <Links to={view === "achievements" ? ["picks"] : ["achievements"]} />
      </section>
    </>
  );
}
