import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type User = {
  id: number;
  name: string;
  email: string;
  role: "fan" | "admin";
};
type Session = { token: string; user: User };
type SessionContext = {
  user: User | null;
  ready: boolean;
  signIn: (session: Session) => void;
  signOut: () => Promise<void>;
  gate: (destination: string) => void;
  request: <T>(path: string, init?: RequestInit) => Promise<T>;
};
const Context = createContext<SessionContext | null>(null);

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", "Bearer " + token);
  const response = await fetch(path, {
    ...init,
    headers,
    cache: "no-store",
    mode: "same-origin",
    redirect: "error",
  });
  const body = await response.json();
  if (!response.ok)
    throw new ApiError(response.status, body.error || "Request failed.");
  return body;
}

const storageKey = "kb:session";
const destinationKey = "kb:destination";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const token = sessionStorage.getItem(storageKey);
    if (!token) {
      setReady(true);
      return;
    }
    requestJson<{ user: User }>("/api/me", { signal: controller.signal }, token)
      .then(({ user }) => {
        if (
          !controller.signal.aborted &&
          sessionStorage.getItem(storageKey) === token
        )
          setSession({ token, user });
      })
      .catch((error) => {
        if (
          error instanceof ApiError &&
          error.status === 401 &&
          sessionStorage.getItem(storageKey) === token
        )
          clear();
      })
      .finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    return () => controller.abort();
  }, []);

  function clear() {
    sessionStorage.removeItem("kb:ask-draft");
    sessionStorage.removeItem("kb:prediction-draft");
    sessionStorage.removeItem(destinationKey);
    sessionStorage.removeItem(storageKey);
    setSession(null);
  }

  function gate(destination: string) {
    if (/^[a-z]+$/.test(destination))
      sessionStorage.setItem(destinationKey, destination);
    location.hash = "login";
  }

  async function request<T>(path: string, init?: RequestInit) {
    try {
      return await requestJson<T>(path, init, session?.token);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        session &&
        sessionStorage.getItem(storageKey) === session.token
      ) {
        clear();
        gate(location.hash.slice(1) || "live");
      }
      throw error;
    }
  }

  function signIn(next: Session) {
    sessionStorage.setItem(storageKey, next.token);
    setSession(next);
    const destination = sessionStorage.getItem(destinationKey);
    sessionStorage.removeItem(destinationKey);
    location.hash =
      destination && /^[a-z]+$/.test(destination) ? destination : "me";
  }

  async function signOut() {
    clear();
    if (!session) return;
    try {
      await requestJson(
        "/api/auth/logout",
        { method: "POST", signal: AbortSignal.timeout(8000), keepalive: true },
        session.token,
      );
    } catch {
      throw new Error(
        "Signed out on this device. Server sign-out could not be confirmed.",
      );
    }
  }

  return (
    <Context.Provider
      value={{
        user: session?.user ?? null,
        ready,
        signIn,
        signOut,
        gate,
        request,
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useSession() {
  const session = useContext(Context);
  if (!session) throw new Error("Session provider is missing");
  return session;
}
