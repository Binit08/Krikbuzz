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
      void navigator.serviceWorker
        .getRegistration()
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
      const value = await Notification.requestPermission();
      setPermission(value);
      if (value !== "granted") return;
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
            ? "This browser does not support push alerts."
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
export function Admin() {
  const [running, set] = useState(true),
    [confirm, show] = useState(false);
  return (
    <>
      <section className="tile green">
        <Activity />
        <small>Read-only sample metrics</small>
        <h2>System health</h2>
        {[
          "Fans|108",
          "API nodes|2",
          "Delivery p95|142 ms",
          "Redis|Available",
          "AI queue|2 jobs",
          "Replay requests|14",
        ].map((x) => (
          <div className="record" key={x}>
            <span>{x.split("|")[0]}</span>
            <b>{x.split("|")[1]}</b>
          </div>
        ))}
      </section>
      <section className="tile">
        <h3>Simulator controls</h3>
        <p>
          Access denied for live controls. This sandbox only changes the preview
          below.
        </p>
        <h2>{running ? "Running" : "Paused"}</h2>
        {confirm ? (
          <>
            <p>Apply this change to the preview?</p>
            <button onClick={() => show(false)}>Cancel</button>{" "}
            <button
              className="primary"
              onClick={() => {
                set(!running);
                show(false);
              }}
            >
              Confirm
            </button>
          </>
        ) : (
          <button onClick={() => show(true)}>
            {running ? "Pause" : "Resume"} preview
          </button>
        )}
        <Links to={["me"]} />
      </section>
    </>
  );
}
