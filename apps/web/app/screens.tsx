import {
  type Innings as MatchInnings,
  type MatchState,
  oversText,
  useLive,
} from "./live";
import { Links } from "./explore";
import { useState, useRef, useEffect } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Trophy,
  Send,
  Smile,
  User,
} from "lucide-react";

export function Home({ watch }: { watch: () => void }) {
  const [detail, setDetail] = useState("");
  const { match } = useLive();
  const live = match?.innings.at(-1);
  return (
    <main className="discovery">
      <p>
        <b>Hello, cricket fan!</b> · Demo series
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
            <small>3 Dec 2024 · T20 · Completed</small>
            <div className="row">
              <strong>IND 192/4</strong>
              <strong>AUS 164/8</strong>
            </div>
            <p>
              <Trophy size={18} /> India won by 28 runs
            </p>
            <div className="row">
              {["Highlights", "Scorecard"].map((item) => (
                <button
                  key={item}
                  aria-expanded={detail === item}
                  onClick={() => setDetail(detail === item ? "" : item)}
                >
                  {item}
                </button>
              ))}
            </div>
            {detail === "Highlights" && (
              <p>
                India set a target of 193. Australia lost eight wickets in the
                chase and finished 28 runs short of a tie.
              </p>
            )}
            {detail === "Scorecard" && (
              <p>
                India · 20 overs · RR 9.60
                <br />
                Australia · 20 overs · RR 8.20
              </p>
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
export const innings: Innings[] = [
  {
    team: "India",
    total: "148/3 (16.4)",
    extras: "7 · 2 lb, 5 wd",
    bat: [
      ["Aarav Rao*", "not out", 67, 42, 6, 3],
      ["Dev Shah", "not out", 24, 15, 2, 1],
      ["Rohit Sharma", "c Maxwell b Starc", 38, 22, 4, 2],
      ["Virat Kohli", "b Cummins", 12, 14, 1, 0],
      ["Ravi Yadav", "b Cole", 0, 7, 0, 0],
    ],
    bowl: [
      ["Liam Cole", 22, 35, 1],
      ["Mitchell Starc", 24, 42, 1],
      ["Pat Cummins", 18, 28, 1],
      ["Adam Zampa", 24, 27, 0],
      ["Glenn Maxwell", 12, 14, 0],
    ],
    falls: ["1–48 Sharma (5.2)", "2–72 Kohli (8.4)", "3–93 Yadav (11.1)"],
    stands: [
      "Rao & Shah · 55* (33)",
      "Rao & Yadav · 21 (15)",
      "Rao & Kohli · 24 (20)",
      "Rao & Sharma · 48 (32)",
    ],
    overs: [8, 9, 7, 11, 10, 6, 8, 7, 8, 10, 9, 7, 11, 6, 10, 9, 12],
  },
  {
    team: "Australia",
    total: "185/6 (20.0)",
    extras: "9 · 2 lb, 7 wd",
    bat: [
      ["Max Ward", "b Singh", 42, 29, 5, 1],
      ["Owen Lane", "c Rao b Das", 31, 21, 4, 1],
      ["Sam Bell", "b Kumar", 28, 19, 2, 2],
      ["Glenn Maxwell", "c Shah b Singh", 37, 22, 3, 2],
      ["Ben Mills", "run out", 15, 11, 1, 1],
      ["Liam Cole", "b Das", 9, 7, 1, 0],
      ["Pat Cummins*", "not out", 10, 8, 1, 0],
      ["Mitchell Starc*", "not out", 4, 3, 0, 0],
    ],
    bowl: [
      ["Amar Singh", 24, 36, 2],
      ["Rahul Das", 24, 31, 2],
      ["Jay Kumar", 24, 42, 1],
      ["Ravi Yadav", 24, 39, 0],
      ["Dev Shah", 24, 35, 0],
    ],
    falls: [
      "1–52 Lane (5.5)",
      "2–93 Ward (10.1)",
      "3–119 Bell (13.2)",
      "4–148 Mills (16.1)",
      "5–168 Maxwell (18.0)",
      "6–172 Cole (18.3)",
    ],
    stands: [
      "Cummins & Starc · 13* (9)",
      "Cole & Cummins · 4 (3)",
      "Maxwell & Cole · 20 (11)",
      "Maxwell & Mills · 29 (17)",
      "Bell & Maxwell · 26 (19)",
      "Ward & Bell · 41 (26)",
      "Ward & Lane · 52 (35)",
    ],
    overs: [
      8, 7, 12, 6, 9, 11, 8, 10, 7, 12, 9, 6, 11, 8, 10, 12, 9, 13, 7, 10,
    ],
  },
];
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
        .map(([kind, runs]) => runs + " " + kind)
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
      ...(inn.wickets < 10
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
  stats,
  saved,
}: {
  stats: boolean;
  saved?: MatchState;
}) {
  const live = useLive();
  const match = saved ?? live.match;
  const [selection, setIndex] = useState<number | null>(null);
  if (!match)
    return <p role="status">Scorecard unavailable. Waiting for match data.</p>;
  const index = Math.min(
    selection ?? match.active - 1,
    match.innings.length - 1,
  );
  const data = displayInnings(match.innings[index]);
  const tables = (
    <div className="tables">
      <section>
        <h3>
          Batting <span>{data.total}</span>
        </h3>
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
        <p>
          Extras <b>{data.extras}</b>
        </p>
        <p>
          Total <b>{data.total}</b>
        </p>
      </section>
      <section>
        <h3>Bowling</h3>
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
      </section>
    </div>
  );
  const insights = (
    <div className="insights">
      <section className="panel">
        <h3>Over-by-over runs</h3>
        <div className="bars">
          {data.overs.map((n, i) => (
            <span key={i} title={"Over " + (i + 1)} style={{ height: n * 7 }}>
              {n}
            </span>
          ))}
        </div>
        <small>
          {data.team} · Overs 1–{data.overs.length}
        </small>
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

export type FanMessage = { text: string; time: string };
function OwnMessage({
  text,
  time,
  reactions = false,
}: FanMessage & { reactions?: boolean }) {
  const [likes, setLikes] = useState([false, false]);
  return (
    <div className="chatLine outgoing">
      <span className="portrait">
        <User size={22} />
      </span>
      <div>
        <div className="bubble">{text}</div>
        <div className="metadata">
          {reactions &&
            ["🔥", "🏏"].map((emoji, i) => (
              <button
                key={emoji}
                aria-label={i ? "Cricket" : "Fire"}
                aria-pressed={likes[i]}
                onClick={() =>
                  setLikes((prev) => prev.map((x, j) => (j === i ? !x : x)))
                }
              >
                {emoji} {[4, 12][i] + Number(likes[i])}
              </button>
            ))}
          <time>{time}</time>
        </div>
      </div>
    </div>
  );
}
export function Fans({
  messages,
  send,
}: {
  messages: FanMessage[];
  send: (message: FanMessage) => void;
}) {
  const [notice, report] = useState("");
  const [times, update] = useState<number[]>([]);
  const [picker, toggle] = useState(false);
  const [unread, setUnread] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (messages.length && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [messages.length]);
  return (
    <section className="fans" aria-label="Fan chat">
      <div className="fanTitle">
        <h2>Fan Chat</h2>
        {unread && (
          <button
            aria-label="Mark sample messages read"
            onClick={() => setUnread(false)}
          >
            12 NEW
          </button>
        )}
        <span>Moderated</span>
      </div>
      <div className="thread" ref={log} role="log" aria-label="Match messages">
        <div className="chatLine expert">
          <img className="portrait" src="/raj.jpg" alt="" />
          <div>
            <div className="bubble">
              <b>Expert Raj</b>Rao's strike rate against spin is 142. Expect a
              change from the captain soon. Australia needs a wicket now.
            </div>
            <time>16:44</time>
          </div>
        </div>
        <OwnMessage
          text="What if Kohli comes in at 5? Surely he's the anchor we need if Rao falls."
          time="16:45"
          reactions
        />
        <div className="chatLine">
          <img className="portrait" src="/fan.jpg" alt="" />
          <div>
            <div className="bubble">
              <b>CricketFan99</b>Rao is untouchable today! Another 6 coming up.
            </div>
            <time>16:46</time>
          </div>
        </div>
        {messages.map((m, i) => (
          <OwnMessage key={i} {...m} />
        ))}
      </div>
      {picker && (
        <div className="emojiMenu">
          {["🔥", "🏏", "👏", "😂", "❤️", "🙌"].map((emoji) => (
            <button
              key={emoji}
              onClick={() => {
                const field = input.current;
                if (field && field.value.length + emoji.length <= 250)
                  field.setRangeText(
                    emoji,
                    field.selectionStart ?? 0,
                    field.selectionEnd ?? 0,
                    "end",
                  );
                toggle(false);
                field?.focus();
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const text = String(new FormData(form).get("text")).trim();
          const now = Date.now(),
            recent = times.filter((t) => now - t < 10000);
          if (!text) return;
          if (!navigator.onLine) return report("Offline. Reconnect to send.");
          if (recent.length >= 5)
            return report("Five messages in ten seconds. Try again shortly.");
          if (/\b(idiot|moron)\b/i.test(text))
            return report("Message blocked by demo filter. Please rephrase.");
          report("");
          update([...recent, now]);
          send({
            text,
            time: new Date(now).toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          });
          setUnread(false);
          toggle(false);
          form.reset();
        }}
      >
        <button
          type="button"
          aria-label="Choose emoji"
          aria-expanded={picker}
          onClick={() => toggle(!picker)}
        >
          <Smile />
        </button>
        <input
          ref={input}
          name="text"
          aria-label="Fan message"
          placeholder="Join the conversation…"
          maxLength={250}
        />
        <button aria-label="Send message">
          <Send size={20} />
        </button>
      </form>
      <small>Local demo · Sample chat and filter</small>
      <p role="status" hidden={!notice}>
        {notice}
      </p>
    </section>
  );
}
