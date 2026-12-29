"use client";

import { CalendarPlus, ChevronDown, Download, ExternalLink } from "lucide-react";
import { useId, useState } from "react";
import { button, field, size } from "@/components/ui";
import { calendarEntry, googleCalendarUrl, icsPath } from "@/lib/calendar";
import { parseDateKey } from "@/lib/filters";
import type { Opportunity } from "@/lib/types";

/**
 * "Add to calendar", with Google Calendar and an .ics file for Apple Calendar and
 * Outlook. The choices open in place below the button instead of in a floating menu,
 * so nothing is cut off on a small screen. An ongoing role has no date, so the
 * student picks the day they plan to go first.
 */
export function AddToCalendar({ event, today }: { event: Opportunity; today: string }) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState("");
  const id = useId();
  const picked = parseDateKey(day);
  const entry = calendarEntry(event, picked);
  const option = `${button.ghost} h-11 w-full justify-start! px-3`;

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={`${button.ghost} ${size.md} w-full`}
      >
        <CalendarPlus aria-hidden className="size-4" />
        Add to calendar
        <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={id} hidden={!open} className="mt-1 rounded-xl border border-line bg-surface-muted p-1.5">
        {event.kind === "ongoing" && (
          <div className="p-1.5">
            <label htmlFor={`${id}-day`} className="block text-sm font-medium text-ink">
              Which day do you plan to go?
            </label>
            <p id={`${id}-hint`} className="mt-0.5 text-xs leading-relaxed text-muted">
              This role has no set date. Confirm your shift with the organizer.
            </p>
            <input
              id={`${id}-day`}
              type="date"
              value={day}
              min={today}
              aria-describedby={`${id}-hint`}
              onChange={(e) => setDay(e.target.value)}
              className={`${field} mt-2 h-11 min-w-0 px-3 [color-scheme:dark]`}
            />
          </div>
        )}
        {entry && (
          <>
            <a href={googleCalendarUrl(entry)} target="_blank" rel="noopener noreferrer" className={option}>
              <ExternalLink aria-hidden className="size-4" />
              Google Calendar<span className="sr-only"> (opens in a new tab)</span>
            </a>
            <a href={icsPath(event, picked)} rel="nofollow" className={option}>
              <Download aria-hidden className="size-4" />
              Apple / Outlook<span className="sr-only"> (calendar file)</span>
            </a>
          </>
        )}
      </div>
    </div>
  );
}
