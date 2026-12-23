import { useEffect, useState } from "react";
import { Links, type View } from "./explore";
import { useLive } from "./live";
import { requestJson, useSession } from "./session";

export type Pick = {
  cycle: number;
  innings: number;
  over: number;
  bucket: string;
  status: string;
  points: number;
  actualRuns?: number | null;
};
type Rank = {
  userId: number;
  name: string;
  points: number;
  rank: number;
  settled: number;
  correct: number;
};

export function usePicks() {
  const { user, request } = useSession();
  const { match } = useLive();
  const [loaded, setLoaded] = useState<{ userId: number; picks: Pick[] }>();
  const [revision, refresh] = useState(0);
  const seq = match?.seq;
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    void request<{ predictions: Pick[] }>("/api/me/predictions", {
      signal: controller.signal,
    })
      .then(({ predictions }) => {
        if (!controller.signal.aborted)
          setLoaded({ userId, picks: predictions });
      })
      .catch(() => {});
    return () => controller.abort();
    // Match updates settle predictions. Session identity controls access.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, seq, revision]);
  return {
    picks: loaded?.userId === userId ? (loaded?.picks ?? []) : [],
    refresh: () => refresh((value) => value + 1),
  };
}

export function Rankings({ view }: { view: View }) {
  const { user, gate } = useSession();
  const { match } = useLive();
  const { picks } = usePicks();
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (view !== "leaderboard") return;
    const controller = new AbortController();
    void requestJson<{ leaderboard: Rank[] }>("/api/matches/demo/leaderboard", {
      signal: controller.signal,
    })
      .then(({ leaderboard }) => {
        if (!controller.signal.aborted) {
          setRanks(leaderboard);
          setError("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Rankings unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [view, match?.seq]);

  if (view === "leaderboard")
    return (
      <section className="tile gold">
        <h2>Fan rankings</h2>
        <p>Points carry across demo matches. Tied totals share a rank.</p>
        {error && <p role="alert">{error}</p>}
        {loading ? (
          <p>Loading rankings…</p>
        ) : (
          !ranks.length &&
          !error && <p>Rankings appear after the first picks settle.</p>
        )}
        {ranks.map((rank) => (
          <div className="record" key={rank.userId}>
            <b>#{rank.rank}</b>
            <span>
              {rank.name}
              {rank.userId === user?.id && " (you)"}
            </span>
            <b>{rank.points} pts</b>
          </div>
        ))}
        <a href="#fans">Make a prediction →</a>
      </section>
    );

  if (!user)
    return (
      <section className="tile">
        <h2>Sign in to see your picks</h2>
        <button onClick={() => gate(view)}>Sign in</button>
      </section>
    );
  const settled = picks.filter(
    ({ status }) => !["pending", "void"].includes(status),
  );
  const correct = settled.filter(({ status }) => status === "correct").length;
  let streak = 0,
    longest = 0,
    run = 0;
  for (const pick of settled) {
    run = pick.status === "correct" ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  while (settled[streak]?.status === "correct") streak++;
  return (
    <section className="tile green">
      <h2>
        {view === "achievements" ? "Prediction record" : "Your predictions"}
      </h2>
      <p>
        {correct} correct
        {settled.length > 0 &&
          " · " + Math.round((correct * 100) / settled.length) + "% accuracy"}
      </p>
      {view === "achievements" && settled.length > 0 && (
        <>
          <div className="numbers">
            <strong>
              {streak}
              <small>Current streak</small>
            </strong>
            <strong>
              {longest}
              <small>Best streak</small>
            </strong>
          </div>
          <p>
            Based on your latest {picks.length} picks. Pending and void picks do
            not affect streaks.
          </p>
          <h3>Achievements</h3>
          <ul>
            {[
              ["First exact pick", correct >= 1],
              ["Three correct in a row", longest >= 3],
              ["Ten exact picks", correct >= 10],
            ].map(([label, earned]) => (
              <li key={String(label)}>
                {earned ? "Earned" : "Locked"} · {label}
              </li>
            ))}
          </ul>
        </>
      )}
      {!picks.length && <p>Your picks will appear here.</p>}
      {view === "picks" &&
        picks.map((pick) => (
          <div
            className="record"
            key={[pick.cycle, pick.innings, pick.over].join("-")}
          >
            <b>Over {pick.over}</b>
            <span>
              Match {pick.cycle} · Innings {pick.innings} · {pick.bucket}
            </span>
            <b>
              {pick.status} · {pick.points} pts
            </b>
          </div>
        ))}
      <Links to={["leaderboard"]} />
      <a href="#fans">Back to Fans →</a>
    </section>
  );
}
