// Vercel Web Analytics counts page views (see SiteAnalytics). Before a view is sent,
// it's cut down to the page's path: everything after "?" and "#" is dropped, so
// the ZIP code, keyword, filters and "Log hours" listing that live in VolunLocate's
// page addresses never leave the browser. The About page ("Your privacy") describes
// exactly this; keep the two in step.

/** A page view as Vercel's script hands it over: at least its URL. */
export interface PageViewEvent {
  url: string;
}

/** The event with its URL reduced to origin and path. Unparseable URLs aren't sent. */
export function redactPageView<E extends PageViewEvent>(event: E): E | null {
  let url: URL;
  try {
    url = new URL(event.url);
  } catch {
    return null;
  }
  return { ...event, url: `${url.origin}${url.pathname}` };
}
