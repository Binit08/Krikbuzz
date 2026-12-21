import { useState, useEffect } from "react";
import { Bell, Activity, WifiOff } from "lucide-react";
import { usePref, Links } from "./explore";
import { Scorecard } from "./screens";
export function Alerts() {
  const [permission, set] = useState(""),
    [active, toggle] = usePref("alerts", "off");
  useEffect(
    () =>
      set("Notification" in window ? Notification.permission : "unsupported"),
    [],
  );
  async function enable() {
    if (active === "on") {
      toggle("off");
      return;
    }
    if (!("Notification" in window)) return;
    const p = await Notification.requestPermission();
    set(p);
    if (p === "granted") toggle("on");
  }
  return (
    <>
      <section className="tile green">
        <Bell />
        <h2>Wicket alerts</h2>
        <p>
          Browser preference only. Live push delivery needs a connected match
          server.
        </p>
        <button
          onClick={enable}
          disabled={permission === "unsupported" || permission === "denied"}
        >
          {active === "on" ? "Disable alerts" : "Allow alerts"}
        </button>
        <small>
          Permission · {permission}
          {permission === "denied" ? " · Check site settings" : ""}
        </small>
      </section>
      <section className="tile">
        <h3>Match inbox</h3>
        <small>Sample notification</small>
        <p>11.1 · Yadav bowled by Cole. India 93/3.</p>
        <a href="#scorecard">View wickets →</a>
      </section>
    </>
  );
}
export function Offline() {
  const [state, set] = useState("Checking connection…");
  useEffect(() => {
    function check() {
      set(
        navigator.onLine
          ? "Online · Offline view preview"
          : "Offline · Showing saved data",
      );
    }
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);
  return (
    <section className="snapshot">
      <div className="tile peach">
        <WifiOff />
        <h3>{state}</h3>
        <p>Sample snapshot at 16.4 overs · IND 148/3</p>
        <a href="#rewind">Review last four balls →</a>
      </div>
      <Scorecard stats={false} />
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
