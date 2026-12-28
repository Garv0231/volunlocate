import type { NextRequest } from "next/server";
import { calendarEntry, canAddToCalendar, icsFile } from "@/lib/calendar";
import { getEventById } from "@/lib/events";
import { parseDateKey } from "@/lib/filters";

// A listing's calendar file, for "Add to calendar" > Apple / Outlook. It's a real URL
// rather than a file made in the browser because iPhones open a text/calendar page
// straight in Calendar's "add event" sheet, and in-app browsers block generated files.
// An ongoing role needs ?day=YYYY-MM-DD, the day the student picked.
export async function GET(request: NextRequest, ctx: RouteContext<"/events/[id]/calendar.ics">) {
  const day = parseDateKey(request.nextUrl.searchParams.get("day") ?? "");
  const event = getEventById((await ctx.params).id);
  const now = new Date();
  const entry = event && canAddToCalendar(event, now) ? calendarEntry(event, day) : null;
  // Files aren't search results.
  const headers = { "X-Robots-Tag": "noindex" };
  if (!entry) return new Response("No calendar event for this listing.", { status: 404, headers });
  return new Response(icsFile(entry, now), {
    headers: {
      ...headers,
      "Content-Type": "text/calendar; charset=utf-8",
      // "inline" lets phones open it in the calendar app; computers download it under this name.
      "Content-Disposition": `inline; filename="${event!.id.replace(/[^\w-]/g, "")}.ics"`,
    },
  });
}
