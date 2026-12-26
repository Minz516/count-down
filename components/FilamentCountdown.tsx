"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { countdownParts, type CountdownPart, type Unit } from "@/lib/countdownParts";
import type { DigitBox, FilamentRenderer } from "@/lib/filament/renderer";
import { temperature } from "@/lib/heat";
import type { Countdown } from "@/lib/useCountdown";
import { useT } from "./LocaleProvider";

const UNIT_LABEL: Record<Unit, "hero.days" | "hero.hours" | "hero.minutes" | "hero.seconds"> = {
  days: "hero.days",
  hours: "hero.hours",
  minutes: "hero.minutes",
  seconds: "hero.seconds",
};

/** A digit cell is this much taller than the numeral's centre line, to leave room for the wire's thickness. */
const CELL_RATIO = 1.22;

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function readAccent(element: Element): [number, number, number] {
  const [r, g, b] = getComputedStyle(element).color.match(/[\d.]+/g)?.map(Number) ?? [150, 215, 230];
  return [r / 255, g / 255, b / 255];
}

/**
 * The live countdown as metal wire (lib/filament/renderer.ts). The digits are ordinary text in the
 * layout: they decide where each wire goes, and they stay visible when WebGL2 is missing or fails.
 *
 * The canvas fills the nearest positioned ancestor, so the glow and the pointer light can reach
 * past the digits. Text colour of this component = colour of the heat (see [data-heat] in globals.css).
 */
export function FilamentCountdown({
  countdown,
  oneRow = false,
  className,
}: {
  countdown: Countdown | null;
  /** Phones: all units small on one line instead of a large first unit, where something else matters more. */
  oneRow?: boolean;
  className?: string;
}) {
  const t = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<FilamentRenderer | null>(null);
  /** "loading" and "wire" hide the text digits, "plain" shows them (no WebGL2, or the context was lost). */
  const [state, setState] = useState<"loading" | "wire" | "plain">("loading");

  const parts = countdown ? countdownParts(countdown) : null;
  const secondsLeft = countdown
    ? countdown.days * 86400 + countdown.hours * 3600 + countdown.minutes * 60 + countdown.seconds
    : null;

  const sync = useCallback(() => {
    const renderer = rendererRef.current;
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!renderer || !root || !canvas) return;

    const frame = canvas.getBoundingClientRect();
    renderer.resize(frame.width, frame.height, window.devicePixelRatio);

    const digits: number[] = [];
    const boxes: DigitBox[] = [];
    for (const cell of Array.from(root.querySelectorAll<HTMLElement>("[data-digit]")).reverse()) {
      const rect = cell.getBoundingClientRect();
      const height = rect.height / CELL_RATIO;
      digits.push(Number(cell.dataset.digit));
      boxes.push({
        x: rect.left - frame.left + (rect.width - height * 0.6) / 2,
        y: rect.top - frame.top + (rect.height - height) / 2,
        height,
      });
    }
    if (digits.length === 0) return;

    renderer.setLook({
      accent: readAccent(root),
      temperature: Number(root.dataset.temperature ?? 0),
      onLight: getComputedStyle(document.documentElement).colorScheme === "light",
    });
    renderer.show(digits, boxes);
  }, []);

  const hasStarted = countdown !== null;
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!hasStarted || !canvas || !host) return;

    let cancelled = false;
    let renderer: FilamentRenderer | null = null;
    const cleanups: (() => void)[] = [];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void import("@/lib/filament/renderer")
      .then(({ FilamentRenderer }) => {
        if (cancelled) return;
        renderer = new FilamentRenderer(canvas, still);
        rendererRef.current = renderer;
        const active = renderer;

        const onMove = (event: PointerEvent) => {
          const frame = canvas.getBoundingClientRect();
          active.movePointer(event.clientX - frame.left, event.clientY - frame.top);
        };
        const onLeave = () => active.leavePointer();
        const onLost = (event: Event) => {
          event.preventDefault();
          active.stop();
          setState("plain");
        };
        host.addEventListener("pointermove", onMove, { passive: true });
        host.addEventListener("pointerleave", onLeave);
        canvas.addEventListener("webglcontextlost", onLost);
        window.addEventListener("themechange", sync);

        const sizes = new ResizeObserver(sync);
        sizes.observe(host);

        // Draw only while someone can see it.
        let onScreen = true;
        const update = () => (onScreen && !document.hidden ? active.start() : active.stop());
        const visibility = new IntersectionObserver(([entry]) => {
          onScreen = entry.isIntersecting;
          update();
        });
        visibility.observe(host);
        document.addEventListener("visibilitychange", update);

        cleanups.push(() => {
          host.removeEventListener("pointermove", onMove);
          host.removeEventListener("pointerleave", onLeave);
          canvas.removeEventListener("webglcontextlost", onLost);
          window.removeEventListener("themechange", sync);
          document.removeEventListener("visibilitychange", update);
          sizes.disconnect();
          visibility.disconnect();
        });

        sync();
        update();
        setState("wire");
      })
      .catch((error: unknown) => {
        // The wire is an extra: the text digits take over.
        console.warn("FilamentCountdown: showing plain digits", error);
        if (!cancelled) setState("plain");
      });

    return () => {
      cancelled = true;
      cleanups.forEach((cleanup) => cleanup());
      renderer?.destroy();
      rendererRef.current = null;
    };
  }, [hasStarted, sync]);

  // Every tick can change digits, and a unit running out changes the layout as well.
  useIsomorphicLayoutEffect(sync);

  const spoken = parts
    ? [parts.lead, ...parts.rest].map(({ unit, digits }) => `${Number(digits.join(""))} ${t(UNIT_LABEL[unit])}`).join(", ")
    : "";

  return (
    <div
      ref={rootRef}
      data-state={state}
      data-one-row={oneRow || undefined}
      data-temperature={secondsLeft === null ? 0 : temperature(secondsLeft).toFixed(3)}
      className={clsx("filament", className)}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" />
      <p role="timer" className="sr-only">{spoken}</p>
      <div aria-hidden="true" className="filament-stage">
        <div className="filament-units" data-digits={parts ? Math.min(parts.lead.digits.length, 4) : undefined}>
          {parts ? (
            <>
              <Part part={parts.lead} lead />
              {parts.rest.length > 0 && (
                <div className="flex items-end gap-[2.4cqi]">
                  {parts.rest.map((part) => (
                    <Part key={part.unit} part={part} />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="filament-lead" />
          )}
        </div>
      </div>
    </div>
  );
}

function Part({ part, lead = false }: { part: CountdownPart; lead?: boolean }) {
  const t = useT();
  return (
    <div className={lead ? "filament-lead" : "filament-rest"}>
      <div className="flex">
        {part.digits.map((digit, index) => (
          // Counted from the right, so 10 -> 9 drops the left cell instead of renaming both.
          <span key={part.digits.length - index} data-digit={digit} className="filament-cell">
            {digit}
          </span>
        ))}
      </div>
      <span className="filament-unit">{t(UNIT_LABEL[part.unit])}</span>
    </div>
  );
}
