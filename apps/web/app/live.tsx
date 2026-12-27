import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { readScore, writeScore } from "./cache";
import { requestJson } from "./session";
import { ballCommentary } from "../shared/commentary.mjs";

export { ballCommentary };

export type Ball = {
  seq: number;
  cycle: number;
  innings: number;
  over: number;
  delivery: string;
  legal: boolean;
  runs: number;
  batRuns: number;
  extraRuns?: number;
  extra: string | null;
  wicket: string | null;
  batsman: string;
  bowler: string;
  commentary: string;
  reusedPhrase?: boolean;
  commentarySource?: "score" | "ai";
  at: string;
};
type Team = { name: string; code: string; players: string[] };
type Batter = {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dismissal: string | null;
};
type Bowler = {
  name: string;
  balls: number;
  runs: number;
  wickets: number;
  maidens: number;
};
export type Innings = {
  batting: Team;
  fielding: Team;
  target: number | null;
  runs: number;
  wickets: number;
  legal: number;
  striker: number;
  partner: number;
  next: number;
  standRuns: number;
  standBalls: number;
  bat: Batter[];
  bowl: Bowler[];
  extras: Record<string, number>;
  falls: {
    name: string;
    runs: number;
    wickets: number;
    overs: string;
    seq: number;
  }[];
  partnerships: { batters: string[]; runs: number; balls: number }[];
  timeline: { balls: number; runs: number; seq: number }[];
  overTotals: number[];
};
export type MatchState = {
  id: string;
  cycle: number;
  toss: string;
  innings: Innings[];
  result: string | null;
  seq: number;
  at: string;
  active: number;
  remaining: number;
  needed: number | null;
  overs: string;
  crr: number;
  rrr: number | null;
  predictionOver: number | null;
};
type Live = {
  match: MatchState | null;
  balls: Ball[];
  status: string;
  missed: { from: number; to: number } | null;
  retainHistory: (visibleWindow: Ball[] | null) => void;
};
const LIVE_WINDOW = 60;
const LiveContext = createContext<Live>({
  match: null,
  balls: [],
  status: "Connecting",
  missed: null,
  retainHistory: () => {},
});

export const oversText = (balls: number) =>
  Math.floor(balls / 6) + "." + (balls % 6);
export const ballMark = (ball: Ball) =>
  ball.wicket
    ? "W"
    : ball.extra
      ? ball.runs +
        " " +
        ({ wide: "wd", noBall: "nb", bye: "b", legBye: "lb" }[ball.extra] ||
          ball.extra)
      : ball.batRuns === 6
        ? "6"
        : String(ball.runs || "•");
export const ballMarkClass = (ball: Ball) =>
  ball.wicket
    ? "wicket"
    : ball.batRuns === 4 || ball.batRuns === 6
      ? "boundary"
      : "";
const deliveryBase = (delivery: string) =>
  delivery.replace(/ (?:wd|nb)(?: \(\d+\))?$/, "");
export const deliveryLabel = (ball: Ball, balls: Ball[]) => {
  const base = deliveryBase(ball.delivery);
  if (ball.legal) return base;
  const ordinal = Math.max(
    Number(ball.delivery.match(/ \((\d+)\)$/)?.[1] ?? 0),
    balls.filter(
      (candidate) =>
        !candidate.legal &&
        candidate.seq <= ball.seq &&
        candidate.cycle === ball.cycle &&
        candidate.innings === ball.innings &&
        candidate.over === ball.over &&
        deliveryBase(candidate.delivery) === base,
    ).length,
  );
  const kind = ball.extra === "wide" ? "wd" : "nb";
  return base + " " + kind + (ordinal > 1 ? " (" + ordinal + ")" : "");
};
export const ist = (at: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    timeStyle: "medium",
    dateStyle: "medium",
  }).format(new Date(at)) + " IST";

export function LiveProvider({ children }: { children: ReactNode }) {
  const [match, setMatch] = useState<MatchState | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [status, setStatus] = useState("Connecting");
  const [missed, setMissed] = useState<Live["missed"]>(null);
  // Keep evicted deliveries between the fetched history and the rolling window
  // while the viewer is reading older pages, including during socket replay.
  const retained = useRef<Ball[] | null>(null);
  const retainHistory = useCallback((visibleWindow: Ball[] | null) => {
    if (visibleWindow) {
      // The socket may have advanced past the window used for the page cursor.
      retained.current ??= visibleWindow.slice();
    } else if (retained.current) {
      retained.current = null;
      setBalls((current) => current.slice(-LIVE_WINDOW));
    }
  }, []);
  useEffect(() => {
    let active = true;
    let socket: WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let watchdog: ReturnType<typeof setTimeout>;
    let last = 0;
    let synced = false;
    let recovering = false;
    let reconnectCursor = 0;
    let missedSince: number | null = null;
    let delay = 500;
    let feed: Ball[] = [];
    function publishFeed() {
      const first = feed[0]?.seq ?? 0;
      const older = retained.current?.filter((ball) => ball.seq < first);
      setBalls(older?.length ? older.concat(feed) : feed);
    }
    function add(ball: Ball) {
      if (ball.seq !== last + 1) {
        socket?.close();
        return;
      }
      last = ball.seq;
      const history = retained.current;
      if (
        history &&
        feed.length === LIVE_WINDOW &&
        feed[0].seq > (history.at(-1)?.seq ?? 0)
      )
        history.push(feed[0]);
      feed = [...feed.slice(1 - LIVE_WINDOW), ball];
    }
    function connect() {
      clearTimeout(timer);
      if (!active || !navigator.onLine || socket) return;
      reconnectCursor = missedSince ?? last;
      const url = new URL("/ws", location.href);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      url.search = new URLSearchParams({
        matchId: "demo",
        since: String(last),
      }).toString();
      const ws = new WebSocket(url);
      socket = ws;
      // Retry stalled handshakes quickly. A connected socket gets longer to replay.
      watchdog = setTimeout(() => ws.close(), 4000);
      ws.onopen = () => {
        if (!active || socket !== ws) return;
        clearTimeout(watchdog);
        watchdog = setTimeout(() => ws.close(), 12000);
      };
      ws.onmessage = ({ data }) => {
        if (!active || socket !== ws) return;
        const event = JSON.parse(data);
        if (event.type === "ball") add(event);
        if (event.type === "commentary") {
          feed = feed.map((ball) =>
            ball.seq === event.ball.seq ? event.ball : ball,
          );
          publishFeed();
        }
        if (event.type === "score_update") {
          clearTimeout(watchdog);
          watchdog = setTimeout(() => ws.close(), 12000);
          if (recovering && event.match.seq > reconnectCursor)
            setMissed({ from: reconnectCursor, to: event.match.seq });
          setMatch(event.match);
          void writeScore({ match: event.match, balls: feed }).catch(() => {});
          publishFeed();
          setStatus("Live");
          synced = true;
          recovering = false;
          missedSince = null;
          delay = 500;
        } else if (event.type !== "ball") {
          window.dispatchEvent(
            new CustomEvent("kb:" + event.type, { detail: event }),
          );
        }
      };
      ws.onclose = (event) => {
        clearTimeout(watchdog);
        if (!active || socket !== ws) return;
        socket = undefined;
        if (event.code === 1008) {
          last = 0;
          feed = [];
          retained.current = null;
        }
        if (synced && !recovering) missedSince = last;
        recovering ||= synced;
        setStatus(navigator.onLine ? "Reconnecting" : "Offline");
        timer = setTimeout(connect, delay + Math.random() * 500);
        delay = Math.min(5000, 2 * delay);
      };
    }
    function offline() {
      setStatus("Offline");
      socket?.close();
    }
    window.addEventListener("offline", offline);
    let initialised = false;
    async function start() {
      const saved = await readScore().catch(() => undefined);
      if (!active) return;
      if (saved) {
        setMatch(saved.match);
        setBalls(saved.balls);
        feed = saved.balls;
        last = saved.match.seq;
        missedSince = last;
        recovering = true;
      } else if (navigator.onLine) {
        try {
          const { balls } = await requestJson<{ balls: Ball[] }>(
            "/api/matches/demo/commentary",
          );
          if (!active) return;
          feed = balls;
          last = feed.at(-1)?.seq ?? 0;
        } catch {
          // A socket can recover directly from the delivery log.
        }
      }
      initialised = true;
      if (!navigator.onLine) setStatus("Offline");
      connect();
    }
    function online() {
      if (initialised) connect();
    }
    void start();
    window.addEventListener("online", online);
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(watchdog);
      socket?.close();
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);
  return (
    <LiveContext.Provider
      value={{ match, balls, status, missed, retainHistory }}
    >
      {children}
    </LiveContext.Provider>
  );
}

export const useLive = () => useContext(LiveContext);
