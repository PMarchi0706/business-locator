# Business Locator — Design Spec

**Date:** 2026-07-20
**Status:** Approved (design), pending implementation plan
**Owner:** Paolo

## Purpose

A personal prospecting tool for freelance web-design outreach. It finds local
businesses that are good candidates to pitch a new/rebuilt website to, scores
each one by how strongly it "needs help," and lets the user export the leads
to CSV for their outreach process.

The core value is **lead scoring**: not just listing businesses, but ranking
them by qualifying signals — chiefly "has no website."

## Users & context

- Single user (the owner), running the tool locally on their own machine.
- Non-collaborative, no accounts, no shared data.
- Used ad-hoc: enter an area + category, pull a list, export, move on.

## Approach (approved: "A")

Single `index.html`, fully client-side, using the **Google Maps JavaScript
SDK (Places library)**. Served by the existing `serve.mjs` on
`http://localhost:3000`. No backend, no database.

- API key is stored in the browser (localStorage) and restricted in Google
  Cloud to the `localhost` HTTP referrer **plus a hard daily quota cap** and a
  $0 budget alert, so it cannot be abused or generate a surprise bill.
- Rejected alternative: a Node proxy to hide the key — unnecessary complexity
  for a single-user local tool.

## Data source

**Google Places API (New)** via the Maps JavaScript SDK.

Fields pulled per business:
- `displayName` (name)
- `formattedAddress`
- `nationalPhoneNumber` (phone)
- `websiteURI` (website, or absent = no website)
- `rating`
- `userRatingCount` (review count)
- `location` (lat/lng, for map pins)
- `googleMapsURI` (link to the Google Maps listing)
- `primaryType` / types (category)

Search method: **Text Search** using the location + category, biased/limited
by the chosen radius. Pagination pulls up to ~60 results per search.

## Lead scoring model

Each business is evaluated against all signals; it qualifies if it hits **any**.
Tags stack, and a combined heat score drives default sort order.

| Signal (condition)                          | Tag                 | Heat  |
|---------------------------------------------|---------------------|-------|
| No `websiteURI`                             | `NO WEBSITE`        | 🔥🔥🔥 |
| No `websiteURI` **and** has phone           | `NO SITE · CALLABLE`| 🔥🔥🔥 |
| `userRatingCount` < 10 **or** `rating` < 3.5| `WEAK PRESENCE`     | 🔥🔥  |
| Has `websiteURI`                            | `HAS SITE — CHECK`  | 🔥    |

Notes:
- Thresholds (`<10` reviews, `<3.5` rating) are configurable constants at the
  top of the script so they're easy to tune.
- "Outdated website" cannot be detected via any API. For `HAS SITE` leads the
  tool provides a one-click "Open site" button for manual judgment.

## UI (single page)

- **Search bar (top):** location text input, category dropdown (plumbers,
  restaurants, salons, dentists, HVAC, landscapers, auto repair, gyms, etc.,
  plus free-text), radius slider, "Find businesses" button.
- **Results table (main):** columns — name, tag/heat, phone, website status,
  rating, review count, actions ("Open in Google Maps", "Open site" when
  applicable). Sortable columns; filter chips by tag.
- **Map (toggle/side):** color-coded pins keyed to the strongest tag
  (e.g., red = no website).
- **Footer bar:** result count + "Export CSV" (exports current filtered view).

## CSV export

One-click export of the current (filtered) results. Columns: name, category,
address, phone, website (or "NONE"), rating, review count, tags, heat score,
Google Maps link. Standard comma-separated, Excel/Sheets-friendly.

## First-run / setup

- The tool prompts for the Google API key on first load and stores it in
  localStorage (no rebuild to update it).
- A separate setup guide (`SETUP.md`) gives click-by-click steps to:
  1. Create a Google Cloud project + enable Places API (New) & Maps JS API.
  2. Create an API key, restrict it to `localhost` referrer.
  3. Set a daily quota cap (e.g., 1,000 requests/day) and a $0 budget alert.

## Known limitations (explicit)

- **~60 results per search** (Google pagination cap). Large areas require
  multiple searches (different categories or sub-areas). Re-searching is fast.
- "Outdated site" detection is manual (one-click open), not automated.
- Free-tier usage is effectively $0 for this workload; the quota cap guarantees
  no charges. Exact free allowance should be confirmed on Google's live pricing
  page at setup time, as Google adjusts it periodically.

## Out of scope for v1 (YAGNI)

- No accounts / auth.
- No outreach/CRM status tracking or notes (chosen: simple list + export).
- No backend or database.
- No automated outdated-site analysis.

These are straightforward to add later if wanted (esp. local outreach tracking).

## Success criteria

- Entering a real location + category returns real businesses within seconds.
- "No website" businesses are reliably identified and surfaced at the top.
- Results are filterable/sortable by lead quality.
- CSV export opens cleanly in Excel/Google Sheets.
- Running normal daily searches incurs $0 due to the quota cap.
