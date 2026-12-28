import { useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";

type Theme = "dark" | "light";

// index.html sets data-theme before the first paint (same storage key), so the page never flashes the wrong theme.
const STORAGE_KEY = "lienzoshop.theme";

/** `compact` shows only the icon. */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );
  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = next === "light" ? "Cambiar a modo claro" : "Cambiar a modo oscuro";

  const apply = () => {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be blocked; the theme still applies to this visit.
    }
    setTheme(next);
  };

  /** Reveals the new theme in a circle that grows from the icon. */
  const toggle = (e: MouseEvent<HTMLButtonElement>) => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reducedMotion) {
      apply();
      return;
    }
    const box = e.currentTarget.querySelector("svg")!.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    // flushSync: the browser captures the page right after this callback, so React must have rendered by then.
    const transition = document.startViewTransition(() => flushSync(apply));
    transition.ready
      .then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 550, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" },
        ),
      )
      .catch(() => {
        // Skipped (e.g. a second quick click): the theme is already applied.
      });
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 font-semibold transition-colors hover:bg-fondo ${compact ? "" : "w-full"}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {next === "light" ? (
          <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4" />
        ) : (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
        )}
      </svg>
      {!compact && (next === "light" ? "Modo claro" : "Modo oscuro")}
    </button>
  );
}
