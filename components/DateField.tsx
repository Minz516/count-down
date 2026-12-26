"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CalendarBlank } from "@phosphor-icons/react/ssr";
import { clsx } from "clsx";
import { CalendarPopup } from "./CalendarPopup";
import { useT } from "./LocaleProvider";

interface DateFieldProps {
  /** "" or yyyy-mm-dd */
  value: string;
  onChange: (value: string) => void;
}

interface DateParts {
  day: string;
  month: string;
  year: string;
}

function splitValue(value: string): DateParts {
  if (!value) return { day: "", month: "", year: "" };
  const [year, month, day] = value.split("-");
  return { day: day ?? "", month: month ?? "", year: year ?? "" };
}

/** Rejects e.g. 31/02 by round-tripping through Date and checking the parts survived. */
function composeIfValid({ day, month, year }: DateParts): string {
  if (day.length !== 2 || month.length !== 2 || year.length !== 4) return "";

  const dayNum = Number(day);
  const monthNum = Number(month);
  const yearNum = Number(year);
  const d = new Date(yearNum, monthNum - 1, dayNum);

  const isReal = d.getFullYear() === yearNum && d.getMonth() === monthNum - 1 && d.getDate() === dayNum;
  return isReal ? `${year}-${month}-${day}` : "";
}

/**
 * For the form's submit handler: something is typed in the date field, but it is not a real date
 * (31/02, or only half a date). The field reports "" then, exactly as when it is empty.
 */
export function hasInvalidDate(form: HTMLFormElement, value: string): boolean {
  const typed = new FormData(form);
  return !value && ["day", "month", "year"].some((part) => Boolean(typed.get(part)));
}

/** Room the calendar needs in its tallest month (six weeks), with its margin. */
const CALENDAR_HEIGHT = 368;

const segmentClass =
  "bg-transparent text-center font-body text-base text-on-surface placeholder:text-text-muted focus:outline-none";

/** Two ways to set a deadline date: type dd/mm/yyyy directly, or open the calendar. */
export function DateField({ value, onChange }: DateFieldProps) {
  const t = useT();
  const [parts, setParts] = useState<DateParts>(() => splitValue(value));
  const [calendar, setCalendar] = useState<"closed" | "below" | "above">("closed");
  const open = calendar !== "closed";
  const lastEmitted = useRef(value);
  const dayRef = useRef<HTMLInputElement>(null);
  const monthRef = useRef<HTMLInputElement>(null);
  const yearRef = useRef<HTMLInputElement>(null);
  const calendarButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (value !== lastEmitted.current) {
      setParts(splitValue(value));
      lastEmitted.current = value;
    }
  }, [value]);

  function update(next: DateParts) {
    setParts(next);
    const composed = composeIfValid(next);
    lastEmitted.current = composed;
    onChange(composed);
  }

  function handleSelect(iso: string) {
    lastEmitted.current = iso;
    setParts(splitValue(iso));
    onChange(iso);
    closeCalendar(true);
  }

  /** Opens towards the side with room: on a phone the field is near the lower edge of the screen. */
  function toggleCalendar() {
    const field = calendarButtonRef.current?.getBoundingClientRect();
    if (open || !field) {
      setCalendar("closed");
      return;
    }
    const fitsBelow = window.innerHeight - field.bottom >= CALENDAR_HEIGHT;
    setCalendar(!fitsBelow && field.top >= CALENDAR_HEIGHT ? "above" : "below");
  }

  function closeCalendar(returnFocus: boolean) {
    setCalendar("closed");
    if (returnFocus) calendarButtonRef.current?.focus();
  }

  function backspaceToPrevious(event: KeyboardEvent<HTMLInputElement>, previous: HTMLInputElement | null) {
    if (event.key === "Backspace" && event.currentTarget.value === "") {
      previous?.focus();
      previous?.select();
    }
  }

  return (
    <div className="relative">
      <div className="field flex w-full items-center gap-1">
        <input
          ref={dayRef}
          name="day"
          autoComplete="off"
          value={parts.day}
          onChange={(event) => {
            const day = event.target.value.replace(/\D/g, "").slice(0, 2);
            update({ ...parts, day });
            if (day.length === 2) monthRef.current?.focus();
          }}
          onBlur={(event) => {
            // Read the live DOM value, not `parts.day` - if this blur was triggered by the
            // auto-advance `.focus()` call above, it fires synchronously before React has
            // committed that same keystroke's state update, so the closed-over `parts` is
            // one keystroke stale.
            const raw = event.target.value;
            if (!raw) return;
            const day = String(Math.min(31, Math.max(1, Number(raw)))).padStart(2, "0");
            update({ ...parts, day });
          }}
          inputMode="numeric"
          placeholder="dd"
          aria-label={t("date.day")}
          maxLength={2}
          className={clsx(segmentClass, "min-w-0 flex-1")}
        />
        <span aria-hidden className="text-text-muted">
          /
        </span>
        <input
          ref={monthRef}
          name="month"
          autoComplete="off"
          value={parts.month}
          onChange={(event) => {
            const month = event.target.value.replace(/\D/g, "").slice(0, 2);
            update({ ...parts, month });
            if (month.length === 2) yearRef.current?.focus();
          }}
          onKeyDown={(event) => backspaceToPrevious(event, dayRef.current)}
          onBlur={(event) => {
            const raw = event.target.value;
            if (!raw) return;
            const month = String(Math.min(12, Math.max(1, Number(raw)))).padStart(2, "0");
            update({ ...parts, month });
          }}
          inputMode="numeric"
          placeholder="mm"
          aria-label={t("date.month")}
          maxLength={2}
          className={clsx(segmentClass, "min-w-0 flex-1")}
        />
        <span aria-hidden className="text-text-muted">
          /
        </span>
        <input
          ref={yearRef}
          name="year"
          autoComplete="off"
          value={parts.year}
          onChange={(event) => {
            const year = event.target.value.replace(/\D/g, "").slice(0, 4);
            update({ ...parts, year });
          }}
          onKeyDown={(event) => backspaceToPrevious(event, monthRef.current)}
          inputMode="numeric"
          placeholder="yyyy"
          aria-label={t("date.year")}
          maxLength={4}
          className={clsx(segmentClass, "min-w-0 flex-[1.6]")}
        />

        <button
          ref={calendarButtonRef}
          type="button"
          aria-label={t("date.openCalendar")}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={toggleCalendar}
          className="icon-button -my-3 -mr-3 shrink-0"
        >
          <CalendarBlank aria-hidden="true" size={18} />
        </button>
      </div>

      {/* Plain conditional, not AnimatePresence - nested inside EventForm's own
          AnimatePresence, an exit animation here got stuck (opacity:0 but never
          unmounted). The opening animation is plain CSS (`.popover-grow`), so only the exit fade
          is sacrificed. */}
      {open && (
        <CalendarPopup
          selectedDate={value}
          side={calendar === "above" ? "above" : "below"}
          buttonRef={calendarButtonRef}
          onSelect={handleSelect}
          onClose={closeCalendar}
        />
      )}
    </div>
  );
}
