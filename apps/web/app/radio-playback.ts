import { useCallback, useEffect, useRef, useState } from "react";
import { requestJson } from "./session";
import type { Ball } from "./live";
import { spokenCommentary } from "../shared/commentary.mjs";

export function radioCaption(ball: Ball, language: string) {
  return spokenCommentary(
    ball,
    ["en", "hi", "hinglish"][Number(language)] ?? "en",
  );
}

export function useRadioPlayback(volume: number, enabled = true) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const canStream = useRef(false);
  const version = useRef(0);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [clip, setClip] = useState<
    "buffering" | "playing" | "unavailable" | ""
  >("");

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
  }, [cancelClip]);

  const play = useCallback(
    (ball: Ball, language: string) => {
      stop();
      if (!canStream.current || !navigator.onLine) {
        setClip("unavailable");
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
        setClip("unavailable");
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
    [cancelClip, stop, volume],
  );

  return {
    play,
    stop,
    active: clip === "buffering" || clip === "playing",
    failed: clip === "unavailable",
    label:
      clip === "buffering"
        ? "Buffering audio clip…"
        : clip === "playing"
          ? "Streaming commentary"
          : clip === "unavailable"
            ? "Gemini voice unavailable"
            : "",
  };
}
