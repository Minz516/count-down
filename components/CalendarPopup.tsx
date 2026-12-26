"use client";

import { useEffect, useRef, useState } from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react/ssr";
import { clsx } from "clsx";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useLocale, useT } from "./LocaleProvider";

interface CalendarPopupProps {
  /** "" or yyyy-mm-dd */
  selectedDate: string;
  onSelect: (date: string) => void;
  onClose: () => void;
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
export function CalendarPopup({ selectedDate, onSelect, onClose }: CalendarPopupProps) {
  const t = useT();
  const locale = useLocale();
  const selected = parseSelected(selectedDate);
  const today = new Date();
  const [viewMonth, setViewMonth] = useState(() => selected ?? today);
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose();
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7; // Monday-start offset
  const monthLabel = viewMonth.toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { month: "long", year: "numeric" });

  return (
    <m.div
      ref={containerRef}
      role="dialog"
      aria-modal="false"
      aria-label={t("date.chooseDate")}
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.15 }}
      className="absolute top-full left-0 z-20 popover mt-2 w-[17rem] p-3"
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
    </m.div>
  );
}
