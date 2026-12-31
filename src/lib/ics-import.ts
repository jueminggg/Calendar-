import ICAL from "ical.js";
import { DateTime } from "luxon";

export type ImportedEvent = {
  title: string;
  description?: string;
  location?: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
};

export type IcsParseResult = { events: ImportedEvent[]; skippedRecurring: number };

/**
 * A named TZID is resolved through the browser's own zone data rather than the
 * file's VTIMEZONE block, which many exporters leave out. A time with no zone,
 * or one we don't recognise, is taken as local, which is what the spec means
 * by a floating time.
 */
function toDate(time: ICAL.Time, tzid: string | undefined): Date {
  if (!time.isDate && time.zone === ICAL.Timezone.utcTimezone) return time.toJSDate();
  const { year, month, day, hour, minute, second } = time;
  if (!time.isDate && tzid) {
    const zoned = DateTime.fromObject({ year, month, day, hour, minute, second }, { zone: tzid });
    if (zoned.isValid) return zoned.toJSDate();
  }
  return time.isDate ? new Date(year, month - 1, day) : new Date(year, month - 1, day, hour, minute, second);
}

/** Runs in the browser, so all-day and floating times land on the viewer's own dates. */
export function parseIcsFile(text: string): IcsParseResult {
  const calendar = new ICAL.Component(ICAL.parse(text));
  const events: ImportedEvent[] = [];
  let skippedRecurring = 0;

  for (const vevent of calendar.getAllSubcomponents("vevent")) {
    const event = new ICAL.Event(vevent);
    if (!event.startDate || vevent.getFirstPropertyValue("status") === "CANCELLED") continue;
    // Importing only the first occurrence would look like a success while
    // quietly missing the rest, so these are counted and reported instead.
    if (event.isRecurring() || event.isRecurrenceException()) {
      skippedRecurring++;
      continue;
    }

    const allDay = event.startDate.isDate;
    const startTzid = vevent.getFirstProperty("dtstart")?.getFirstParameter("tzid");
    const endTzid = vevent.getFirstProperty("dtend")?.getFirstParameter("tzid") ?? startTzid;
    const startAt = toDate(event.startDate, startTzid);
    let endAt = toDate(event.endDate, endTzid);
    if (allDay) {
      // An .ics all-day end is the day after the last one; this app stores the
      // last day itself, so keeping it as-is would draw an extra day.
      endAt.setDate(endAt.getDate() - 1);
    }
    if (endAt < startAt) endAt = startAt;

    events.push({
      title: event.summary?.trim() || "Untitled event",
      description: event.description || undefined,
      location: event.location || undefined,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      allDay,
    });
  }

  events.sort((a, b) => a.startAt.localeCompare(b.startAt));
  return { events, skippedRecurring };
}
