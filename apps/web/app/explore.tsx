import { preferences } from "./storage";
import { useState, useEffect } from "react";
import { ArrowUpRight } from "lucide-react";
export const titles = {
  me: "My profile",
  login: "Log in",
  "judge-login": "Admin Login",
  signup: "Create account",
  settings: "Settings",
  achievements: "Achievements",
  leaderboard: "Leaderboard",
  picks: "My predictions",
  ask: "Ask the match",
  voice: "Voice assistant",
  radio: "Krikbuzz Radio",
  rewind: "Match rewind",
  history: "Match history",
  results: "Match result",
  summary: "Innings summary",
  analytics: "Match analytics",
  scenario: "What if?",
  wheel: "Wagon wheel",
  notifications: "Notifications",
  offline: "Offline scorecard",
  admin: "Admin diagnostics",
};
export type View = keyof typeof titles;
export function Links({
  to,
  labels,
}: {
  to: View[];
  labels?: Partial<Record<View, string>>;
}) {
  return (
    <div className="journeys">
      {to.map((key) => (
        <a key={key} href={"#" + key}>
          {labels?.[key] ?? titles[key]} <ArrowUpRight size={16} />
        </a>
      ))}
    </div>
  );
}
export function usePref(key: string, initial: string, enabled = true) {
  const [v, set] = useState(initial);
  useEffect(() => {
    if (enabled) set(preferences.getItem("kb:" + key) ?? initial);
  }, [key, initial, enabled]);
  return [
    v,
    (value: string) => {
      preferences.setItem("kb:" + key, value);
      set(value);
    },
  ] as const;
}
