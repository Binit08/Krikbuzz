"use client";
import { SessionProvider } from "./session";
import { Flow } from "./flows";
import { Links, titles, View } from "./explore";
import { Home, Scorecard, Fans, type FanMessage } from "./screens";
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
  Target,
  Send,
  X,
} from "lucide-react";

const balls = [
  ["2", "Rao comes back for two."],
  ["4", "Rao drives through cover for four."],
  ["•", "Defended back to the bowler. Rao manages to squeeze it out."],
  [
    "6",
    "Massive strike! Rao skips down the track and hammers this over long-on. 38 needed from 20.",
  ],
];
const menu = {
  Home: House,
  Live: Tv,
  Ask: MessageSquare,
  Fans: Users,
  Me: User,
};
const tabs = ["Live Match", "Scorecard", "Player Stats", "Predictions"];
const players = [
  ["Aarav Rao", "67* (42)", "159.5"],
  ["Dev Shah", "24 (15)", "160.0"],
];

function Score() {
  return (
    <section className="score">
      <div>
        <div>
          <h1>
            IND 148/3 <span>16.4 Overs</span>
          </h1>
          <div className="chase">
            <strong>India need 38 off 20 balls</strong>
            <div>
              <small>Target 186</small>AUS 185/6 (20.0)
            </div>
          </div>
        </div>
        <div className="rates">
          <div>
            <small>Curr RR</small>8.88
          </div>
          <div>
            <small>Req RR</small>11.40
          </div>
        </div>
      </div>
    </section>
  );
}

function Radio() {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  function toggle() {
    if (!window.speechSynthesis) {
      setError(true);
      return;
    }
    if (playing) {
      window.speechSynthesis.cancel();
      setPlaying(false);
      return;
    }
    const voice = new SpeechSynthesisUtterance(balls[3][1]);
    voice.lang = "en-IN";
    voice.onend = () => setPlaying(false);
    voice.onerror = (e) => {
      setPlaying(false);
      if (!["canceled", "interrupted"].includes(e.error)) setError(true);
    };
    setPlaying(true);
    window.speechSynthesis.speak(voice);
  }
  return (
    <section className="panel radio">
      <div className="row">
        <button
          className="round"
          aria-label={playing ? "Stop commentary" : "Read latest ball aloud"}
          onClick={toggle}
        >
          {playing ? <Square /> : <Play />}
        </button>
        <div>
          <h3>Krikbuzz Radio</h3>
          <small>
            {error ? "Audio unavailable" : "English · Demo commentary"}
          </small>
        </div>
        <AudioLines size={32} className={playing ? "playing" : ""} />
      </div>
      <p>English · Latest delivery</p>
    </section>
  );
}

function Prediction({
  pick,
  setPick,
  locked,
  lock,
}: {
  pick: string;
  setPick: (value: string) => void;
  locked: boolean;
  lock: (value: boolean) => void;
}) {
  return (
    <section className="panel prediction">
      <h3>
        <Target /> Predict over 18
      </h3>
      <small>Closes when over 18 starts</small>
      <p>How many runs will India score?</p>
      <div className="row">
        {["0-5", "6-10", "11+"].map((x) => (
          <button
            key={x}
            disabled={locked}
            aria-pressed={pick === x}
            onClick={() => setPick(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <small>10 pts correct · 3 adjacent</small>
      <button
        className="lock"
        disabled={!pick || locked}
        onClick={() => lock(true)}
      >
        {locked ? "Demo pick locked · " + pick : "Lock prediction"}
      </button>
    </section>
  );
}

function Conversation({
  ask,
  switchTo,
}: {
  ask: boolean;
  switchTo: (a: boolean) => void;
}) {
  const [messages, setMessages] = useState<string[]>([]);
  const [questions, setQuestions] = useState<string[]>([]);
  return (
    <section className="panel chat">
      <div className="row">
        {["Expert Ask", "Fan Chat"].map((x, i) => (
          <button
            key={x}
            aria-pressed={ask === (i === 0)}
            onClick={() => switchTo(i === 0)}
          >
            {x}
          </button>
        ))}
      </div>
      <small>
        Local demo ·{" "}
        {ask ? "Try runs, target or overs" : "Messages visible only to you"}
      </small>
      {(ask ? questions : messages).map((m, i) => (
        <p key={i}>{m}</p>
      ))}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const q = String(new FormData(form).get("message")).trim();
          if (!q) return;
          if (ask)
            setQuestions([
              ...questions,
              q,
              /runs|target|over|need|score/i.test(q)
                ? "India are 148/3 after 16.4 overs. Target 186. They need 38 from 20 balls."
                : "This preview only covers the chase equation.",
            ]);
          else setMessages([...messages, q]);
          form.reset();
        }}
      >
        <input
          name="message"
          aria-label="Message"
          maxLength={250}
          placeholder={ask ? "Ask a question…" : "Write a message…"}
        />
        <button className="round" aria-label="Send">
          <Send size={18} />
        </button>
      </form>
    </section>
  );
}

export default function Page() {
  return (
    <SessionProvider>
      <Match />
    </SessionProvider>
  );
}

function Match() {
  const [pick, setPick] = useState("");
  const [locked, lock] = useState(false);
  const [tab, setTab] = useState(0);
  const [panel, setPanel] = useState("");
  const [ask, setAsk] = useState(true);
  const [query, search] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const [messages, setMessages] = useState<FanMessage[]>([]);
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
      select(Object.hasOwn(titles, key) ? (key as View) : null);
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
        <nav>
          {Object.entries(menu).map(([name, Icon]) => (
            <button
              key={name}
              aria-current={
                name ===
                (view
                  ? view === "ask" || view === "voice"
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
              onClick={() => open(name)}
            >
              <Icon size={20} />
              {name}
            </button>
          ))}
        </nav>
        <span className="status">Demo</span>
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
        <Flow view={view} pick={locked ? pick : ""} />
      ) : tab === 4 ? (
        <Home watch={() => open("Live")} />
      ) : (
        <main>
          {tab === 0 ? (
            <Score />
          ) : (
            <div className="compact">
              <strong>IND 148/3</strong>
              <mark>LIVE</mark>
              <span>16.4 Overs · Target 186</span>
              <b>CRR 8.88　 RRR 11.40</b>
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
                    {players.map(([name, runs, sr], i) => (
                      <div key={name}>
                        <div>
                          <h3>
                            {name} {!i && <mark>STR</mark>}
                          </h3>
                          <strong>{runs}</strong>
                        </div>
                        <small>S/R {sr}</small>
                      </div>
                    ))}
                  </div>
                  <section className="over">
                    <small>This over</small>
                    <div className="row">
                      {[...balls.map((b) => b[0]), "", ""].map((v, i) => (
                        <span key={i}>{v}</span>
                      ))}
                    </div>
                    <div>
                      Liam Cole<small>3.4–0–35–1</small>
                    </div>
                  </section>
                  <div className="mobile">
                    <Radio />
                  </div>
                  <Links to={["radio", "rewind", "summary"]} />
                  <div className="row feed">
                    <h2>Live feed</h2>
                    <button onClick={() => open("Live")}>Go live</button>
                  </div>
                  {balls
                    .map(([v, line], i) => (
                      <div key={i} className="delivery">
                        <strong>{v}</strong>
                        <div>
                          <h3>
                            16.{i + 1} <small>Liam Cole to Aarav Rao</small>
                          </h3>
                          <p>{line}</p>
                        </div>
                      </div>
                    ))
                    .reverse()}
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
                <Prediction {...{ pick, setPick, locked, lock }} />
                <Fans
                  messages={messages}
                  send={(m) => setMessages([...messages, m])}
                />
              </div>
            </article>
            {tab === 0 && (
              <aside>
                <Radio />
                <div>
                  <Prediction {...{ pick, setPick, locked, lock }} />
                </div>
                <Conversation
                  ask={ask}
                  switchTo={(a) => (a ? setAsk(true) : open("Fans"))}
                />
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
              .filter((b) => b[1].toLowerCase().includes(query.toLowerCase()))
              .map((b) => (
                <p key={b[0]}>{b[1]}</p>
              ))}
          </>
        )}
      </dialog>
    </>
  );
}
