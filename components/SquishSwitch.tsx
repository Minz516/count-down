"use client";

/*
 * Adapted from SquishSwitch, React Bits (https://github.com/DavidHDev/react-bits).
 * MIT + Commons Clause, Copyright (c) 2026 David Haz. Full text in THIRD_PARTY_NOTICES.md.
 * Changes: colours from the theme tokens, one size, controlled only, label on the left edge of a row.
 */
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import {
  animateValue,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import * as m from "motion/react-m";

interface SquishSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

interface Grip {
  pointer: number;
  offset: number;
  startX: number;
  slop: number;
  moved: boolean;
  before: boolean;
}

const WIDTH = 52;
const INSET = 4;
const THUMB = 20;
const OFF = INSET;
const ON = WIDTH - INSET - THUMB;
const MAX_STRETCH = 0.4;

const stretchAt = (velocity: number) => 1 + Math.min(MAX_STRETCH, Math.abs(velocity) / 600);

/** On/off setting whose thumb stretches with speed, like a drop of the same metal. Click, drag or press Space. */
export function SquishSwitch({ checked, onChange, children }: SquishSwitchProps) {
  const id = useId();
  const reduce = useReducedMotion();
  const trackRef = useRef<HTMLSpanElement>(null);
  const grip = useRef<Grip | null>(null);
  const skipClick = useRef(false);
  const [dragging, setDragging] = useState(false);

  const x = useMotionValue(checked ? ON : OFF);
  const flow = useSpring(useVelocity(x), { stiffness: 320, damping: 40, mass: 0.6 });
  const scaleX = useTransform(flow, (velocity) => (reduce ? 1 : stretchAt(velocity)));
  const scaleY = useTransform(flow, (velocity) => (reduce ? 1 : 1 / stretchAt(velocity)));

  useEffect(() => {
    if (dragging) return;
    const target = checked ? ON : OFF;
    if (reduce) {
      x.jump(target);
      return;
    }
    // Not `animate`: that one brings the engine for elements and sequences too, about 8 KB per page group.
    const controls = animateValue({
      keyframes: [x.get(), target],
      velocity: x.getVelocity(),
      type: "spring",
      stiffness: 320,
      damping: 27,
      mass: 0.9,
      onUpdate: (value: number) => x.set(value),
    });
    return () => controls.stop();
  }, [checked, dragging, reduce, x]);

  const localX = (clientX: number) => clientX - (trackRef.current?.getBoundingClientRect().left ?? 0);

  function handleDown(event: PointerEvent<HTMLButtonElement>) {
    if (grip.current || event.button !== 0) return;
    grip.current = {
      pointer: event.pointerId,
      offset: localX(event.clientX) - x.get(),
      startX: event.clientX,
      slop: event.pointerType === "touch" ? 8 : 4,
      moved: false,
      before: checked,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleMove(event: PointerEvent<HTMLButtonElement>) {
    const held = grip.current;
    if (!held || held.pointer !== event.pointerId) return;
    if (!held.moved && Math.abs(event.clientX - held.startX) > held.slop) {
      held.moved = true;
      setDragging(true);
    }
    if (!held.moved) return;
    const next = Math.min(ON, Math.max(OFF, localX(event.clientX) - held.offset));
    x.set(next);
    const isOn = next > (ON + OFF) / 2;
    if (isOn !== checked) onChange(isOn);
  }

  function handleUp(event: PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const held = grip.current;
    if (!held || held.pointer !== event.pointerId) return;
    grip.current = null;
    setDragging(false);
    if (cancelled && checked !== held.before) onChange(held.before);
    // A drag already set the value; the click that follows it must not flip it back.
    skipClick.current = held.moved;
  }

  return (
    <div className="flex min-h-11 items-center justify-between gap-4 sm:min-h-10">
      <label htmlFor={id} className="cursor-pointer font-body text-base text-on-surface select-none">
        {children}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={(event) => handleUp(event, false)}
        onPointerCancel={(event) => handleUp(event, true)}
        onClick={() => {
          if (skipClick.current) {
            skipClick.current = false;
            return;
          }
          onChange(!checked);
        }}
        className="switch"
      >
        <span ref={trackRef} className="switch-track" style={{ width: WIDTH }}>
          <m.span
            aria-hidden="true"
            className="switch-thumb"
            style={{ x, scaleX, scaleY, width: THUMB, height: THUMB, top: INSET }}
          />
        </span>
      </button>
    </div>
  );
}
