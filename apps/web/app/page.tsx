"use client";
import { type Ball, LiveProvider, useLive, ballMark, oversText } from "./live";
import { usePicks, type Pick } from "./rankings";
import { requestJson, SessionProvider, useSession } from "./session";
import { useRadioPlayback } from "./radio-playback";
import { Ask } from "./assistant";
import { Flow } from "./flows";
import { Links, titles, View } from "./explore";
import { Home, Scorecard } from "./screens";
import { Fans } from "./chat";
import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  Bell,
  House,
  MessageSquare,
  Tv,
  Users,
  User,
  Search,
  Play,
  Square,
  AudioLines,
  Shield,
  Target,
  X,
} from "lucide-react";

const menu = {
  Home: House,
  Live: Tv,
  Ask: MessageSquare,
  Fans: Users,
  Me: User,
  "Admin login": Shield,
};
const tabs = ["Live Match", "Scorecard", "Player Stats", "Predictions"];
function Score() {
  const { match, status } = useLive();
  if (!match)
    return (
      <section className="score">
        <h1>
          {status === "Offline"
            ? "Score unavailable offline"
            : "Loading score…"}
        </h1>
      </section>
    );
  const inn = match.innings.at(-1)!;
  const first = match.innings[0];
  return (
    <section className="score">
      <div>
        <div>
          <h1>
            {inn.batting.code} {inn.runs}/{inn.wickets}{" "}
            <span>{match.overs} Overs · Demo</span>
          </h1>
          <div className="chase">
            <strong>
              {match.result ||
                (match.needed === null
                  ? inn.batting.name + " batting first"
                  : inn.batting.name +
                    " need " +
                    match.needed +
                    " off " +
                    match.remaining +
                    " balls")}
            </strong>
            {inn.target !== null && (
              <div>
                <small>Target {inn.target}</small>
                {first.batting.code} {first.runs}/{first.wickets} (
                {oversText(first.legal)})
              </div>
            )}
          </div>
        </div>
        <div className="rates">
          <div>
            <small>Curr RR</small>
            {match.crr.toFixed(2)}
          </div>
          {match.rrr !== null && (
            <div>
              <small>Req RR</small>
              {match.rrr.toFixed(2)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Radio() {
  const { balls } = useLive();
  const latest = balls.at(-1);
  const { active: playing, label, play, stop } = useRadioPlayback(0.8);
  function toggle() {
    if (playing) stop();
    else if (latest) play(latest, "0");
  }
  return (
    <section className="panel radio">
      <div className="row">
        <button
          className="round"
          aria-label={playing ? "Stop commentary" : "Read latest ball aloud"}
          onClick={toggle}
          disabled={!latest}
        >
          {playing ? <Square /> : <Play />}
        </button>
        <div>
          <h3>Krikbuzz Radio</h3>
          <small>{label || "Latest delivery"}</small>
        </div>
        <AudioLines size={32} className={playing ? "playing" : ""} />
      </div>
      <p>English · Latest delivery</p>
    </section>
  );
}

function Prediction() {
  const { match, status } = useLive();
  const { user, ready, gate, request } = useSession();
  const { picks, refresh } = usePicks();
  const [selected, setSelected] = useState({ key: "", bucket: "" });
  const [submitted, setSubmitted] = useState<Pick & { userId: number }>();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState({ key: "", text: "" });
  useEffect(() => {
    const draft = sessionStorage.getItem("kb:prediction-draft");
    if (!draft) return;
    const [cycle, innings, over, bucket] = draft.split(":");
    if (["0-5", "6-10", "11+"].includes(bucket))
      setSelected({ key: [cycle, innings, over].join(":"), bucket });
  }, []);
  const over = match?.predictionOver;
  const key = [match?.cycle, match?.active, over].join(":");
  const bucket = selected.key === key ? selected.bucket : "";
  const recorded = [
    ...picks,
    ...(submitted?.userId === user?.id && submitted ? [submitted] : []),
  ].find(
    (pick) =>
      pick.cycle === match?.cycle &&
      pick.innings === match.active &&
      pick.over === over,
  );
  const previous = picks.find((pick) => pick.status !== "pending");
  async function submit() {
    if (!user) {
      if (bucket)
        sessionStorage.setItem("kb:prediction-draft", key + ":" + bucket);
      gate("fans");
      return;
    }
    if (!match || !over || !bucket) return;
    setPending(true);
    try {
      const { prediction } = await request<{ prediction: Pick }>(
        "/api/matches/demo/predictions",
        {
          method: "POST",
          body: JSON.stringify({
            cycle: match.cycle,
            innings: match.active,
            over,
            bucket,
          }),
        },
      );
      setSubmitted({ ...prediction, userId: user.id });
      sessionStorage.removeItem("kb:prediction-draft");
      refresh();
    } catch (error) {
      setResult({
        key,
        text:
          error instanceof Error ? error.message : "Could not save prediction.",
      });
      refresh();
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="panel prediction">
      <h3>
        <Target /> {over ? "Predict over " + over : "Predictions"}
      </h3>
      <small>
        {over
          ? "Closes when over " + over + " starts"
          : "Waiting for the next innings"}
      </small>
      {over && (
        <>
          <p>How many runs will {match?.innings.at(-1)?.batting.name} score?</p>
          <div className="row">
            {["0-5", "6-10", "11+"].map((value) => (
              <button
                key={value}
                disabled={!!recorded || pending || status !== "Live"}
                aria-pressed={(recorded?.bucket ?? bucket) === value}
                onClick={() => setSelected({ key, bucket: value })}
              >
                {value}
              </button>
            ))}
          </div>
          <button
            className="lock"
            disabled={
              !ready ||
              pending ||
              !!recorded ||
              status !== "Live" ||
              (!!user && !bucket)
            }
            onClick={submit}
          >
            {recorded
              ? "Pick saved · " + recorded.bucket
              : pending
                ? "Saving…"
                : user
                  ? "Lock prediction"
                  : "Sign in to predict"}
          </button>
        </>
      )}
      <small>10 pts correct · 3 adjacent · Incomplete overs are void</small>
      {result.key === key && <p role="alert">{result.text}</p>}
      {previous && (
        <p>
          Last result · Over {previous.over} · {previous.status} ·{" "}
          {previous.points} pts
        </p>
      )}
    </section>
  );
}

export default function Page() {
  return (
    <SessionProvider>
      <LiveProvider>
        <Match />
      </LiveProvider>
    </SessionProvider>
  );
}

function Match() {
  const { match, balls, status, missed } = useLive();
  const [selectedBall, setSelectedBall] = useState<number | null>(null);
  const [archive, setArchive] = useState<{ seq: number; ball?: Ball }>();
  const scrolledBall = useRef<number | null>(null);
  const visibleBall = balls.find((ball) => ball.seq === selectedBall);
  const archivalBall = archive?.seq === selectedBall ? archive.ball : undefined;
  const feed = archivalBall && !visibleBall ? [...balls, archivalBall] : balls;

  const inn = match?.innings.at(-1);
  const players = inn ? [inn.bat[inn.striker], inn.bat[inn.partner]] : [];
  const overNumber = inn ? Math.floor(inn.legal / 6) + 1 : 1;
  const currentOver = balls.filter(
    (ball) =>
      ball.cycle === match?.cycle &&
      ball.innings === match.active &&
      ball.over === overNumber,
  );
  const bowler = inn?.bowl[(overNumber - 1) % inn.bowl.length];
  const [tab, setTab] = useState(0);
  const [panel, setPanel] = useState("");
  const [query, search] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const [view, select] = useState<View | null>(null);
  const sections = ["Live", "Scorecard", "Stats", "Fans", "Home"];
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/offline.js").catch(() => {});
    function disconnected() {
      location.hash = "offline";
    }
    if (!navigator.onLine) disconnected();
    window.addEventListener("offline", disconnected);
    function sync() {
      modal.current?.close();
      const key = location.hash.slice(1);
      const evidence = /^ball-(\d+)$/.exec(key);
      scrolledBall.current = null;
      setSelectedBall(evidence ? Number(evidence[1]) : null);
      select(
        /^result-\d+$/.test(key)
          ? "results"
          : /^summary-\d+-[12]$/.test(key)
            ? "summary"
            : Object.hasOwn(titles, key)
              ? (key as View)
              : null,
      );
      const i = ["live", "scorecard", "stats", "fans", "home"].indexOf(
        location.hash.slice(1),
      );
      setTab(Math.max(i, 0));
      window.scrollTo(0, 0);
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("offline", disconnected);
    };
  }, []);
  useEffect(() => {
    if (!selectedBall || visibleBall || status !== "Live") return;
    const controller = new AbortController();
    void requestJson<{ ball: Ball }>(
      "/api/matches/demo/balls/" + selectedBall,
      { signal: controller.signal },
    )
      .then(({ ball }) => {
        if (!controller.signal.aborted) setArchive({ seq: selectedBall, ball });
      })
      .catch(() => {
        if (!controller.signal.aborted) setArchive({ seq: selectedBall });
      });
    return () => controller.abort();
  }, [selectedBall, !!visibleBall, status]);
  useEffect(() => {
    if (!selectedBall || scrolledBall.current === selectedBall) return;
    const evidence = document.getElementById("ball-" + selectedBall);
    if (!evidence) return;
    evidence.scrollIntoView({ block: "center" });
    scrolledBall.current = selectedBall;
  }, [selectedBall, visibleBall, archivalBall]);
  function open(name: string) {
    if (sections.includes(name) || Object.hasOwn(titles, name.toLowerCase())) {
      modal.current?.close();
      location.hash = name.toLowerCase();
      setTab(sections.indexOf(name));
      window.scrollTo(0, 0);
      return;
    }
    setPanel(name);
    modal.current?.showModal();
  }
  return (
    <>
      <button
        className="skipMatch"
        onClick={() => document.querySelector("main")?.focus()}
      >
        Skip to content
      </button>
      <header>
        <button
          className="back"
          aria-label="Match list"
          onClick={() => open("Home")}
        >
          <ArrowLeft />
        </button>
        <button className="logo" onClick={() => open("Home")}>
          Krikbuzz
          <svg viewBox="0 0 120 40" aria-hidden="true">
            <path
              d="M2,28 C30,2 90,38 118,12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            />
          </svg>
        </button>
        <nav aria-label="Main">
          {Object.entries(menu).map(([name, Icon]) => (
            <button
              key={name}
              aria-current={
                name ===
                (view
                  ? view === "judge-login"
                    ? "Admin login"
                    : view === "ask" || view === "voice"
                      ? "Ask"
                      : "Me"
                  : tab === 4
                    ? "Home"
                    : tab === 3
                      ? "Fans"
                      : "Live")
                  ? "page"
                  : undefined
              }
              aria-label={name === "Admin login" ? "Judge/Admin login" : name}
              onClick={() =>
                open(name === "Admin login" ? "judge-login" : name)
              }
            >
              <Icon size={20} />
              {name}
            </button>
          ))}
        </nav>
        <span className="status" role="status">
          {status}
        </span>
        <button
          className="desktop"
          aria-label="Search commentary"
          onClick={() => open("Search")}
        >
          <Search />
        </button>
        <button
          aria-label="Notifications"
          onClick={() => open("Notifications")}
        >
          <Bell />
        </button>
        <button
          className="desktop avatar"
          aria-label="Profile"
          onClick={() => open("Me")}
        >
          <User />
        </button>
      </header>
      {view ? (
        <Flow view={view} />
      ) : tab === 4 ? (
        <Home watch={() => open("Live")} />
      ) : (
        <main tabIndex={-1}>
          {tab === 0 ? (
            <Score />
          ) : (
            <div className="compact">
              <strong>
                {inn
                  ? inn.batting.code + " " + inn.runs + "/" + inn.wickets
                  : "Score loading"}
              </strong>
              <mark>{status} · Demo</mark>
              {match && (
                <span>
                  {match.overs} Overs{inn?.target && " · Target " + inn.target}
                </span>
              )}
              {match && (
                <b>
                  CRR {match.crr.toFixed(2)}
                  {match.rrr !== null && "　 RRR " + match.rrr.toFixed(2)}
                </b>
              )}
            </div>
          )}
          <div className={tab === 0 ? "grid" : "subpage"}>
            <article>
              <div className="tabs">
                {tabs.map((x, i) => (
                  <button
                    key={x}
                    aria-pressed={tab === i}
                    onClick={() => open(sections[i])}
                  >
                    <span>{x}</span>
                    <b>{["Live", "Scorecard", "Stats", "Predict"][i]}</b>
                  </button>
                ))}
              </div>
              {tab === 0 && (
                <>
                  <div className="players">
                    {players.map(({ name, runs, balls }, i) => (
                      <div key={name}>
                        <div>
                          <h3>
                            {name} {!i && <mark>STR</mark>}
                          </h3>
                          <strong>
                            {runs} ({balls})
                          </strong>
                        </div>
                        <small>
                          S/R {balls ? ((100 * runs) / balls).toFixed(1) : "–"}
                        </small>
                      </div>
                    ))}
                  </div>
                  <section className="over">
                    <small>This over</small>
                    <div className="row">
                      {[
                        ...currentOver.map(ballMark),
                        ...Array(
                          Math.max(
                            0,
                            6 - currentOver.filter((ball) => ball.legal).length,
                          ),
                        ).fill(""),
                      ].map((v, i) => (
                        <span key={i}>{v}</span>
                      ))}
                    </div>
                    <div>
                      {bowler?.name}
                      <small>
                        {bowler &&
                          [
                            oversText(bowler.balls),
                            bowler.maidens,
                            bowler.runs,
                            bowler.wickets,
                          ].join("–")}
                      </small>
                    </div>
                  </section>
                  <div className="mobile">
                    <Radio />
                  </div>
                  <Links to={["radio", "rewind", "summary"]} />
                  {missed && <a href="#rewind">See what you missed</a>}
                  <div className="row feed">
                    <h2>Live feed</h2>
                    <button onClick={() => open("Live")}>Go live</button>
                  </div>
                  {selectedBall &&
                    !visibleBall &&
                    archive?.seq === selectedBall &&
                    !archivalBall && (
                      <p role="status">This delivery is unavailable.</p>
                    )}
                  {feed
                    .slice()
                    .reverse()
                    .map((ball) => (
                      <div
                        key={ball.seq}
                        className="delivery"
                        id={"ball-" + ball.seq}
                      >
                        <strong>{ballMark(ball)}</strong>
                        <div>
                          <h3>
                            {ball.delivery}{" "}
                            <small>
                              {ball.bowler} to {ball.batsman}
                            </small>
                          </h3>
                          <p>{ball.commentary}</p>
                          <small>
                            {ball.commentarySource === "ai"
                              ? ball.reusedPhrase
                                ? "AI commentary · reused phrasing"
                                : "AI commentary"
                              : "Score commentary"}
                          </small>
                        </div>
                      </div>
                    ))}
                </>
              )}
              {(tab === 1 || tab === 2) && (
                <Links to={["analytics", "scenario", "wheel", "summary"]} />
              )}
              {tab === 3 && (
                <Links to={["leaderboard", "picks", "achievements"]} />
              )}
              {(tab === 1 || tab === 2) && <Scorecard stats={tab === 2} />}
              <div hidden={tab !== 3} className="social">
                <Prediction />
                <Fans />
              </div>
            </article>
            {tab === 0 && (
              <aside>
                <Radio />
                <div>
                  <Prediction />
                </div>
                <section className="panel chat">
                  <div className="row">
                    <h3>Ask the Match</h3>
                    <a href="#fans">Fan chat</a>
                  </div>
                  <Ask voice={false} compact />
                </section>
              </aside>
            )}
          </div>
        </main>
      )}
      <dialog ref={modal} aria-label={panel}>
        <div className="row">
          <h2>{panel}</h2>
          <button aria-label="Close" onClick={() => modal.current?.close()}>
            <X />
          </button>
        </div>
        {panel === "Search" && (
          <>
            <input
              aria-label="Search feed"
              placeholder="Search commentary"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {balls
              .filter((ball) =>
                ball.commentary.toLowerCase().includes(query.toLowerCase()),
              )
              .map((b) => (
                <p key={b.seq}>{b.commentary}</p>
              ))}
          </>
        )}
      </dialog>
    </>
  );
}
