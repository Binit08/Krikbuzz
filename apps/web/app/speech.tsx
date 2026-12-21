import { useState, useEffect } from "react";
export function useSpeech() {
  const [state, set] = useState("");
  useEffect(() => () => speechSynthesisStop(), []);
  function speechSynthesisStop() {
    window.speechSynthesis?.cancel();
  }
  function speak(text: string, lang = "en-IN", volume = 1) {
    if (!window.speechSynthesis) {
      set("Audio unavailable");
      return;
    }
    if (state === "Playing") {
      speechSynthesisStop();
      set("");
      return;
    }
    speechSynthesisStop();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.volume = volume;
    utterance.onend = () => set("");
    utterance.onerror = () => set("Playback ended or unavailable");
    set("Playing");
    window.speechSynthesis.speak(utterance);
  }
  return { state, speak };
}
