import { useEffect, useState } from "react";
import { useLive } from "./live";
import { Trophy } from "lucide-react";
import { Links, type View, titles } from "./explore";
import { requestJson, useSession, type User } from "./session";

export function Account({ view }: { view: View }) {
  const { user, ready, signIn, signOut, request } = useSession();
  const { match } = useLive();
  const [stats, setStats] = useState<{
    userId: number;
    rank: number | null;
    points: number;
    settled: number;
    correct: number;
  }>();
  const [show, toggle] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const signup = view === "signup";
  const judgeLogin = view === "judge-login";
  const demoJudgeEmail = "judge@krikbuzz.invalid";
  const demoJudgePassword = "KrikbuzzJudge2026";

  const userId = user?.id;
  useEffect(() => {
    if (view !== "me" || !userId) return;
    const controller = new AbortController();
    void request<{ stats: Omit<NonNullable<typeof stats>, "userId"> }>(
      "/api/me/stats",
      { signal: controller.signal },
    )
      .then(({ stats }) => {
        if (!controller.signal.aborted) setStats({ ...stats, userId });
      })
      .catch(() => {});
    return () => controller.abort();
    // Refresh after possible settlements.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, userId, match?.seq]);
  if (view === "me")
    return (
      <>
        <section className="tile green">
          <small>Fan profile</small>
          <h2>{ready ? user?.name || "Guest fan" : "Loading profile…"}</h2>
          {error && <p role="alert">{error}</p>}
          {user ? (
            <>
              <p>{user.email}</p>
              {stats && stats.userId === user.id && (
                <div className="numbers">
                  <strong>
                    {stats.rank === null ? "–" : "#" + stats.rank}
                    <small>Rank</small>
                  </strong>
                  <strong>
                    {stats.points}
                    <small>Points</small>
                  </strong>
                  <strong>
                    {stats.settled
                      ? Math.round((100 * stats.correct) / stats.settled) + "%"
                      : "–"}
                    <small>Accuracy</small>
                  </strong>
                </div>
              )}
              <button
                disabled={pending}
                onClick={async () => {
                  setPending(true);
                  setError("");
                  try {
                    await signOut();
                  } catch (error) {
                    setError(
                      error instanceof Error
                        ? error.message
                        : "Could not log out.",
                    );
                  } finally {
                    setPending(false);
                  }
                }}
              >
                Log out
              </button>
            </>
          ) : (
            ready && <Links to={["login", "signup"]} />
          )}
        </section>
        <section className="tile">
          <h3>Your activity</h3>
          <Links
            to={[
              ...(user ? (["picks", "achievements"] as const) : []),
              "leaderboard",
              "history",
              "settings",
              "notifications",
              "offline",
              "judge-login",
              ...(user?.role === "admin" ? (["admin"] as const) : []),
            ]}
          />
        </section>
      </>
    );

  return (
    <>
      <form
        className="tile"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = Object.fromEntries(new FormData(event.currentTarget));
          setPending(true);
          setError("");
          try {
            const session = await requestJson<{ token: string; user: User }>(
              "/api/auth/" + (judgeLogin ? "login" : view),
              {
                method: "POST",
                body: JSON.stringify(data),
              },
            );
            if (judgeLogin && session.user.role !== "admin")
              throw new Error(
                "This account does not have administrator access.",
              );
            signIn(session);
            if (judgeLogin) location.hash = "admin";
          } catch (error) {
            setError(
              error instanceof Error ? error.message : "Could not sign in.",
            );
          } finally {
            setPending(false);
          }
        }}
      >
        {judgeLogin && (
          <div className="tile peach">
            <strong>Public demo judge login</strong>
            <p>Anyone can use this account to control the simulated match.</p>
            <p>
              <b>Email:</b> <code>{demoJudgeEmail}</code>
            </p>
            <p>
              <b>Password:</b> <code>{demoJudgePassword}</code>
            </p>
          </div>
        )}
        {signup && (
          <label>
            Display name
            <input
              name="name"
              autoComplete="nickname"
              required
              maxLength={35}
            />
          </label>
        )}
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
          />
        </label>
        <label>
          Password
          <input
            name="password"
            required
            autoComplete={signup ? "new-password" : "current-password"}
            type={show ? "text" : "password"}
            minLength={8}
            maxLength={128}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={show}
            onChange={() => toggle(!show)}
          />{" "}
          Show password
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={pending}>
          {pending ? "Please wait…" : titles[view]}
        </button>
        {judgeLogin ? (
          <a href="#login">Fan login</a>
        ) : (
          <a href={signup ? "#login" : "#signup"}>
            {signup
              ? "Already registered? Log in"
              : "New fan? Create an account"}
          </a>
        )}
      </form>
      <section className="tile green">
        <Trophy size={44} />
        <h2>Follow every over</h2>
        <p>
          Sign in to make predictions, chat with fans, and ask about the match.
        </p>
        <a href="#live">Continue as guest →</a>
      </section>
    </>
  );
}
