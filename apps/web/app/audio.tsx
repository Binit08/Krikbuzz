import { useCallback, useEffect, useRef, useState } from "react";
import { Play, Square, Radio } from "lucide-react";
import { Links, type View, usePref } from "./explore";
import { type Ball, ballMark, useLive } from "./live";
import { requestJson } from "./session";
import { radioCaption, useRadioPlayback } from "./radio-playback";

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
  const [rewindState, setRewindState] = useState("");
  const rewindAudio = useRef<HTMLAudioElement | null>(null);
  const rewindVersion = useRef(0);
  const { match, balls, missed, status } = useLive();
  const rewind = view === "rewind";
  const settings = view === "settings";
  const { play, stop, active, failed, label } = useRadioPlayback(
    Number(volume) / 100,
    !rewind,
  );
  const lastSpoken = useRef(0);
  const latest = balls.at(-1);
  const text = rewind
    ? replay?.deliveries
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
  const rewindActive =
    rewindState === "Buffering Gemini voice…" || rewindState === "Playing";

  const stopRewind = useCallback(() => {
    rewindVersion.current++;
    const player = rewindAudio.current;
    if (player) {
      player.onplaying = player.onended = player.onerror = null;
      player.pause();
      player.removeAttribute("src");
      player.load();
    }
    setRewindState("");
  }, []);

  useEffect(() => {
    if (!rewind) stopRewind();
  }, [rewind, stopRewind]);

  useEffect(
    () => () => {
      const player = rewindAudio.current;
      if (player) {
        player.onplaying = player.onended = player.onerror = null;
        player.pause();
        player.removeAttribute("src");
        player.load();
      }
    },
    [],
  );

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
    if (failed) setPlaying(false);
  }, [failed]);

  useEffect(() => {
    if (
      !playing ||
      !latest ||
      active ||
      failed ||
      lastSpoken.current === latest.seq
    )
      return;
    lastSpoken.current = latest.seq;
    play(latest, language);
  }, [playing, latest, language, active, failed, play]);

  function toggle() {
    if (rewind) {
      if (rewindActive) {
        stopRewind();
        return;
      }
      if (!text || from === undefined || to === undefined) return;
      stop();
      const player = (rewindAudio.current ??= new Audio());
      const run = ++rewindVersion.current;
      const lang = ["en", "hi", "hinglish"][Number(language)] ?? "en";
      const unavailable = () => {
        if (run === rewindVersion.current)
          setRewindState("Gemini voice unavailable");
      };
      player.volume = Number(volume) / 100;
      player.src =
        "/api/matches/demo/radio/rewind?since=" +
        from +
        "&through=" +
        to +
        "&lang=" +
        lang;
      player.onplaying = () => {
        if (run === rewindVersion.current) setRewindState("Playing");
      };
      player.onended = () => {
        if (run === rewindVersion.current) setRewindState("");
      };
      player.onerror = unavailable;
      setRewindState("Buffering Gemini voice…");
      void player.play().catch(unavailable);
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
            <h2>{replay?.deliveries ? "Back up to speed" : "Match rewind"}</h2>
            <p>
              {notice ||
                (replay
                  ? text || "No missed deliveries in this session."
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
          {playing || active || rewindActive ? <Square /> : <Play />}
          {playing || active || rewindActive
            ? "Stop"
            : rewind
              ? "Listen to recap"
              : "Play commentary"}
        </button>
        <small role="status">
          {(rewind ? rewindState : label) ||
            (rewind
              ? text
                ? "Gemini voice"
                : "Gemini voice plays when a recap is available"
              : playing
                ? "Listening for the next ball"
                : "Radio ready")}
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
            {radioCaption(ball, language)}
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
