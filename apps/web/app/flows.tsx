import { View, titles } from "./explore";
import { Account } from "./account";
import { Rankings } from "./rankings";
import { AudioPage } from "./audio";
import { Ask } from "./assistant";
import { Results } from "./results";
import { Analysis } from "./analysis";
import { Admin, Offline, Alerts } from "./operations";

function Screen({ view }: { view: View }) {
  switch (view) {
    case "signup":
    case "login":
    case "me":
      return <Account view={view} />;
    case "judge-login":
      return <Account view={view} />;
    case "picks":
    case "leaderboard":
    case "achievements":
      return <Rankings view={view} />;
    case "radio":
    case "settings":
    case "rewind":
      return <AudioPage view={view} />;
    case "voice":
    case "ask":
      return <Ask voice={view === "voice"} />;
    case "history":
    case "summary":
    case "results":
      return <Results view={view} />;
    case "wheel":
    case "analytics":
    case "scenario":
      return <Analysis view={view} />;
    case "notifications":
      return <Alerts />;
    case "offline":
      return <Offline />;
    case "admin":
      return <Admin />;
  }
}
export function Flow({ view }: { view: View }) {
  return (
    <main tabIndex={-1} className="flow" data-view={view}>
      <div className="flowTitle">
        <small>India vs Australia · Demo</small>
        <h1>{titles[view]}</h1>
      </div>
      <div className="spread">
        <Screen key={view} view={view} />
      </div>
      <details>
        <summary>Explore all screens</summary>
        <div className="journeys">
          {Object.entries(titles).map(([key, title]) => (
            <a href={"#" + key} key={key}>
              {title}
            </a>
          ))}
        </div>
      </details>
    </main>
  );
}
