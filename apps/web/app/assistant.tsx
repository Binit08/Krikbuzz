import { tabStorage } from "./storage";
import { useState, useEffect, useRef } from "react";
import { Volume2, Mic, ArrowUpRight } from "lucide-react";
import { Links } from "./explore";
import { useSession } from "./session";
import { useLive } from "./live";
import { useSpeech } from "./speech";
const prompts = [
  "What is the required run rate?",
  "Who is the top scorer?",
  "What happened on the last ball?",
];
type Answer = {
  cycle: number;
  answer: string;
  speechToken?: string;
  evidence: { label: string; href: string }[];
};
type Listener = {
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
};
function AskNarration({ answer, speechToken }: Answer) {
  const { request } = useSession();
  const { speak, state, stop } = useSpeech();
  const [clip, setClip] = useState<Blob>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  const player = useRef<HTMLAudioElement>(null);

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    const audio = player.current;
    if (!clip || !audio) return;
    const url = URL.createObjectURL(clip);
    audio.src = url;
    // Native controls also allow playback if autoplay is denied.
    void audio.play().catch(() => {});
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [clip]);

  async function readAloud() {
    if (pending.current) return;
    if (!speechToken) {
      setError("Gemini voice is unavailable.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    stop();
    setLoading(true);
    setError("");
    try {
      const audio = await request(
        "/api/matches/demo/ask/audio",
        {
          method: "POST",
          body: JSON.stringify({ token: speechToken }),
          signal: controller.signal,
        },
        (response) => response.blob(),
      );
      if (!controller.signal.aborted) setClip(audio);
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          error instanceof Error
            ? error.message
            : "Gemini voice is unavailable.",
        );
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <>
      {clip ? (
        <audio
          className="askAudio"
          ref={player}
          controls
          aria-label="Gemini answer audio"
          onError={() => {
            setClip(undefined);
            setError("Gemini audio could not play.");
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => void readAloud()}
          disabled={loading}
        >
          <Volume2 size={18} />{" "}
          {loading ? "Generating Gemini audio…" : "Read aloud"}
        </button>
      )}
      {error && (
        <>
          <p role="status">{error}</p>
          <button type="button" onClick={() => speak(answer)}>
            {state === "Playing" ? "Stop browser voice" : "Use browser voice"}
          </button>
          {state && state !== "Playing" && <small role="status">{state}</small>}
        </>
      )}
    </>
  );
}

export function Ask({
  voice,
  compact = false,
}: {
  voice: boolean;
  compact?: boolean;
}) {
  const { user, gate, request, ready } = useSession();
  const { match, status: connection } = useLive();
  const [response, setResponse] = useState<Answer>();
  const [pending, setPending] = useState(false);
  const [q, edit] = useState(""),
    [question, submit] = useState(""),
    [status, set] = useState("");
  const rec = useRef<Listener | null>(null);
  const askPage = !voice && !compact;
  useEffect(
    () => () => {
      const listener = rec.current;
      rec.current = null;
      listener?.abort();
    },
    [],
  );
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
      const listener = rec.current;
      rec.current = null;
      listener?.abort();
      set("");
      return;
    }
    const r = new Engine();
    rec.current = r;
    r.lang = "en-IN";
    r.onresult = (e) => {
      if (rec.current !== r) return;
      const text = e.results[0]?.[0]?.transcript?.trim();
      if (!text) return set("No speech detected. Try again or type below.");
      edit(text.slice(0, 250));
      set("Check your transcript before asking.");
    };
    r.onerror = (event) => {
      if (rec.current !== r) return;
      set(
        event.error === "no-speech"
          ? "No speech detected. Try again or type below."
          : event.error === "network"
            ? "Voice recognition lost connection. Try again or type below."
            : "Microphone unavailable. Check permission or use text.",
      );
    };
    r.onend = () => {
      if (rec.current !== r) return;
      rec.current = null;
      set((v) =>
        v === "Listening…" ? "No speech detected. Try again or type below." : v,
      );
    };
    set("Listening…");
    try {
      r.start();
    } catch {
      rec.current = null;
      set("Could not start the microphone. Type your question instead.");
    }
  }
  async function ask(value: string) {
    if (!user) {
      tabStorage.setItem("kb:ask-draft", value);
      gate(voice ? "voice" : "ask");
      return;
    }
    if (!value.trim() || pending) return;
    submit(value);
    setPending(true);
    setResponse(undefined);
    set("");
    try {
      setResponse(
        await request<Answer>("/api/matches/demo/ask", {
          method: "POST",
          body: JSON.stringify({ question: value }),
        }),
      );
      tabStorage.removeItem("kb:ask-draft");
    } catch (error) {
      set(error instanceof Error ? error.message : "Answer unavailable.");
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    const draft = tabStorage.getItem("kb:ask-draft");
    if (draft) edit(draft);
  }, []);
  const inn = match?.innings.at(-1);
  function evidenceLink(href: string) {
    if (response?.cycle && match && response.cycle < match.cycle)
      return href.replace(/^#scorecard-/, "#result-" + response.cycle + "-");
    return href;
  }
  return (
    <>
      <section className={compact ? "askCompact" : "tile lilac askCard"}>
        <div className="askCardHeader">
          <small>
            {inn
              ? inn.batting.code +
                " " +
                inn.runs +
                "/" +
                inn.wickets +
                " · " +
                match?.overs +
                " overs"
              : "Ask about this match"}
          </small>
          {askPage && (
            <a className="askVoiceLink" href="#voice">
              Voice assistant <ArrowUpRight size={16} />
            </a>
          )}
        </div>
        {voice && <Mic size={48} />}
        {!compact && (
          <div className="askSuggestions">
            {prompts.map((p) => (
              <button
                key={p}
                disabled={!ready || pending || connection !== "Live"}
                onClick={() => {
                  edit(p);
                  void ask(p);
                }}
              >
                {p}
              </button>
            ))}
          </div>
        )}
        {!compact && (
          <details>
            <summary>More scorecard questions</summary>
            {[
              "What is the current partnership?",
              "How many runs has Virat Kohli scored?",
              "Who has the best bowling economy?",
              "How many boundaries in the last five overs?",
              "Which over was the most expensive?",
              "How many runs came from extras?",
              ...(match?.needed != null && !match.result && match.remaining >= 6
                ? [
                    "What if " +
                      inn?.batting.name +
                      " scores 15 runs in the next over?",
                  ]
                : []),
            ].map((p) => (
              <button
                key={p}
                disabled={!ready || pending || connection !== "Live"}
                onClick={() => {
                  edit(p);
                  void ask(p);
                }}
              >
                {p}
              </button>
            ))}
          </details>
        )}
        {askPage && (
          <section className="askResponseArea" aria-live="polite">
            {question ? (
              <>
                <h3>{question}</h3>
                {pending && <p role="status">Checking scorecard…</p>}
                {status && !pending && <p role="alert">{status}</p>}
                {response && (
                  <>
                    <p>{response.answer}</p>
                    <AskNarration {...response} />
                    {response.evidence.map(({ label, href }) => (
                      <a href={evidenceLink(href)} key={href}>
                        View {label} →
                      </a>
                    ))}
                  </>
                )}
              </>
            ) : (
              <p className="askEmpty">
                Ask about the score, players, or totals from recent overs.
              </p>
            )}
          </section>
        )}
        <form
          className={askPage ? "askFormPage" : undefined}
          onSubmit={(e) => {
            e.preventDefault();
            void ask(q.trim());
          }}
        >
          {askPage ? (
            <div className="askQuestionField">
              <label htmlFor="ask-question">Your question</label>
              <div className="askInputWrap">
                <input
                  id="ask-question"
                  required
                  maxLength={250}
                  value={q}
                  onChange={(e) => edit(e.target.value)}
                  placeholder="Ask about this match"
                />
                <button
                  className="askMic"
                  type="button"
                  aria-label={
                    status === "Listening…"
                      ? "Stop voice input"
                      : "Speak your question"
                  }
                  title={status === "Listening…" ? "Stop" : "Speak"}
                  onClick={listen}
                >
                  <Mic size={18} />
                </button>
              </div>
            </div>
          ) : (
            <>
              <label>
                {voice ? "Editable transcript" : "Your question"}
                <input
                  required
                  maxLength={250}
                  value={q}
                  onChange={(e) => edit(e.target.value)}
                  placeholder="Ask about this match"
                />
              </label>
              <button type="button" onClick={listen}>
                <Mic size={18} />
                {status === "Listening…" ? "Stop" : "Speak"}
              </button>{" "}
            </>
          )}
          <button
            className="primary"
            disabled={!ready || pending || connection !== "Live"}
          >
            {pending
              ? "Checking scorecard…"
              : askPage || user
                ? "Ask"
                : "Sign in to ask"}
          </button>
        </form>
        {askPage && !user && (
          <small className="askAuthNote">
            Demo mode · Sign in to ask questions
          </small>
        )}
        {(!askPage || !question) && <small role="status">{status}</small>}
        {!askPage &&
          (compact ? (
            <div className="journeys">
              <a
                href="#ask"
                onClick={() => {
                  const draft = q.trim();
                  if (draft) tabStorage.setItem("kb:ask-draft", draft);
                  else tabStorage.removeItem("kb:ask-draft");
                }}
              >
                Open Ask <ArrowUpRight size={16} />
              </a>
            </div>
          ) : (
            <Links to={[voice ? "ask" : "voice"]} />
          ))}
      </section>
      {!askPage && question && (
        <section
          className={compact ? "askResponse" : "tile"}
          aria-live="polite"
        >
          <h3>{question}</h3>
          {response && (
            <>
              <p>{response.answer}</p>
              <AskNarration {...response} />
              {response.evidence.map(({ label, href }) => (
                <a href={evidenceLink(href)} key={href}>
                  View {label} →
                </a>
              ))}
            </>
          )}
        </section>
      )}
    </>
  );
}
