import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { Links, type View } from "./explore";
import { ist, type MatchState, oversText, useLive } from "./live";
import { requestJson } from "./session";
import { Scorecard } from "./screens";

type Highlight = { title: string; detail: string; href: string };

export function useResults() {
  const { match } = useLive();
  const [results, setResults] = useState<MatchState[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void requestJson<{ results: MatchState[] }>("/api/matches/demo/results", {
      signal: controller.signal,
    })
      .then(({ results }) => {
        if (!controller.signal.aborted) {
          setResults(results);
          setError("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Results temporarily unavailable.");
      });
    return () => controller.abort();
  }, [match?.cycle, match?.result]);
  return { results, error };
}

export function Results({ view }: { view: View }) {
  const { results, error } = useResults();
  const { match } = useLive();
  const [selected, select] = useState(0);
  useEffect(() => {
    function selection() {
      select(Number(location.hash.match(/^#result-(\d+)$/)?.[1] || 0));
    }
    selection();
    window.addEventListener("hashchange", selection);
    return () => window.removeEventListener("hashchange", selection);
  }, []);
  const [innings, setInnings] = useState<number>();
  const [summary, setSummary] = useState<{
    highlights: Highlight[];
    cycle: number;
    innings: number;
  }>();
  const [summaryError, setSummaryError] = useState("");
  const active = match?.active ?? 1;
  const position = Math.min(
    innings ?? (match?.result ? active : Math.max(1, active - 1)),
    active,
  );
  const complete = !!match?.result || active > position;
  const cycle = match?.cycle;
  useEffect(() => {
    if (view !== "summary" || cycle === undefined) return;
    const controller = new AbortController();
    void requestJson<{
      highlights: Highlight[];
      cycle: number;
      innings: number;
    }>("/api/matches/demo/summary?innings=" + position, {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) {
          setSummary(value);
          setSummaryError("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setSummaryError("Summary temporarily unavailable.");
      });
    return () => controller.abort();
  }, [view, cycle, position, complete, complete ? null : match?.seq]);

  if (view === "summary") {
    const current =
      summary?.cycle === cycle && summary?.innings === position
        ? summary
        : null;
    return (
      <>
        <section className="tile lilac">
          <small>
            {complete ? "Completed innings" : "Innings in progress"}
          </small>
          <h2>
            {match?.innings[position - 1]?.batting.name ?? "Innings summary"}
          </h2>
          {match?.innings.map(({ batting }, index) => (
            <button
              key={batting.code}
              aria-pressed={position === index + 1}
              onClick={() => setInnings(index + 1)}
            >
              {batting.name}
            </button>
          ))}
          <a href="#scorecard">See scorecard →</a>
        </section>
        <section className="tile">
          <h3>Three highlights</h3>
          {current?.highlights.map(({ title, detail, href }) => (
            <div className="record" key={title}>
              <b>{title}</b>
              <a href={href}>{detail}</a>
            </div>
          ))}
          {!current && (
            <p role="status">{summaryError || "Waiting for innings data…"}</p>
          )}
        </section>
      </>
    );
  }
  const result =
    results?.find(({ cycle }) => cycle === selected) ?? results?.[0];
  return (
    <>
      <section className="tile green">
        <Trophy size={38} />
        <h2>
          {view === "history"
            ? "Completed matches"
            : (result?.result ?? "Latest result")}
        </h2>
        {error && <p role="alert">{error}</p>}
        {!error && !result && (
          <p>
            {results
              ? "The first match is still in progress."
              : "Loading results…"}
          </p>
        )}
        {results?.map((item) => (
          <div className="record" key={item.cycle}>
            <small>{ist(item.at)}</small>
            <a href={"#result-" + item.cycle}>{item.result}</a>
          </div>
        ))}
        {view === "results" &&
          result?.innings.map((inn) => (
            <p key={inn.batting.code}>
              {inn.batting.name} · {inn.runs}/{inn.wickets} (
              {oversText(inn.legal)})
            </p>
          ))}
        <Links to={view === "history" ? ["results"] : ["history"]} />
        <a href="#live">Watch live →</a>
      </section>
      {view === "results" && result && (
        <section className="tile">
          <Scorecard key={result.cycle} stats={false} saved={result} />
        </section>
      )}
    </>
  );
}
