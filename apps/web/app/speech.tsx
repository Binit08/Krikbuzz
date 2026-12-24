import { useCallback, useEffect, useRef, useState } from "react";

export function useSpeech() {
  const [state, setState] = useState("");
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  const cancel = useCallback(() => {
    if (current.current) window.speechSynthesis?.cancel();
    current.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  const stop = useCallback(() => {
    cancel();
    setState("");
  }, [cancel]);

  const play = useCallback((text: string, lang = "en-IN", volume = 1) => {
    if (!window.speechSynthesis) {
      setState("Audio unavailable");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    current.current = utterance;
    utterance.lang = lang;
    const language = lang.toLowerCase().split("-")[0];
    const voices = window.speechSynthesis.getVoices();
    utterance.voice =
      voices.find((voice) => voice.lang.toLowerCase() === lang.toLowerCase()) ??
      voices.find((voice) =>
        voice.lang.toLowerCase().startsWith(language + "-"),
      ) ??
      null;
    utterance.rate = 0.96;
    utterance.volume = Math.min(1, Math.max(0, volume));
    const finish = (next: string) => {
      if (current.current !== utterance) return;
      current.current = null;
      setState(next);
    };
    utterance.onend = () => finish("");
    utterance.onerror = (event) =>
      finish(
        event.error === "canceled" || event.error === "interrupted"
          ? ""
          : "Audio unavailable",
      );
    setState("Playing");
    window.speechSynthesis.speak(utterance);
  }, []);

  function speak(text: string, lang = "en-IN", volume = 1) {
    if (state === "Playing") stop();
    else play(text, lang, volume);
  }
  return { state, speak, play, stop };
}
