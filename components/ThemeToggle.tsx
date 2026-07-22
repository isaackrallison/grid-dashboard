"use client";

import { useState } from "react";

export function ThemeToggle() {
  // Read the theme the no-flash script already stamped on <html>. Lazy init
  // avoids a setState-in-effect; the server renders the "dark" default.
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof document !== "undefined") {
      return (
        (document.documentElement.getAttribute("data-theme") as "dark" | "light") ??
        "dark"
      );
    }
    return "dark";
  });

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("grid-theme", next);
    } catch {}
  }

  return (
    <button
      onClick={toggle}
      className="rounded-md border px-2 py-1 text-xs transition-colors hover:opacity-80"
      style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
      suppressHydrationWarning
    >
      {theme === "dark" ? "☀ Light" : "☾ Dark"}
    </button>
  );
}
