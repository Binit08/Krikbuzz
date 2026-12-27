import { tabStorage } from "./storage";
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
  request: <T>(
    path: string,
    init?: RequestInit,
    decode?: (response: Response) => Promise<T>,
  ) => Promise<T>;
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
  decode?: (response: Response) => Promise<T>,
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
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, body?.error || "Request failed.");
  }
  return decode ? decode(response) : response.json();
}

const storageKey = "kb:session";
const destinationKey = "kb:destination";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const token = tabStorage.getItem(storageKey);
    if (!token) {
      setReady(true);
      return;
    }
    let active = true;
    let pending: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let delay = 1000;

    function current() {
      return active && tabStorage.getItem(storageKey) === token;
    }

    async function restore() {
      if (!current() || pending) return;
      clearTimeout(timer);
      if (!navigator.onLine) {
        setReady(true);
        return;
      }
      const controller = new AbortController();
      pending = controller;
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const { user } = await requestJson<{ user: User }>(
          "/api/me",
          { signal: controller.signal },
          token,
        );
        if (current()) {
          setSession({ token, user });
          active = false;
        }
      } catch (error) {
        if (!current()) return;
        if (error instanceof ApiError && error.status === 401) {
          clear();
          active = false;
        } else if (navigator.onLine) {
          timer = setTimeout(restore, delay);
          delay = Math.min(delay * 2, 30000);
        }
      } finally {
        clearTimeout(timeout);
        pending = undefined;
        if (!controller.signal.aborted || active) setReady(true);
      }
    }

    window.addEventListener("online", restore);
    void restore();
    return () => {
      active = false;
      clearTimeout(timer);
      pending?.abort();
      window.removeEventListener("online", restore);
    };
  }, []);

  function clear() {
    tabStorage.removeItem("kb:ask-draft");
    tabStorage.removeItem("kb:prediction-draft");
    tabStorage.removeItem(destinationKey);
    tabStorage.removeItem(storageKey);
    setSession(null);
  }

  function gate(destination: string) {
    if (/^[a-z]+$/.test(destination))
      tabStorage.setItem(destinationKey, destination);
    location.hash = "login";
  }

  async function request<T>(
    path: string,
    init?: RequestInit,
    decode?: (response: Response) => Promise<T>,
  ) {
    try {
      return await requestJson<T>(path, init, session?.token, decode);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        session &&
        tabStorage.getItem(storageKey) === session.token
      ) {
        clear();
        gate(location.hash.slice(1) || "live");
      }
      throw error;
    }
  }

  function signIn(next: Session) {
    tabStorage.setItem(storageKey, next.token);
    setSession(next);
    const destination = tabStorage.getItem(destinationKey);
    tabStorage.removeItem(destinationKey);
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
