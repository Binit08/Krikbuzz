import { useState, useEffect, useRef } from "react";
import { Volume2, Mic } from "lucide-react";
import { Links } from "./explore";
import { useSpeech } from "./speech";
const prompts = [
  "How fast must India score?",
  "Who is the top scorer?",
  "What happened at 16.4?",
];
const tips = [
  "India need 38 off 20. Required rate = 38 × 6 / 20 = 11.40.",
  "Aarav Rao leads with 67 not out off 42 balls.",
  "Rao hit Cole for six over long-on.",
];
type Listener = {
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
};
export function Ask({ voice }: { voice: boolean }) {
  const [q, edit] = useState(""),
    [question, submit] = useState(""),
    [status, set] = useState("");
  const rec = useRef<Listener | null>(null);
  const { speak, state } = useSpeech();
  useEffect(() => () => rec.current?.abort(), []);
  function listen() {
    const w = window as Window & {
      SpeechRecognition?: new () => Listener;
      webkitSpeechRecognition?: new () => Listener;
    };
    const Engine = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Engine) {
      set("Voice input unavailable. Type your question below.");
      return;
    }
    if (status === "Listening…") {
      rec.current?.abort();
      set("");
      return;
    }
    const r = new Engine();
    rec.current = r;
    r.lang = "en-IN";
    r.onresult = (e) => {
      edit(e.results[0][0].transcript);
      set("Check your transcript before asking.");
    };
    r.onerror = () =>
      set("Microphone unavailable. Check permission or use text.");
    r.onend = () => set((v) => (v === "Listening…" ? "" : v));
    set("Listening…");
    r.start();
  }
  const index = prompts.findIndex(
    (p) =>
      p.toLowerCase().replace("?", "") ===
      question.toLowerCase().replace(/[?.]/g, ""),
  );
  const answer =
    tips[index] ||
    "That answer isn’t available in this demo. Try one of the suggested questions.";
  return (
    <>
      <section className="tile lilac">
        <small>IND 148/3 · 16.4 overs · Sample answers</small>
        {voice && <Mic size={48} />}
        {prompts.map((p) => (
          <button
            key={p}
            onClick={() => {
              edit(p);
              submit(p);
            }}
          >
            {p}
          </button>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(q.trim());
          }}
        >
          <label>
            {voice ? "Editable transcript" : "Your question"}
            <input
              required
              value={q}
              onChange={(e) => edit(e.target.value)}
              placeholder="Ask about this match"
            />
          </label>
          <button type="button" onClick={listen}>
            <Mic size={18} />
            {status === "Listening…" ? "Stop" : "Speak"}
          </button>{" "}
          <button className="primary">Ask</button>
        </form>
        <small role="status">{status}</small>
        <Links to={[voice ? "ask" : "voice"]} />
      </section>
      <section className="tile" aria-live="polite">
        <h3>{question || "Match context"}</h3>
        <p>
          {question ? answer : "Australia 185/6 · India need 38 from 20 balls."}
        </p>
        {question && index >= 0 && (
          <button onClick={() => speak(answer)}>
            <Volume2 size={18} />
            {state || "Read aloud"}
          </button>
        )}
        <a href={index === 2 ? "#rewind" : "#scorecard"}>
          View {index === 2 ? "delivery 16.4" : "scorecard"} →
        </a>
      </section>
    </>
  );
}
