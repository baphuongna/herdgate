"use client";

// Gallery-local theme switch: sets `data-theme` on <html>, the attribute tokens.css keys its light block on.
// The app's real theme control (settings) is a later ticket; this one only exists to look at /base in both.
import { useEffect, useState } from "react";

type Theme = "dark" | "light";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    setTheme(document.documentElement.dataset["theme"] === "light" ? "light" : "dark");
  }, []);

  const choose = (next: Theme): void => {
    document.documentElement.dataset["theme"] = next;
    setTheme(next);
  };

  return (
    <div role="group" aria-label="Theme" className="flex gap-1 rounded-md border border-line p-0.5 text-sm">
      {(["dark", "light"] as const).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={theme === name}
          onClick={() => choose(name)}
          className="rounded-sm px-2 py-0.5 text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-focus aria-pressed:bg-subtle aria-pressed:text-ink"
        >
          {name}
        </button>
      ))}
    </div>
  );
}
