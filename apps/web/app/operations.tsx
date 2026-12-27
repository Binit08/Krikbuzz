import { useState, useEffect } from "react";
import { Bell, Activity, WifiOff } from "lucide-react";
import { Links } from "./explore";
import { requestJson, useSession } from "./session";
import { type Ball, ist, useLive } from "./live";
import { Scorecard } from "./screens";
export function Alerts() {
  const { user, gate, request } = useSession();
  const { match, status } = useLive();
  const [permission, setPermission] = useState("");
  const [wickets, setWickets] = useState<Ball[]>([]);
  const [publicKey, setPublicKey] = useState<string | null | undefined>();
  const [active, setActive] = useState(false);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const supported =
      "Notification" in window &&
      "PushManager" in window &&
      "serviceWorker" in navigator;
    setPermission(supported ? Notification.permission : "unsupported");
    if (supported)
      void Promise.resolve()
        .then(() => navigator.serviceWorker.getRegistration())
        .then((registration) => registration?.pushManager.getSubscription())
        .then((subscription) => setActive(!!subscription))
        .catch(() => {});
  }, []);
  useEffect(() => {
    if (status !== "Live") return;
    const controller = new AbortController();
    void requestJson<{ publicKey: string | null; wickets: Ball[] }>(
      "/api/notifications",
      { signal: controller.signal },
    )
      .then((value) => {
        if (!controller.signal.aborted) {
          setWickets(value.wickets);
          setPublicKey(value.publicKey);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [status, match?.seq]);
  async function toggle() {
    if (!user) {
      gate("notifications");
      return;
    }
    setPending(true);
    setNotice("");
    try {
      // Keep the permission prompt in the user gesture, before any asynchronous lookup.
      if (!active && Notification.permission !== "granted") {
        const value = await Notification.requestPermission();
        setPermission(value);
        if (value !== "granted") return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active || !publicKey)
        throw new Error("Push is unavailable here.");
      const saved = await registration.pushManager.getSubscription();
      if (active && saved) {
        await request("/api/notifications/subscriptions", {
          method: "DELETE",
          body: JSON.stringify({ endpoint: saved.endpoint }),
        });
        await saved.unsubscribe();
        setActive(false);
        return;
      }
      const encoded = publicKey.replace(/-/g, "+").replace(/_/g, "/");
      const key = Uint8Array.from(atob(encoded), (character) =>
        character.charCodeAt(0),
      );
      const subscription =
        saved ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        }));
      try {
        await request("/api/notifications/subscriptions", {
          method: "POST",
          body: JSON.stringify(subscription),
        });
      } catch (error) {
        if (!saved) await subscription.unsubscribe().catch(() => {});
        throw error;
      }
      setActive(true);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Push could not be updated.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <section className="tile green">
        <Bell />
        <h2>Wicket alerts</h2>
        <p>
          {permission === "unsupported"
            ? "On iPhone or iPad, add Krikbuzz to your Home Screen and open it there. Otherwise use a browser with Web Push."
            : permission === "denied"
              ? "Notifications are blocked. Check your browser settings."
              : publicKey === null
                ? "Wicket push is unavailable on this server."
                : "Get a notification when a wicket falls in the demo."}
        </p>
        <button
          onClick={toggle}
          disabled={
            pending ||
            status !== "Live" ||
            !publicKey ||
            permission === "unsupported" ||
            permission === "denied"
          }
        >
          {pending
            ? "Updating…"
            : active
              ? "Disable alerts"
              : user
                ? "Allow alerts"
                : "Sign in for alerts"}
        </button>
        {notice && <small role="alert">{notice}</small>}
      </section>
      <section className="tile">
        <h3>Match inbox</h3>
        {!wickets.length && <p>No wickets to show.</p>}
        {wickets.map((ball) => (
          <p key={ball.seq}>
            <small>
              Match {ball.cycle} · Innings {ball.innings}
            </small>
            <a href={"#ball-" + ball.seq}>
              {ball.delivery} · {ball.batsman}
            </a>{" "}
            · {ball.wicket}
          </p>
        ))}
      </section>
    </>
  );
}
export function Offline() {
  const { match, status } = useLive();
  return (
    <section className="snapshot">
      <div className="tile peach">
        <WifiOff />
        <h3>
          {status === "Live"
            ? "Connected to the live match"
            : status === "Offline"
              ? "Offline scorecard"
              : "Reconnecting to the match"}
        </h3>
        <p>
          {match
            ? "Score last updated " +
              ist(match.at) +
              (status !== "Live" ? ". The saved score may be stale." : ".")
            : "No saved scorecard is available yet."}
        </p>
        {status === "Live" && <a href="#live">Go live →</a>}
      </div>
      {match && <Scorecard stats={false} saved={match} />}
    </section>
  );
}
type Metrics = {
  instances: number;
  clients: number;
  replays: number;
  latencyMs: number;
  lastDelivery: string;
  seq: number;
  running: boolean;
  intervalMs: number;
  aiQueue: number;
  pushQueue: number;
  aiFailures: number;
  aiLatencyMs: number | null;
  aiConfigured: boolean;
  redisConfigured: boolean;
  redisReady: boolean;
};
export function Admin() {
  const { user, ready, request } = useSession();
  const [metrics, setMetrics] = useState<Metrics>();
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState<"pause" | "resume" | "step">();
  const [pending, setPending] = useState(false);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (user?.role !== "admin") return;
    let active = true;
    async function load() {
      try {
        const value = await request<Metrics>("/api/admin/metrics");
        if (active) setMetrics(value);
      } catch {
        if (active) setNotice("Diagnostics temporarily unavailable.");
      }
    }
    void load();
    const timer = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role, revision]);
  async function confirm() {
    setPending(true);
    setNotice("");
    try {
      await request("/api/matches/demo/simulate", {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      setAction(undefined);
      refresh((value) => value + 1);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Control unavailable.",
      );
    } finally {
      setPending(false);
    }
  }
  if (!ready || user?.role !== "admin")
    return (
      <section className="tile">
        <Activity />
        <p>{ready ? "Administrator access required." : "Checking access…"}</p>
        <Links to={["me"]} />
      </section>
    );
  return (
    <>
      <section className="tile green">
        <Activity />
        <h2>System health</h2>
        {notice && <p role="alert">{notice}</p>}
        {metrics ? (
          [
            ["Active clients", metrics.clients],
            ["API instances", metrics.instances],
            ["Replay requests", metrics.replays],
            ["Maximum local delivery delay", metrics.latencyMs + " ms"],
            ["Simulator interval", metrics.intervalMs + " ms"],
            [
              "Last delivery",
              "#" + metrics.seq + " · " + ist(metrics.lastDelivery),
            ],
            ["PostgreSQL", "Available"],
            [
              "Redis",
              metrics.redisConfigured
                ? metrics.redisReady
                  ? "Available"
                  : "Degraded"
                : "Unconfigured",
            ],
            [
              "AI provider",
              metrics.aiConfigured ? "Configured" : "Unconfigured",
            ],
            ["Commentary queue", metrics.aiQueue],
            ["AI failures", metrics.aiFailures],
            [
              "Last AI latency",
              metrics.aiLatencyMs === null ? "–" : metrics.aiLatencyMs + " ms",
            ],
            ["Push queue", metrics.pushQueue],
          ].map(([label, value]) => (
            <div className="record" key={label}>
              <span>{label}</span>
              <b>{value}</b>
            </div>
          ))
        ) : (
          <p>Loading metrics…</p>
        )}
      </section>
      <section className="tile">
        <h3>Simulator controls</h3>
        <p>
          {metrics
            ? metrics.running
              ? "Running"
              : "Paused"
            : "Waiting for status"}
        </p>
        <p>
          A pause lasts at most ten seconds. The simulator resumes
          automatically.
        </p>
        {action ? (
          <>
            <p>Confirm {action === "step" ? "one delivery" : action}?</p>
            <button onClick={() => setAction(undefined)} disabled={pending}>
              Cancel
            </button>
            <button className="primary" onClick={confirm} disabled={pending}>
              Confirm
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => setAction(metrics?.running ? "pause" : "resume")}
              disabled={!metrics}
            >
              {metrics?.running ? "Pause" : "Resume"}
            </button>
            <button
              onClick={() => setAction("step")}
              disabled={!metrics?.running}
            >
              Deliver a ball
            </button>
          </>
        )}
      </section>
    </>
  );
}
