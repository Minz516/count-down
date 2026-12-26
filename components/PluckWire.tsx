"use client";

import { useEffect, useRef } from "react";

const HEIGHT = 160;
const MIDDLE = HEIGHT / 2;
/** How near the pointer has to come to catch the wire, and how far it can pull before the wire slips off. */
const CATCH = 14;
const RELEASE = 56;
const STIFFNESS = 1500;
const DAMPING = 5;

/** A straight wire that can be plucked: crossing it with the pointer pulls it along, then it swings back. */
export function PluckWire() {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    const host = svg?.parentElement;
    if (!svg || !host || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const strands = Array.from(svg.querySelectorAll("path"));
    let at = 0.5;
    let pull = 0;
    let speed = 0;
    let held = false;
    let frame = 0;
    let last = 0;
    let previousY: number | null = null;

    const draw = () => {
      // The control point sits twice as far out as the curve it makes.
      const d = `M0 ${MIDDLE} Q${(at * 1000).toFixed(1)} ${(MIDDLE + pull * 2).toFixed(2)} 1000 ${MIDDLE}`;
      strands.forEach((strand) => strand.setAttribute("d", d));
    };

    const tick = (now: number) => {
      const elapsed = Math.min(0.032, (now - last) / 1000);
      last = now;
      for (let step = 0; step < 4; step++) {
        speed += (-STIFFNESS * pull - DAMPING * speed) * (elapsed / 4);
        pull += speed * (elapsed / 4);
      }
      if (Math.abs(pull) < 0.05 && Math.abs(speed) < 1) {
        pull = speed = 0;
        frame = 0;
      } else {
        frame = requestAnimationFrame(tick);
      }
      draw();
    };

    const letGo = () => {
      if (!held) return;
      held = false;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const onMove = (event: PointerEvent) => {
      const box = svg.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = event.clientY - box.top - MIDDLE;
      const crossed = previousY !== null && Math.sign(previousY) !== Math.sign(y);
      previousY = y;

      if (x <= 0.02 || x >= 0.98) return letGo();
      if (!held && (crossed || Math.abs(y) < CATCH)) {
        held = true;
        cancelAnimationFrame(frame);
      }
      if (!held) return;
      if (Math.abs(y) > RELEASE) return letGo();
      at = x;
      pull = y;
      speed = 0;
      draw();
    };
    const onLeave = () => {
      previousY = null;
      letGo();
    };

    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const d = `M0 ${MIDDLE} Q500 ${MIDDLE} 1000 ${MIDDLE}`;
  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      viewBox={`0 0 1000 ${HEIGHT}`}
      preserveAspectRatio="none"
      className="pluck-wire"
      style={{ height: HEIGHT, marginBlock: -MIDDLE + 7 }}
    >
      {["edge", "body", "shine"].map((strand) => (
        <path key={strand} d={d} data-strand={strand} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
