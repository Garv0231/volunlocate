// Real Meals by Grace calendars, for regression tests. Only the facts the parser
// reads are transcribed (each entry's title as shown, including its date, and its
// status); the markup is rebuilt from the page's structure with made-up keys and
// times, so no other page content is copied.
// Source: https://mealsbygrace.org/Calendar.aspx, fetched once per date by hand
// under the robots.txt exception in src/data/source-checks.ts.

/** "past": the deadline has passed and the calendar shows no status. */
export type EntryState = "past" | "register" | "full" | "register+sponsor";

const REGISTER =
  '<a style="color:#0070c0" class="ae1" href="NewRegister.aspx?evtkey=1"><div style="border:2px solid #0070c0;padding:5px;">Register to Serve</div></a>';
const SPONSOR =
  '<br /><a style="color:#0070c0;" href="Calendar.aspx?evtkey=1"><div style="border:2px solid #0070c0;padding:5px;">Signup to Sponsor</div></a>';
const FULL = '<ul class="ulcal"><li><b>FULL</b></li></ul>';
const TIME = '<div style="margin-left:10px;"><small>1:00 pm - 2:30 pm</small></div>';

/** One calendar entry, in the markup the live page uses for past and upcoming shifts. */
export function entry(title: string, state: EntryState, status?: string): string {
  if (state === "past") {
    return `<div class="divent">${title}${TIME}<div style="margin-left:10px"><small></small></div></div></div>`;
  }
  const shown = status ?? (state === "full" ? FULL : state === "register" ? REGISTER : REGISTER + SPONSOR);
  return `<div class="divent"><div style="color:DarkGreen;font-weight:bold;">${title}${TIME}</div><div style="margin-left:10px"><small><div style="color:DarkGreen;font-weight:bold;">${shown}</small></div></div></div>`;
}

export function calendarPage(entries: [string, EntryState][]): string {
  const cells = entries.map(([title, state]) => `<td style="vertical-align:top">${entry(title, state)}</td>`).join("");
  return `<html><body><table class="calendar" border="1"><tr>${cells}</tr></table></body></html>`;
}

/** The calendar as fetched on 2026-11-08 at 22:05 UTC (5:05 PM Eastern). */
export const NOVEMBER_2026: [string, EntryState][] = [
  ["Volunteer @ Grace Restored Thrift Store 11/01/26", "past"],
  ["Sunday Service - Kids in the Kitchen - 11/01/2026", "past"],
  ["Amazon Sort Day PM 11/02/2026", "past"],
  ["Stock Pantry 11/03/2026", "past"],
  ["Pantry Service AM 11/04/2026", "past"],
  ["Pantry Service PM 11/04/2026", "past"],
  ["Thursday Meal Delivery Pantry 11/05/2026", "past"],
  ["Amazon Sort Day PM 11/06/2026", "past"],
  ["Volunteer @ Grace Restored Thrift Store 11/07/26", "past"],
  ["Volunteer @ Grace Restored Thrift Store 11/08/26", "past"],
  ["Sunday Service - 11/08/2026", "past"],
  ["Amazon Sort Day PM 11/09/2026", "full"],
  ["Stock Pantry 11/10/2026", "full"],
  ["Pantry Service AM 11/11/2026", "full"],
  ["Pantry Service PM 11/11/2026", "full"],
  ["Thursday Meal Delivery Pantry 11/12/2026", "register"],
  ["Amazon Sort Day PM 11/13/2026", "full"],
  ["Monthly Meal Home Delivery 11/14/2026", "full"],
  ["Volunteer @ Grace Restored Thrift Store 11/14/26", "full"],
  ["Volunteer @ Grace Restored Thrift Store 11/15/26", "full"],
  ["Sunday Service - 11/15/2026", "register"],
  ["Amazon Sort Day PM 11/16/2026", "full"],
  ["Stock Pantry 11/17/2026", "full"],
  ["Pantry Service AM 11/18/2026", "full"],
  ["Pantry Service PM 11/18/2026", "full"],
  ["Thursday Meal Delivery Pantry 11/19/2026", "register"],
  ["GW 5k Packet Handout @ Big Peach Cumming 11/20/26", "full"],
  ["Amazon Sort Day PM 11/20/2026", "full"],
  ["GW 5k Packet Handout @ Big Peach Cumming 11/21/26", "full"],
  ["GW 5k Packet Handout @ Big Peach Dawson11/21/26", "full"],
  ["Volunteer @ Grace Restored Thrift Store 11/21/26", "full"],
  ["GW 5k Packet Handout @ Big Peach Cumming 11/22/26", "full"],
  ["GW 5k Packet Handout @ Big Peach Dawson 11/22/26", "full"],
  ["Volunteer @ Grace Restored Thrift Store 11/22/26", "full"],
  ["Sunday Service - 11/22/2026", "register+sponsor"],
  ["Amazon Sort Day PM 11/23/2026", "full"],
  ["Stock Pantry 11/24/2026", "full"],
  ["Pantry Service AM 11/25/2026", "full"],
  ["Pantry Service PM 11/25/2026", "full"],
  ["Gobble Wobble 5k Volunteer @ Halycyon 2026/11/26", "full"],
  ["Amazon Sort Day PM 11/27/2026", "full"],
  ["Volunteer @ Grace Restored Thrift Store 11/28/26", "full"],
  ["Volunteer @ Grace Restored Thrift Store 11/29/26", "full"],
  ["Sunday Service - 11/29/2026", "register+sponsor"],
  ["Amazon Sort Day PM 11/30/2026", "full"],
];

/** The calendar as fetched on 2026-10-21 at 00:27 UTC (Oct 20, 8:27 PM Eastern). */
export const OCTOBER_2026: [string, EntryState][] = [
  ["Thursday Meal Delivery Pantry 10/01/2026", "past"],
  ["Amazon Sort Day PM 10/02/2026", "past"],
  ["Volunteer @ Grace Restored Thrift Store 10/03/26", "past"],
  ["Volunteer @ Grace Restored Thrift Store 10/04/26", "past"],
  ["Sunday Service - Kids in the Kitchen - 10/04/2026", "past"],
  ["Amazon Sort Day PM 10/05/2026", "past"],
  ["Stock Pantry 10/06/2026", "past"],
  ["Pantry Service AM 10/07/2026", "past"],
  ["Pantry Service PM 10/07/2026", "past"],
  ["Thursday Meal Delivery Pantry 10/08/2026", "past"],
  ["Amazon Sort Day PM 10/09/2026", "past"],
  ["Monthly Meal Home Delivery 10/10/2026", "past"],
  ["Volunteer @ Grace Restored Thrift Store 10/10/26", "past"],
  ["Cumming Country Fair 10/11/26", "past"],
  ["Volunteer @ Grace Restored Thrift Store 10/11/26", "past"],
  ["Sunday Service - 10/11/2026", "past"],
  ["Amazon Sort Day PM 10/12/2026", "past"],
  ["Stock Pantry 10/13/2026", "past"],
  ["Pantry Service AM 10/14/2026", "past"],
  ["Pantry Service PM 10/14/2026", "past"],
  ["Thursday Meal Delivery Pantry 10/15/2026", "past"],
  ["Amazon Sort Day PM 10/16/2026", "past"],
  ["Volunteer @ Grace Restored Thrift Store 10/17/26", "past"],
  ["Cumming Country Fair 10/18/26", "past"],
  ["Volunteer @ Grace Restored Thrift Store 10/18/26", "past"],
  ["Sunday Service - 10/18/2026", "past"],
  ["Amazon Sort Day PM 10/19/2026", "past"],
  ["Stock Pantry 10/20/2026", "past"],
  ["Pantry Service AM 10/21/2026", "register"],
  ["Pantry Service PM 10/21/2026", "register"],
  ["Thursday Meal Delivery Pantry 10/22/2026", "register"],
  ["Amazon Sort Day PM 10/23/2026", "full"],
  ["Volunteer @ Grace Restored Thrift Store 10/24/26", "full"],
  ["Sunday Service - 10/25/2026", "register"],
  ["Amazon Sort Day PM 10/26/2026", "register"],
  ["Stock Pantry 10/27/2026", "full"],
  ["Pantry Service AM 10/28/2026", "full"],
  ["Pantry Service PM 10/28/2026", "full"],
  ["Pantry Prep 10/29/2026", "register"],
  ["Amazon Sort Day PM 10/30/2026", "register"],
];
