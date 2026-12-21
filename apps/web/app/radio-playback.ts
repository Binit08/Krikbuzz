import { useCallback, useEffect, useRef, useState } from "react";
import { requestJson } from "./session";
import type { Ball } from "./live";
import { useSpeech } from "./speech";

export function radioCaption(ball: Ball, language: string) {
  if (language === "0") return ball.commentary;
  if (language === "1") {
    const event = ball.wicket
      ? "विकेट।"
      : ball.runs
        ? ball.runs + " रन।"
        : "कोई रन नहीं।";
    return ball.bowler + " की गेंद, " + ball.batsman + " के लिए। " + event;
  }
  return (
    ball.bowler +
    " ki ball, " +
    ball.batsman +
    " ke liye. " +
    (ball.wicket ? "Wicket." : ball.runs ? ball.runs + " runs." : "Dot ball.")
  );
}

export function useRadioPlayback(volume: number, enabled = true) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const canStream = useRef(false);
  const version = useRef(0);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [clip, setClip] = useState<"buffering" | "playing" | "">("");
  const { play: speak, stop: stopSpeech, state: speech } = useSpeech();

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void requestJson<{ streaming: boolean }>("/api/matches/demo/radio", {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) canStream.current = value.streaming;
      })
      .catch(() => {});
    return () => controller.abort();
  }, [enabled]);

  const cancelClip = useCallback(() => {
    version.current++;
    clearTimeout(timeout.current);
    const player = audio.current;
    if (player) {
      player.onplaying = player.onended = player.onerror = null;
      player.pause();
      player.removeAttribute("src");
      player.load();
    }
  }, []);
  useEffect(() => cancelClip, [cancelClip]);
  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume]);

  const stop = useCallback(() => {
    cancelClip();
    setClip("");
    stopSpeech();
  }, [cancelClip, stopSpeech]);

  const play = useCallback(
    (ball: Ball, language: string) => {
      stop();
      const fallback = () =>
        speak(
          radioCaption(ball, language),
          language === "1" ? "hi-IN" : "en-IN",
          volume,
        );
      if (!canStream.current || !navigator.onLine) {
        fallback();
        return;
      }
      const player = (audio.current ??= new Audio());
      const run = version.current;
      const lang = ["en", "hi", "hinglish"][Number(language)] ?? "en";
      player.volume = volume;
      player.src = "/api/matches/demo/radio/" + ball.seq + "?lang=" + lang;
      const fail = () => {
        if (run !== version.current) return;
        cancelClip();
        setClip("");
        fallback();
      };
      player.onplaying = () => {
        if (run !== version.current) return;
        clearTimeout(timeout.current);
        timeout.current = setTimeout(fail, 18000);
        setClip("playing");
      };
      player.onended = () => {
        if (run !== version.current) return;
        clearTimeout(timeout.current);
        setClip("");
      };
      player.onerror = fail;
      setClip("buffering");
      timeout.current = setTimeout(fail, 10500);
      void player.play().catch(fail);
    },
    [cancelClip, speak, stop, volume],
  );

  return {
    play,
    stop,
    active: !!clip || speech === "Playing",
    label:
      clip === "buffering"
        ? "Buffering audio clip…"
        : clip === "playing"
          ? "Streaming commentary"
          : speech === "Playing"
            ? "Browser narration"
            : speech,
  };
}
