import { useEffect, useRef, useState } from "react";
import { Play, Square, Radio } from "lucide-react";
import { Links, type View, usePref } from "./explore";
import { type Ball, ballMark, useLive } from "./live";
import { requestJson } from "./session";
import { radioCaption, useRadioPlayback } from "./radio-playback";
import { useSpeech } from "./speech";

type Replay = {
  deliveries: number;
  runs: number;
  wickets: number;
  fours: number;
  sixes: number;
  balls: Ball[];
};

export function AudioPage({ view }: { view: View }) {
  const [language, changeLanguage] = usePref("language", "0");
  const [volume, changeVolume] = usePref("volume", "80");
  const [playing, setPlaying] = useState(false);
  const [replay, setReplay] = useState<Replay>();
  const [notice, setNotice] = useState("");
  const { match, balls, missed, status } = useLive();
  const { speak, state } = useSpeech();
  const rewind = view === "rewind";
  const settings = view === "settings";
  const { play, stop, active, label } = useRadioPlayback(
    Number(volume) / 100,
    !rewind,
  );
  const lastSpoken = useRef(0);
  const latest = balls.at(-1);
  const text = rewind
    ? replay
      ? replay.deliveries +
        " deliveries missed. " +
        replay.runs +
        " runs, " +
        replay.wickets +
        " wickets, " +
        replay.fours +
        " fours and " +
        replay.sixes +
        " sixes."
      : ""
    : latest
      ? radioCaption(latest, language)
      : "";
  const from = missed?.from;
  const to = missed?.to;

  useEffect(() => {
    if (!rewind || from === undefined || to === undefined) return;
    const controller = new AbortController();
    void requestJson<Replay>(
      "/api/matches/demo/rewind?since=" + from + "&through=" + to,
      { signal: controller.signal },
    )
      .then((value) => {
        if (!controller.signal.aborted) {
          setReplay(value);
          setNotice("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setNotice("Rewind is temporarily unavailable.");
      });
    return () => controller.abort();
  }, [rewind, from, to, status]);

  useEffect(() => {
    if (!playing || !latest || active || lastSpoken.current === latest.seq)
      return;
    lastSpoken.current = latest.seq;
    play(latest, language);
  }, [playing, latest, language, active, play]);

  function toggle() {
    if (rewind) {
      speak(text, "en-IN", Number(volume) / 100);
    } else if (playing || active) {
      setPlaying(false);
      lastSpoken.current = 0;
      stop();
    } else if (latest) {
      lastSpoken.current = latest.seq;
      play(latest, language);
      if (!settings) setPlaying(true);
    }
  }

  return (
    <>
      <section className={"tile " + (rewind ? "peach" : "lilac")}>
        {rewind ? (
          <>
            <h2>{replay ? "Back up to speed" : "Match rewind"}</h2>
            <p>
              {notice ||
                (replay
                  ? text
                  : missed
                    ? "Loading missed deliveries…"
                    : "No missed deliveries in this session.")}
            </p>
          </>
        ) : (
          <>
            <Radio size={36} />
            <h2>{settings ? "Audio preferences" : "India vs Australia"}</h2>
            <label>
              Commentary language
              <select
                value={language}
                onChange={(event) => changeLanguage(event.target.value)}
              >
                {["English", "Hindi", "Hinglish"].map((label, index) => (
                  <option key={label} value={index}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Volume · {volume}%
              <input
                type="range"
                value={volume}
                onChange={(event) => changeVolume(event.target.value)}
              />
            </label>
            <p>{text || "Waiting for the first delivery."}</p>
          </>
        )}
        <button className="primary" onClick={toggle} disabled={!text}>
          {playing || active || state === "Playing" ? <Square /> : <Play />}
          {playing || active || state === "Playing"
            ? "Stop"
            : rewind
              ? "Listen to recap"
              : "Play commentary"}
        </button>
        <small role="status">
          {(rewind ? state : label) ||
            (rewind
              ? "Browser narration"
              : playing
                ? "Listening for the next ball"
                : "Browser speech")}
        </small>
      </section>
      <section className="tile">
        <h3>{rewind ? "Missed deliveries" : "Latest deliveries"}</h3>
        {(rewind
          ? (replay?.balls ?? [])
          : balls.filter((ball) => ball.cycle === match?.cycle).slice(-6)
        ).map((ball) => (
          <div className="record" key={ball.seq}>
            <a href={"#ball-" + ball.seq}>{ball.delivery}</a>
            <b>{ballMark(ball)}</b>
            {ball.commentary}
          </div>
        ))}
        <a href="#live">Return to live →</a>
        <Links
          to={(
            ["radio", "rewind", "settings", "notifications"] as View[]
          ).filter((item) => item !== view)}
        />
      </section>
    </>
  );
}
