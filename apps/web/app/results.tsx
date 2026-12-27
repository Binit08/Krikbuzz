import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { Links, type View } from "./explore";
import { ist, type MatchState, oversText, useLive } from "./live";
import { requestJson } from "./session";
import { Scorecard } from "./screens";

type Highlight = {
  title: string;
  detail: string;
  evidence: string | null;
  href: string;
};
type Summary = {
  highlights: Highlight[];
  cycle: number;
  innings: number;
  complete: boolean;
  source: "score" | "pending" | "ai";
};

function useResults(cycle: string | null, enabled: boolean) {
  const { match } = useLive();
  const [loaded, setLoaded] = useState<{
    cycle: string | null;
    results: MatchState[];
  }>();
  const [failed, setFailed] = useState<{ cycle: string | null }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const path =
      "/api/matches/demo/results" + (cycle === null ? "" : "?cycle=" + cycle);
    void requestJson<{ results: MatchState[] }>(path, {
      signal: controller.signal,
    })
      .then(({ results }) => {
        if (!controller.signal.aborted) {
          setLoaded({ cycle, results });
          setFailed(undefined);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed({ cycle });
      });
    return () => controller.abort();
  }, [cycle, enabled, match?.cycle, match?.result]);
  return {
    results: loaded?.cycle === cycle ? loaded.results : undefined,
    error: failed?.cycle === cycle ? "Results temporarily unavailable." : "",
  };
}

export function Results({ view }: { view: View }) {
  const { match } = useLive();
  const [linkedInnings, setLinkedInnings] = useState<number>();
  const [selected, select] = useState<string | null>();
  const { results, error } = useResults(
    selected ?? null,
    view !== "summary" && selected !== undefined,
  );
  const [archive, setArchive] = useState<{ cycle: number; innings: number }>();
  useEffect(() => {
    function selection() {
      const result = location.hash.match(/^#result-(\d+)(?:-([12]))?$/);
      select(result?.[1] ?? null);
      setLinkedInnings(result?.[2] ? Number(result[2]) : undefined);
      const historical = location.hash.match(/^#summary-(\d+)-([12])$/);
      setArchive(
        historical
          ? { cycle: Number(historical[1]), innings: Number(historical[2]) }
          : undefined,
      );
    }
    selection();
    window.addEventListener("hashchange", selection);
    return () => window.removeEventListener("hashchange", selection);
  }, []);
  const [innings, setInnings] = useState<number>();
  const [summary, setSummary] = useState<Summary>();
  const [summaryError, setSummaryError] = useState("");
  const active = match?.active ?? 1;
  const position =
    archive?.innings ??
    Math.min(
      innings ?? (match?.result ? active : Math.max(1, active - 1)),
      active,
    );
  const complete = !!archive || !!match?.result || active > position;
  const cycle = archive?.cycle ?? match?.cycle;
  useEffect(() => {
    if (view !== "summary" || cycle === undefined) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const value = await requestJson<Summary>(
          "/api/matches/demo/summary?innings=" + position + "&cycle=" + cycle,
          {
            signal: controller.signal,
          },
        );
        if (controller.signal.aborted) return;
        setSummary(value);
        setSummaryError("");
        if (value.source === "pending") timer = setTimeout(refresh, 2200);
      } catch {
        if (!controller.signal.aborted)
          setSummaryError("Summary temporarily unavailable.");
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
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
            {archive
              ? "Match " + archive.cycle + " · Innings " + position
              : (match?.innings[position - 1]?.batting.name ??
                "Innings summary")}
          </h2>
          {!archive &&
            match?.innings.map(({ batting }, index) => (
              <button
                key={batting.code}
                aria-pressed={position === index + 1}
                onClick={() => setInnings(index + 1)}
              >
                {batting.name}
              </button>
            ))}
          <a
            href={
              (archive || match?.result ? "#result-" + cycle : "#scorecard") +
              "-" +
              position
            }
          >
            See scorecard →
          </a>
        </section>
        <section className="tile">
          <h3>Three highlights</h3>
          {current && (
            <small role="status">
              {current.source === "ai"
                ? "Written by Gemini · Verified against the scorecard"
                : current.source === "pending"
                  ? "Gemini recap in progress · Showing scorecard highlights"
                  : "Scorecard highlights"}
            </small>
          )}
          {current?.highlights.map(({ title, detail, evidence, href }) => (
            <div className="record" key={title}>
              <b>{title}</b>
              <a href={href}>{detail}</a>
              {evidence && <small>{evidence}</small>}
            </div>
          ))}
          {!current && (
            <p role="status">{summaryError || "Waiting for innings data…"}</p>
          )}
        </section>
      </>
    );
  }
  const result = results?.[0];
  return (
    <>
      <section className="tile green">
        <Trophy size={38} />
        <h2>
          {view === "history"
            ? "Completed matches"
            : (result?.result ??
              (selected ? "Match " + selected : "Latest result"))}
        </h2>
        {error && <p role="alert">{error}</p>}
        {!error && !result && (
          <p>
            {!results
              ? "Loading results…"
              : selected
                ? "No completed result is available for this match."
                : "The first match is still in progress."}
          </p>
        )}
        {results?.map((item) => (
          <div className="record" key={item.cycle}>
            <small>{ist(item.at)}</small>
            <a href={"#result-" + item.cycle}>{item.result}</a>
          </div>
        ))}
        {view === "results" &&
          result?.innings.map((inn, index) => (
            <p key={inn.batting.code}>
              {inn.batting.name} · {inn.runs}/{inn.wickets} (
              {oversText(inn.legal)}){" "}
              <a href={"#summary-" + result.cycle + "-" + (index + 1)}>
                Innings {index + 1} recap →
              </a>
            </p>
          ))}
        <Links to={view === "history" ? ["results"] : ["history"]} />
        <a href="#live">Watch live →</a>
      </section>
      {view === "results" && result && (
        <section className="tile resultScorecard">
          <Scorecard
            key={result.cycle + "-" + linkedInnings}
            initialInnings={linkedInnings}
            stats={false}
            saved={result}
          />
        </section>
      )}
    </>
  );
}
