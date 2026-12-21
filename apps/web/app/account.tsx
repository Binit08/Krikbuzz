import { useState } from "react";
import { Trophy } from "lucide-react";
import { Links, View, usePref, titles } from "./explore";
export function Account({ view }: { view: View }) {
  const [name, save] = usePref("name", "");
  const [show, toggle] = useState(false);
  const signup = view === "signup";
  if (view === "me")
    return (
      <>
        <section className="tile green">
          <small>Fan profile · Local demo</small>
          <h2>{name || "Guest fan"}</h2>
          <div className="numbers">
            <strong>
              #3<small>Rank</small>
            </strong>
            <strong>
              23<small>Points</small>
            </strong>
            <strong>
              50%<small>Correct</small>
            </strong>
          </div>
          {name ? (
            <button onClick={() => save("")}>Log out</button>
          ) : (
            <Links to={["login", "signup"]} />
          )}
        </section>
        <section className="tile">
          <h3>Your activity</h3>
          <Links
            to={[
              "picks",
              "achievements",
              "leaderboard",
              "history",
              "settings",
              "notifications",
              "offline",
              "admin",
            ]}
          />
        </section>
      </>
    );
  return (
    <>
      <form
        className="tile"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          save(
            signup
              ? String(form.get("name")).trim()
              : String(form.get("email")).split("@")[0],
          );
          location.hash = "me";
        }}
      >
        <small>Form preview · Use sample details only</small>
        {signup && (
          <label>
            Display name
            <input name="name" pattern=".*\S.*" required maxLength={35} />
          </label>
        )}
        <label>
          Email
          <input
            name="email"
            type="email"
            placeholder="fan@example.com"
            required
          />
        </label>
        <label>
          Password
          <input
            required
            autoComplete="new-password"
            type={show ? "text" : "password"}
            minLength={8}
            placeholder="8 or more characters"
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={show}
            onChange={() => toggle(!show)}
          />{" "}
          Show password
        </label>
        <button className="primary">{titles[view]} · Demo</button>
        <a href={signup ? "#login" : "#signup"}>
          {signup ? "Already registered? Log in" : "New fan? Create an account"}
        </a>
      </form>
      <section className="tile green">
        <Trophy size={44} />
        <h2>Follow every over</h2>
        <p>
          Only your display name is saved on this device. This preview does not
          verify credentials or create a server account.
        </p>
        <a href="#live">Continue as guest →</a>
      </section>
    </>
  );
}
