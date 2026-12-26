"use client";

import { useSyncExternalStore, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Moon } from "./icons/Moon";
import { Sun } from "./icons/Sun";
import { useT } from "./LocaleProvider";

type Theme = "light" | "dark";

const STORAGE_KEY = "theme";
const CHANGE_EVENT = "themechange";
const LIGHT_QUERY = "(prefers-color-scheme: light)";

/** Explicit choice wins (data-theme on <html>, see the inline script in app/layout.tsx), otherwise the OS preference. */
function getTheme(): Theme {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "light" || explicit === "dark") return explicit;
  return window.matchMedia(LIGHT_QUERY).matches ? "light" : "dark";
}

function subscribe(onChange: () => void) {
  const query = window.matchMedia(LIGHT_QUERY);
  window.addEventListener(CHANGE_EVENT, onChange);
  query.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    query.removeEventListener("change", onChange);
  };
}

/**
 * Opens the new theme as a circle growing from the pressed button. Browsers without view
 * transitions, and people who asked for less motion, simply get the new theme.
 */
function reveal(from: Element, apply: () => void) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm || !document.startViewTransition) {
    apply();
    return;
  }
  const { left, top, width, height } = from.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  document
    .startViewTransition(() => flushSync(apply))
    .ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: "cubic-bezier(0.4, 0, 0.1, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {
      // Skipped (tab hidden, or a second press while it ran): the theme itself is already applied.
    });
}

function useTheme(): [Theme, (event: MouseEvent<HTMLElement>) => void] {
  const theme = useSyncExternalStore(subscribe, getTheme, () => "dark" as Theme);

  function toggle(event: MouseEvent<HTMLElement>) {
    const next: Theme = theme === "dark" ? "light" : "dark";
    reveal(event.currentTarget, () => {
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Storage can be blocked (private window); the choice then lasts for this page view only.
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
    });
  }

  return [theme, toggle];
}

/** Row for the account menu (UserMenu.tsx). */
export function ThemeMenuItem({ onSelect }: { onSelect?: () => void }) {
  const t = useT();
  const [theme, toggle] = useTheme();
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      role="menuitem"
      onClick={(event) => {
        toggle(event);
        onSelect?.();
      }}
      className="menu-item"
    >
      <Icon size={16} />
      {theme === "dark" ? t("theme.light") : t("theme.dark")}
    </button>
  );
}

/** Standalone icon button for signed-out screens (login, signup). */
export function ThemeIconButton() {
  const t = useT();
  const [theme, toggle] = useTheme();
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? t("theme.toLight") : t("theme.toDark")}
      className="icon-button"
    >
      <Icon size={20} />
    </button>
  );
}
