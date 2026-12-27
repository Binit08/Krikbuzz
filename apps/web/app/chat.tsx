import { useEffect, useRef, useState } from "react";
import { Send, Smile, User } from "lucide-react";
import { useLive } from "./live";
import { useSession } from "./session";

type Message = {
  id: number;
  userId: number;
  name: string;
  text: string;
  at: string;
  reactions: Record<string, { count: number; mine: boolean }>;
};

const messageLimit = 250;

export function Fans({
  draft,
  setDraft,
}: {
  draft: string;
  setDraft: (update: (draft: string) => string) => void;
}) {
  const { user, ready, request, gate } = useSession();
  const { status, match } = useLive();
  const [messages, setMessages] = useState<Message[]>([]);
  const [notice, setNotice] = useState("");
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const [picker, togglePicker] = useState(false);
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState<number>();
  const [unread, setUnread] = useState(0);
  const [revision, setRevision] = useState(0);
  const lastMessage = useRef(0);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const path = "/api/matches/demo/chat";

  useEffect(() => {
    const changed = () => setRevision((n) => n + 1);
    window.addEventListener("kb:chat_message", changed);
    return () => window.removeEventListener("kb:chat_message", changed);
  }, []);
  useEffect(() => {
    if (!ready || status !== "Live") return;
    const controller = new AbortController();
    void request<{ messages: Message[] }>(path, { signal: controller.signal })
      .then(({ messages }) => {
        if (controller.signal.aborted) return;
        const last = messages.at(-1)?.id ?? 0;
        const previous = lastMessage.current;
        const nearEnd =
          !log.current ||
          log.current.scrollHeight -
            log.current.scrollTop -
            log.current.clientHeight <
            50;
        if (previous && last > previous && !nearEnd)
          setUnread(
            (count) =>
              count +
              messages.filter(
                (message) =>
                  message.id > previous && message.userId !== user?.id,
              ).length,
          );
        lastMessage.current = Math.max(previous, last);
        setMessages(messages);
        setHistoryUnavailable(false);
        if (nearEnd)
          requestAnimationFrame(() => {
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
          });
      })
      .catch(() => {
        if (!controller.signal.aborted) setHistoryUnavailable(true);
      });
    return () => controller.abort();
    // Delivery updates reconcile missed chat notifications after reconnect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, ready, status, revision, match?.seq]);

  async function send() {
    if (!user) {
      gate("fans");
      return;
    }
    if (!draft.trim() || pending) return;
    setPending(true);
    setNotice("Checking message…");
    try {
      await request(path, {
        method: "POST",
        body: JSON.stringify({ text: draft.trim() }),
      });
      setDraft((current) => (current === draft ? "" : current));
      setNotice("");
      setRevision((value) => value + 1);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not send message.",
      );
    } finally {
      setPending(false);
    }
  }

  async function react(message: Message, emoji: string) {
    if (!user) {
      gate("fans");
      return;
    }
    try {
      await request(path + "/" + message.id + "/reactions", {
        method: "POST",
        body: JSON.stringify({
          emoji,
          selected: !message.reactions[emoji]?.mine,
        }),
      });
      setRevision((value) => value + 1);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not save reaction.",
      );
    }
  }

  async function deleteMessage(message: Message) {
    if (deleting !== undefined || user?.id !== message.userId) return;
    if (!window.confirm("Delete this message for everyone?")) return;
    setDeleting(message.id);
    setNotice("");
    try {
      await request(path + "/" + message.id, { method: "DELETE" });
      setMessages((current) => current.filter(({ id }) => id !== message.id));
      setRevision((value) => value + 1);
      setNotice("Message deleted.");
      input.current?.focus();
    } catch (error) {
      setRevision((value) => value + 1);
      setNotice(
        error instanceof Error ? error.message : "Could not delete message.",
      );
    } finally {
      setDeleting(undefined);
    }
  }

  return (
    <section className="fans" aria-label="Fan chat">
      <div className="fanTitle">
        <h2>Fan Chat</h2>
        {unread > 0 && (
          <button
            onClick={() => {
              setUnread(0);
              if (log.current) log.current.scrollTop = log.current.scrollHeight;
            }}
          >
            {unread} new
          </button>
        )}
        <span>Moderated</span>
      </div>
      <div className="thread" ref={log} role="log" aria-label="Match messages">
        {!messages.length && <p>No messages yet. Start the conversation.</p>}
        {messages.map((message) => (
          <div
            key={message.id}
            className={
              "chatLine" + (message.userId === user?.id ? " outgoing" : "")
            }
          >
            <span className="portrait">
              <User size={22} />
            </span>
            <div>
              <div className="bubble">
                <b>{message.name}</b>
                {message.text}
              </div>
              <div className="metadata">
                {["🔥", "🏏"].map((emoji, index) => (
                  <button
                    key={emoji}
                    aria-label={index ? "Cricket reaction" : "Fire reaction"}
                    aria-pressed={!!message.reactions[emoji]?.mine}
                    disabled={status !== "Live"}
                    onClick={() => react(message, emoji)}
                  >
                    {emoji} {message.reactions[emoji]?.count ?? 0}
                  </button>
                ))}
                <time dateTime={message.at}>
                  {new Date(message.at).toLocaleTimeString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                {message.userId === user?.id && (
                  <button
                    type="button"
                    aria-label="Delete message"
                    disabled={status !== "Live" || deleting !== undefined}
                    onClick={() => void deleteMessage(message)}
                  >
                    {deleting === message.id ? "Deleting…" : "Delete"}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {picker && (
        <div className="emojiMenu">
          {["🔥", "🏏", "👏", "😂", "❤️", "🙌"].map((emoji) => (
            <button
              key={emoji}
              disabled={pending || draft.length + emoji.length > messageLimit}
              onClick={() => {
                setDraft((value) =>
                  value.length + emoji.length <= messageLimit
                    ? value + emoji
                    : value,
                );
                togglePicker(false);
                input.current?.focus();
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      {user ? (
        <form
          className="row"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <button
            type="button"
            aria-label="Choose emoji"
            onClick={() => togglePicker(!picker)}
          >
            <Smile size={20} />
          </button>
          <input
            aria-label="Fan message"
            ref={input}
            value={draft}
            onChange={(event) => {
              const value = event.target.value;
              setDraft(() => value);
            }}
            maxLength={messageLimit}
            placeholder="Keep it respectful…"
            disabled={pending || status !== "Live"}
          />
          <button
            aria-label="Send message"
            disabled={pending || status !== "Live" || !draft.trim()}
          >
            <Send size={20} />
          </button>
        </form>
      ) : (
        <button onClick={() => gate("fans")} disabled={!ready}>
          Sign in to chat
        </button>
      )}
      {historyUnavailable && (
        <p role="status">Chat history is temporarily unavailable.</p>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
