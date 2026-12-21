import { Play, Square, Radio } from "lucide-react";
import { Links, View, usePref } from "./explore";
import { useSpeech } from "./speech";
const lines = [
  "Rao hits a six over long-on! India need 38 off 20 balls.",
  "राव ने लॉन्ग ऑन पर छक्का लगाया। भारत को बीस गेंदों में अड़तीस रन चाहिए।",
  "लॉन्ग ऑन पर सिक्स! इंडिया को बीस बॉल में अड़तीस रन चाहिए।",
];
export function AudioPage({ view }: { view: View }) {
  const [language, change] = usePref("language", "0"),
    [vol, volume] = usePref("volume", "80");
  const { speak, state } = useSpeech();
  const rewind = view === "rewind",
    settings = view === "settings";
  const text = rewind
    ? "Four balls missed. Rao added 12 runs, including a four and a six."
    : lines[+language];
  return (
    <>
      <section className={"tile " + (rewind ? "peach" : "lilac")}>
        {rewind ? (
          <>
            <small>Sample reconnect · 16.1–16.4</small>
            <h2>4 balls missed</h2>
            <strong>12 runs · 0 wickets</strong>
          </>
        ) : (
          <>
            <Radio size={36} />
            <h2>{settings ? "Audio preferences" : "India vs Australia"}</h2>
            <label>
              Commentary language
              <select value={language} onChange={(e) => change(e.target.value)}>
                {["English", "Hindi", "Hinglish"].map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Volume · {vol}%
              <input
                type="range"
                value={vol}
                onChange={(e) => volume(e.target.value)}
              />
            </label>
          </>
        )}
        <p>{text}</p>
        <button
          className="primary"
          onClick={() =>
            speak(
              text,
              rewind || language === "0" ? "en-IN" : "hi-IN",
              +vol / 100,
            )
          }
        >
          {state === "Playing" ? <Square /> : <Play />}
          {state === "Playing"
            ? "Stop"
            : rewind
              ? "Listen to recap"
              : "Play commentary"}
        </button>
        <small>{state || "Browser speech · Sample audio"}</small>
      </section>
      <section className="tile">
        <h3>Over 17</h3>
        {[
          "2 runs",
          "Four through cover",
          "Defended · no run",
          "Six over long-on",
        ].map((x, i) => (
          <div className="record" key={x}>
            <b>16.{i + 1}</b>
            {x}
          </div>
        ))}
        <a href="#live">Return to live →</a>
        <Links
          to={(
            ["radio", "rewind", "settings", "notifications"] as View[]
          ).filter((v) => v !== view)}
        />
      </section>
    </>
  );
}
