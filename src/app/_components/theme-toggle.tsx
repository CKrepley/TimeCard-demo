"use client";

import { useEffect, useState } from "react";

type Pref = "system" | "light" | "dark" | "design";

const OPTIONS: { value: Pref; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "design", label: "Design" },
];

function apply(pref: Pref) {
  const resolved =
    pref === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : pref;
  document.documentElement.dataset.theme = resolved;
}

export function ThemeToggle() {
  const [pref, setPref] = useState<Pref>("system");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("tc-theme") as Pref | null;
      if (saved && OPTIONS.some((o) => o.value === saved)) setPref(saved);
    } catch {}
  }, []);

  // Follow OS changes while in system mode.
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => apply("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [pref]);

  const choose = (next: Pref) => {
    setPref(next);
    apply(next);
    try {
      localStorage.setItem("tc-theme", next);
    } catch {}
  };

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="flex rounded-xl border border-line bg-surface-2 p-1"
    >
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={pref === o.value}
          onClick={() => choose(o.value)}
          className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${
            pref === o.value
              ? "bg-accent text-accent-fg"
              : "text-muted hover:text-fg"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
