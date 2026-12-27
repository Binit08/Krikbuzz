import {
  type Innings as MatchInnings,
  type MatchState,
  oversText,
  useLive,
} from "./live";
import { Links } from "./explore";
import { useState, useEffect } from "react";
import { type MatchState as Result } from "./live";
import { requestJson } from "./session";
import { ArrowUpRight, CalendarDays, Trophy } from "lucide-react";

export function Home({ watch }: { watch: () => void }) {
  const [result, setResult] = useState<Result>();
  const { match } = useLive();
  const live = match?.innings.at(-1);
  useEffect(() => {
    const controller = new AbortController();
    void requestJson<{ results: Result[] }>("/api/matches/demo/results", {
      signal: controller.signal,
    })
      .then(({ results }) => {
        if (!controller.signal.aborted) setResult(results[0]);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [match?.cycle, match?.result]);

  return (
    <main tabIndex={-1} className="discovery">
      <p>
        <b>Hello, cricket fan!</b> · International T20 Series
      </p>
      <h2>Live cricket</h2>
      <section className="hero panel">
        <small>● Live match · T20</small>
        <h1>
          {live
            ? live.batting.code + " " + live.runs + "/" + live.wickets
            : "India vs Australia"}{" "}
          {match && <span>{match.overs} Overs</span>}
        </h1>
        {match && live && (
          <h3>
            {match.result ||
              (match.needed === null
                ? live.batting.name + " batting first"
                : live.batting.name +
                  " need " +
                  match.needed +
                  " off " +
                  match.remaining +
                  " balls")}
          </h3>
        )}
        <button onClick={watch}>
          Watch live <ArrowUpRight />
        </button>
      </section>
      <Links to={["history", "leaderboard", "radio", "rewind"]} />
      <div className="homeSections">
        <section>
          <h3>Upcoming matches</h3>
          <div className="empty">
            <CalendarDays size={32} />
            No fixtures scheduled
          </div>
        </section>
        <section>
          <h3>Recent results</h3>
          <div className="panel result">
            {result ? (
              <>
                <small>
                  Demonstration match {result.cycle} · T20 · Completed
                </small>
                <div className="row">
                  {result.innings.map((inn) => (
                    <strong key={inn.batting.code}>
                      {inn.batting.code} {inn.runs}/{inn.wickets}
                    </strong>
                  ))}
                </div>
                <p>
                  <Trophy size={18} /> {result.result}
                </p>
                <Links
                  to={["results"]}
                  labels={{ results: "View scorecard" }}
                />
              </>
            ) : (
              <p>No completed matches yet.</p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

type Bat = [string, string, number, number, number, number];
type Bowl = [string, number, number, number, number?];
type Innings = {
  team: string;
  total: string;
  bat: Bat[];
  bowl: Bowl[];
  extras: string;
  falls: string[];
  stands: string[];
  overs: number[];
};
function displayInnings(inn: MatchInnings): Innings {
  return {
    team: inn.batting.name,
    total: inn.runs + "/" + inn.wickets + " (" + oversText(inn.legal) + ")",
    bat: inn.bat
      .slice(0, inn.next)
      .map((batter) => [
        batter.name,
        batter.dismissal ?? "not out",
        batter.runs,
        batter.balls,
        batter.fours,
        batter.sixes,
      ]),
    bowl: inn.bowl
      .filter((bowler) => bowler.balls || bowler.runs)
      .map((bowler) => [
        bowler.name,
        bowler.balls,
        bowler.runs,
        bowler.wickets,
        bowler.maidens,
      ]),
    extras:
      Object.entries(inn.extras)
        .filter(([, runs]) => runs)
        .map(
          ([kind, runs]) =>
            runs +
            " " +
            ({ noBall: "no-ball", legBye: "leg bye" }[kind] ?? kind),
        )
        .join(", ") || "0",
    falls: inn.falls.map(
      (fall) =>
        fall.wickets +
        "–" +
        fall.runs +
        " " +
        fall.name +
        " (" +
        fall.overs +
        ")",
    ),
    stands: [
      ...inn.partnerships.map(
        (stand) =>
          stand.batters.join(" & ") +
          " · " +
          stand.runs +
          " (" +
          stand.balls +
          ")",
      ),
      ...(inn.wickets < 10 &&
      (inn.legal < 120 || inn.standRuns || inn.standBalls)
        ? [
            inn.bat[inn.striker].name +
              " & " +
              inn.bat[inn.partner].name +
              " · " +
              inn.standRuns +
              " (" +
              inn.standBalls +
              ")",
          ]
        : []),
    ],
    overs: inn.overTotals,
  };
}

export function Scorecard({
  initialInnings,
  stats,
  saved,
}: {
  initialInnings?: number;
  stats: boolean;
  saved?: MatchState;
}) {
  const live = useLive();
  const match = saved ?? live.match;
  const [selection, setIndex] = useState<number | null>(
    initialInnings ? initialInnings - 1 : null,
  );
  if (!match)
    return <p role="status">Scorecard unavailable. Waiting for match data.</p>;
  const index = Math.min(
    selection ?? match.active - 1,
    match.innings.length - 1,
  );
  const data = displayInnings(match.innings[index]);
  const peakOver = Math.max(1, ...data.overs);
  const tables = (
    <div className="tables">
      <section>
        <h3>
          Batting <span>{data.total}</span>
        </h3>
        <div
          className="tableScroll"
          tabIndex={0}
          role="region"
          aria-label={data.team + " batting scores"}
        >
          <table aria-label={data.team + " batting"}>
            <thead>
              <tr>
                {["Batter", "R", "B", "4s", "6s", "SR"].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.bat.map(([name, out, r, b, f, s]) => (
                <tr key={name}>
                  <th scope="row">
                    {name}
                    <small>{out}</small>
                  </th>
                  <td>{r}</td>
                  <td>{b}</td>
                  <td>{f}</td>
                  <td>{s}</td>
                  <td>{b ? ((100 * r) / b).toFixed(2) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Extras <b>{data.extras}</b>
        </p>
        <p>
          Total <b>{data.total}</b>
        </p>
      </section>
      <section>
        <h3>Bowling</h3>
        <div
          className="tableScroll"
          tabIndex={0}
          role="region"
          aria-label="Bowling scores"
        >
          <table aria-label="Bowling">
            <thead>
              <tr>
                {["Bowler", "O", "M", "R", "W", "Econ"].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.bowl.map(([name, b, r, w, maidens]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>
                    {Math.floor(b / 6)}.{b % 6}
                  </td>
                  <td>{maidens ?? 0}</td>
                  <td>{r}</td>
                  <td>{w}</td>
                  <td>{b ? ((6 * r) / b).toFixed(2) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
  const insights = (
    <div className="insights">
      <section className="panel">
        <h3>Over-by-over runs</h3>
        {data.overs.length ? (
          <>
            <div
              className="bars"
              tabIndex={0}
              role="region"
              aria-label={data.team + " runs by over"}
            >
              {data.overs.map((runs, i) => (
                <div className="overBar" key={i}>
                  <span
                    aria-label={`Over ${i + 1}, ${runs} runs`}
                    title={`Over ${i + 1}`}
                  >
                    {runs}
                  </span>
                  <div
                    aria-hidden="true"
                    style={{ height: (90 * runs) / peakOver }}
                  />
                </div>
              ))}
            </div>
            <small>
              {data.team} · Overs 1–{data.overs.length}
            </small>
          </>
        ) : (
          <p>No completed overs yet.</p>
        )}
      </section>
      {["Partnerships", "Fall of wickets"].map((title, i) => (
        <section className="panel" key={title}>
          <h3>{title}</h3>
          {(i ? data.falls : data.stands).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
      ))}
    </div>
  );
  return (
    <>
      <div className="innings">
        {match.innings.map(({ batting }, i) => (
          <button
            key={batting.code}
            aria-pressed={index === i}
            onClick={() => setIndex(i)}
          >
            {batting.name} · Innings {i + 1}
          </button>
        ))}
      </div>
      <div className="book">
        {stats ? insights : tables}
        {stats ? tables : insights}
      </div>
    </>
  );
}
