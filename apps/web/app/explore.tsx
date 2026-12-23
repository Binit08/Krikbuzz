import { useState, useEffect } from "react";
import { ArrowUpRight } from "lucide-react";
export const titles = {
  me: "My profile",
  login: "Log in",
  "judge-login": "Admin Portal",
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
export function usePref(key: string, initial: string) {
  const [v, set] = useState(initial);
  useEffect(() => {
    set(localStorage.getItem("kb:" + key) ?? initial);
  }, [key]);
  return [
    v,
    (value: string) => {
      localStorage.setItem("kb:" + key, value);
      set(value);
    },
  ] as const;
}
