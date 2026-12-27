"use client";
import { tabStorage } from "./storage";
import {
  type Ball,
  LiveProvider,
  useLive,
  ballCommentary,
  ballMark,
  ballMarkClass,
  deliveryLabel,
  oversText,
} from "./live";
import { usePicks, type Pick } from "./rankings";
import { requestJson, SessionProvider, useSession } from "./session";
import { radioCaption, useRadioPlayback } from "./radio-playback";
import { Ask } from "./assistant";
import { Flow } from "./flows";
import { Links, titles, usePref, View } from "./explore";
import { Home, Scorecard } from "./screens";
import { Fans } from "./chat";
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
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
  Target,
  X,
} from "lucide-react";

const menu = {
  Home: House,
  Live: Tv,
  Ask: MessageSquare,
  Fans: Users,
  Profile: User,
};
const tabs = ["Live Match", "Scorecard", "Player Stats", "Predictions"];
const FEED_PAGE_SIZE = 25;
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

function useLiveRadio(enabled: boolean) {
  const { balls } = useLive();
  const latest = enabled ? balls.at(-1) : undefined;
  const [language, changeLanguage] = usePref("language", "0", enabled);
  const [volume] = usePref("volume", "80", enabled);
  const [listening, setListening] = useState(false);
  const lastSpoken = useRef(0);
  const { active, failed, label, play, stop } = useRadioPlayback(
    Number(volume) / 100,
    enabled,
  );
  useEffect(() => {
    if (!enabled) {
      setListening(false);
      lastSpoken.current = 0;
      stop();
    } else if (failed) {
      setListening(false);
    }
  }, [enabled, failed, stop]);
  useEffect(() => {
    if (
      !listening ||
      !latest ||
      active ||
      failed ||
      lastSpoken.current === latest.seq
    )
      return;
    lastSpoken.current = latest.seq;
    play(latest, language);
  }, [language, latest, listening, play, active, failed]);

  const playing = active || (listening && !failed);
  function toggle() {
    if (playing) {
      setListening(false);
      lastSpoken.current = 0;
      stop();
    } else if (latest) {
      lastSpoken.current = latest.seq;
      setListening(true);
      play(latest, language);
    }
  }
  return { latest, language, changeLanguage, playing, label, toggle };
}

function Radio({
  latest,
  language,
  changeLanguage,
  playing,
  label,
  toggle,
}: ReturnType<typeof useLiveRadio>) {
  return (
    <section className="panel radio">
      <div className="row">
        <button
          className="round"
          aria-label={playing ? "Stop commentary" : "Start live commentary"}
          onClick={toggle}
          disabled={!latest}
        >
          {playing ? <Square /> : <Play />}
        </button>
        <div>
          <h3>Krikbuzz Radio</h3>
          <small>
            {label || (playing ? "Listening for next ball" : "Latest delivery")}
          </small>
        </div>
        <AudioLines size={32} className={playing ? "playing" : ""} />
      </div>
      <label className="language">
        Commentary language
        <select
          value={language}
          onChange={(event) => changeLanguage(event.target.value)}
        >
          <option value="0">English</option>
          <option value="1">Hindi</option>
          <option value="2">Hinglish</option>
        </select>
      </label>
      <p>
        {latest ? radioCaption(latest, language) : "Waiting for a delivery."}
      </p>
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
    const draft = tabStorage.getItem("kb:prediction-draft");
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
      if (bucket) tabStorage.setItem("kb:prediction-draft", key + ":" + bucket);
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
      tabStorage.removeItem("kb:prediction-draft");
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
      <small>
        10 pts for the correct range · 3 pts for an adjacent range · Incomplete
        overs void
      </small>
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

function Delivery({
  ball,
  feed,
  showInnings,
  overBreak,
  selected,
}: {
  ball: Ball;
  feed: Ball[];
  showInnings: boolean;
  overBreak?: boolean;
  selected: boolean;
}) {
  return (
    <div
      className={"delivery" + (overBreak ? " overBreak" : "")}
      id={"ball-" + ball.seq}
      aria-current={selected ? "true" : undefined}
    >
      <strong
        className={[ballMarkClass(ball), ball.extra && !ball.wicket && "extra"]
          .filter(Boolean)
          .join(" ")}
      >
        {ballMark(ball)}
      </strong>
      <div>
        <h3>{deliveryLabel(ball, feed)}</h3>
        {showInnings && (
          <small>
            Match {ball.cycle} · Innings {ball.innings}
          </small>
        )}
        <small className="deliveryNames">
          {ball.bowler} to {ball.batsman}
        </small>
        <p>{ballCommentary(ball)}</p>
      </div>
    </div>
  );
}

function Match() {
  const { match, balls, status, missed, retainHistory } = useLive();
  const [selectedBall, setSelectedBall] = useState<number | null>(null);
  const [archive, setArchive] = useState<{ seq: number; ball?: Ball }>();
  const [earlierBalls, setEarlierBalls] = useState<Ball[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [mobileFeed, setMobileFeed] = useState(false);
  const feedContainerRef = useRef<HTMLDivElement>(null);
  const feedSentinelRef = useRef<HTMLDivElement>(null);
  const historyRequest = useRef<AbortController | null>(null);
  const scrolledBall = useRef<number | null>(null);
  const returningToLive = useRef(false);
  const feed = useMemo(() => earlierBalls.concat(balls), [earlierBalls, balls]);
  const newestFirstFeed = feed.slice().reverse();
  const oldestSequence = feed[0]?.seq ?? 0;
  const hasOlderHistory = oldestSequence > 1;
  const visibleBall = feed.find((ball) => ball.seq === selectedBall);
  const archivalBall = archive?.seq === selectedBall ? archive.ball : undefined;
  const [tab, setTab] = useState(0);
  const [linkedInnings, setLinkedInnings] = useState<number>();
  const [panel, setPanel] = useState("");
  const [query, search] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const [view, select] = useState<View | null>(null);
  const liveRadio = useLiveRadio(!view && tab === 0);
  const { user } = useSession();
  const [chatDraft, setChatDraft] = useState<{
    userId: number;
    text: string;
  }>();
  const draft = chatDraft?.userId === user?.id ? (chatDraft?.text ?? "") : "";
  useEffect(() => {
    setChatDraft((saved) => (saved?.userId === user?.id ? saved : undefined));
  }, [user?.id]);
  const sections = ["Live", "Scorecard", "Stats", "Fans", "Home"];
  const resetHistory = useCallback(() => {
    historyRequest.current?.abort();
    historyRequest.current = null;
    setLoadingOlder(false);
    setHistoryError("");
    setEarlierBalls([]);
    retainHistory(null);
  }, [retainHistory]);

  useEffect(() => {
    if (view || tab !== 0) resetHistory();
  }, [view, tab, resetHistory]);

  const loadOlder = useCallback(async () => {
    if (!hasOlderHistory || historyRequest.current) return;
    const controller = new AbortController();
    historyRequest.current = controller;
    // Start retaining before the request so deliveries arriving in flight survive.
    retainHistory(balls);
    setLoadingOlder(true);
    setHistoryError("");
    try {
      const params = new URLSearchParams({
        before: String(oldestSequence),
        limit: String(FEED_PAGE_SIZE),
      });
      const { balls: page } = await requestJson<{ balls: Ball[] }>(
        "/api/matches/demo/balls?" + params,
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      if (!page.length || page.at(-1)?.seq !== oldestSequence - 1)
        throw new Error("Earlier deliveries could not be loaded.");
      setEarlierBalls((current) => page.concat(current));
    } catch (error) {
      if (!controller.signal.aborted)
        setHistoryError(
          error instanceof Error
            ? error.message
            : "Earlier deliveries could not be loaded.",
        );
    } finally {
      if (historyRequest.current === controller) {
        historyRequest.current = null;
        setLoadingOlder(false);
      }
    }
  }, [balls, hasOlderHistory, oldestSequence, retainHistory]);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 960px)");
    const update = () => setMobileFeed(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const root = mobileFeed ? null : feedContainerRef.current;
    const sentinel = feedSentinelRef.current;
    if (
      !sentinel ||
      (!mobileFeed && !root) ||
      !hasOlderHistory ||
      loadingOlder ||
      historyError
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadOlder();
      },
      { root, rootMargin: "160px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    hasOlderHistory,
    historyError,
    loadingOlder,
    loadOlder,
    mobileFeed,
    tab,
    view,
  ]);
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
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      void Promise.resolve()
        .then(() => navigator.serviceWorker.register("/offline.js"))
        .catch(() => {});
    function disconnected() {
      location.hash = "offline";
    }
    if (!navigator.onLine) disconnected();
    window.addEventListener("offline", disconnected);
    function sync() {
      modal.current?.close();
      const key = location.hash.slice(1);
      const card = /^(scorecard|stats)-([12])$/.exec(key);
      setLinkedInnings(card ? Number(card[2]) : undefined);
      const evidence = /^ball-(\d+)$/.exec(key);
      scrolledBall.current = null;
      setSelectedBall(evidence ? Number(evidence[1]) : null);
      select(
        /^result-\d+(?:-[12])?$/.test(key)
          ? "results"
          : /^summary-\d+-[12]$/.test(key)
            ? "summary"
            : Object.hasOwn(titles, key)
              ? (key as View)
              : null,
      );
      const i = ["live", "scorecard", "stats", "fans", "home"].indexOf(
        card?.[1] ?? key,
      );
      setTab(Math.max(i, 0));
      if (!returningToLive.current || key !== "live") window.scrollTo(0, 0);
      returningToLive.current = false;
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("offline", disconnected);
    };
  }, []);
  useEffect(() => {
    if (selectedBall === null || visibleBall || status !== "Live") return;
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
    evidence.scrollIntoView({ block: "center", behavior: "instant" });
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
  function goLive() {
    if (selectedBall !== null) {
      returningToLive.current = true;
      location.replace("#live");
      setArchive(undefined);
    }
    resetHistory();
    requestAnimationFrame(() => {
      const container = feedContainerRef.current;
      if (!container) return;
      container.scrollTop = 0;
      container.scrollIntoView({ block: "start" });
    });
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
                  ? view === "ask" || view === "voice"
                    ? "Ask"
                    : view === "me"
                      ? "Profile"
                      : ""
                  : tab === 4
                    ? "Home"
                    : tab === 3
                      ? "Fans"
                      : "Live")
                  ? "page"
                  : undefined
              }
              aria-label={name}
              onClick={() => open(name === "Profile" ? "me" : name)}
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
                  {inn && !match?.result && (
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
                              S/R{" "}
                              {balls ? ((100 * runs) / balls).toFixed(1) : "–"}
                            </small>
                          </div>
                        ))}
                      </div>
                      <section className="over">
                        <small>This over</small>
                        <div className="row">
                          {currentOver.map((ball) => (
                            <span
                              className={ballMarkClass(ball)}
                              key={ball.seq}
                            >
                              {ballMark(ball)}
                            </span>
                          ))}
                          {Array.from(
                            {
                              length:
                                6 -
                                currentOver.filter((ball) => ball.legal).length,
                            },
                            (_, i) => (
                              <span key={"pending-" + i} aria-hidden="true" />
                            ),
                          )}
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
                    </>
                  )}
                  <div className="mobile">
                    <Radio {...liveRadio} />
                  </div>
                  <Links to={["radio", "rewind", "summary"]} />
                  {missed && <a href="#rewind">See what you missed</a>}
                  <div className="row feed">
                    <h2 id="live-feed-heading">Live feed</h2>
                    <button onClick={goLive}>Go live</button>
                  </div>
                  {selectedBall !== null &&
                    !visibleBall &&
                    archive?.seq === selectedBall &&
                    (archivalBall ? (
                      <section
                        className="archivedDelivery"
                        aria-label="Selected delivery"
                      >
                        <Delivery
                          ball={archivalBall}
                          feed={[archivalBall]}
                          showInnings
                          selected
                        />
                      </section>
                    ) : (
                      <p role="status">This delivery is unavailable.</p>
                    ))}
                  <div
                    className="liveFeed"
                    ref={feedContainerRef}
                    role="region"
                    aria-labelledby="live-feed-heading"
                    tabIndex={0}
                    aria-busy={loadingOlder}
                  >
                    {newestFirstFeed.map((ball, index) => {
                      const newer = newestFirstFeed[index - 1];
                      const newInnings =
                        index === 0 ||
                        newer.cycle !== ball.cycle ||
                        newer.innings !== ball.innings;
                      const overBreak =
                        index > 0 && (newInnings || newer.over !== ball.over);
                      return (
                        <Delivery
                          key={ball.seq}
                          ball={ball}
                          feed={feed}
                          showInnings={newInnings}
                          overBreak={overBreak}
                          selected={selectedBall === ball.seq}
                        />
                      );
                    })}
                    {hasOlderHistory && (
                      <div
                        className="feedSentinel"
                        ref={feedSentinelRef}
                        role="status"
                      >
                        {loadingOlder
                          ? "Loading earlier deliveries…"
                          : historyError && (
                              <>
                                <span role="alert">{historyError}</span>
                                <button onClick={() => void loadOlder()}>
                                  Retry
                                </button>
                              </>
                            )}
                      </div>
                    )}
                  </div>
                </>
              )}
              {(tab === 1 || tab === 2) && (
                <Links to={["analytics", "scenario", "wheel", "summary"]} />
              )}
              {tab === 3 && (
                <Links to={["leaderboard", "picks", "achievements"]} />
              )}
              {(tab === 1 || tab === 2) && (
                <Scorecard
                  key={linkedInnings ?? "active"}
                  stats={tab === 2}
                  initialInnings={linkedInnings}
                />
              )}
              {tab === 3 && (
                <div className="social">
                  <Prediction />
                  <Fans
                    draft={draft}
                    setDraft={(update) => {
                      if (!user) return;
                      setChatDraft((saved) => {
                        if (saved && saved.userId !== user.id) return saved;
                        return {
                          userId: user.id,
                          text: update(saved?.text ?? ""),
                        };
                      });
                    }}
                  />
                </div>
              )}
            </article>
            {tab === 0 && (
              <aside>
                <Radio {...liveRadio} />
                <div>
                  <Prediction />
                </div>
                <section className="panel chat lilac">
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
            {newestFirstFeed
              .filter((ball) =>
                (
                  ball.bowler +
                  " to " +
                  ball.batsman +
                  " " +
                  ballCommentary(ball)
                )
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .map((b) => (
                <p key={b.seq}>
                  <a
                    href={"#ball-" + b.seq}
                    onClick={() => modal.current?.close()}
                  >
                    {deliveryLabel(b, feed)} · {b.bowler} to {b.batsman}
                  </a>
                  {" · "}
                  {ballCommentary(b)}
                </p>
              ))}
          </>
        )}
      </dialog>
    </>
  );
}
