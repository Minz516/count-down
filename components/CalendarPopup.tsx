"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { CaretLeft } from "./icons/CaretLeft";
import { CaretRight } from "./icons/CaretRight";
import { clsx } from "clsx";
import { useLocale, useT } from "./LocaleProvider";

interface CalendarPopupProps {
  /** "" or yyyy-mm-dd */
  selectedDate: string;
  side: "above" | "below";
  /** The button that opens and closes the calendar; a press on it is left to the button. */
  buttonRef: RefObject<HTMLButtonElement | null>;
  onSelect: (date: string) => void;
  /** `returnFocus` is true when the keyboard closed it. */
  onClose: (returnFocus: boolean) => void;
}

const WEEKDAY_HEADER = {
  en: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
  vi: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"],
} as const;

function parseSelected(selectedDate: string): Date | null {
  if (!selectedDate) return null;
  const d = new Date(`${selectedDate}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toIsoDate(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** Month-grid date picker, one visual step brighter than its surrounding surface
 * since this app uses tonal layering instead of shadows to separate it. */
export function CalendarPopup({ selectedDate, side, buttonRef, onSelect, onClose }: CalendarPopupProps) {
  const t = useT();
  const locale = useLocale();
  const selected = parseSelected(selectedDate);
  const today = new Date();
  const [viewMonth, setViewMonth] = useState(() => selected ?? today);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!containerRef.current?.contains(target) && !buttonRef.current?.contains(target)) onClose(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // One Escape closes one thing: the form around the calendar must not hear this one.
      event.stopPropagation();
      onClose(true);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [onClose, buttonRef]);

  // On a short screen neither side has room; then bring the calendar into view, once it has its full
  // size. Without an opening animation (reduced motion) that is at once.
  useEffect(() => {
    const opening = containerRef.current?.getAnimations() ?? [];
    void Promise.allSettled(opening.map((animation) => animation.finished)).then(() => {
      containerRef.current?.scrollIntoView({ block: "nearest", behavior: opening.length > 0 ? "smooth" : "auto" });
    });
  }, []);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7; // Monday-start offset
  const monthLabel = viewMonth.toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { month: "long", year: "numeric" });

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="false"
      aria-label={t("date.chooseDate")}
      className={clsx(
        "absolute left-0 z-20 popover popover-grow w-[17rem] p-3",
        side === "above" ? "bottom-full mb-2" : "top-full mt-2",
      )}
      // It grows out of the field, whichever side it opens on.
      style={{ transformOrigin: side === "above" ? "bottom left" : "top left" }}
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label={t("date.prevMonth")}
          onClick={() => setViewMonth(new Date(year, month - 1, 1))}
          className="icon-button"
        >
          <CaretLeft aria-hidden="true" size={16} />
        </button>
        <span className="font-display text-base font-semibold text-on-surface first-letter:uppercase">
          {monthLabel}
        </span>
        <button
          type="button"
          aria-label={t("date.nextMonth")}
          onClick={() => setViewMonth(new Date(year, month + 1, 1))}
          className="icon-button"
        >
          <CaretRight aria-hidden="true" size={16} />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1">
        {WEEKDAY_HEADER[locale].map((label) => (
          <span
            key={label}
            className="flex size-8 items-center justify-center font-body text-xs text-text-muted"
          >
            {label}
          </span>
        ))}

        {Array.from({ length: leadingBlanks }, (_, i) => (
          <span key={`blank-${i}`} aria-hidden />
        ))}

        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const iso = toIsoDate(year, month, day);
          const isToday =
            today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
          const isSelected = selectedDate === iso;

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelect(iso)}
              className={clsx(
                "size-8 rounded-full font-body text-sm transition-colors",
                "focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2",
                isSelected
                  ? "bg-primary-container text-on-primary-container"
                  : "text-on-surface hover:bg-surface-elevated",
                isToday && !isSelected && "border border-primary/50",
              )}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
