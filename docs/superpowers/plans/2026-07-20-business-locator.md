# Business Locator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A single-page, client-side tool that pulls local businesses from Google Places, scores each as a web-design lead (chiefly "has no website"), and lets the user filter, view on a map, and export to CSV.

**Architecture:** Static site served locally by `serve.mjs` on `http://localhost:3000`. `index.html` holds the UI (inline styles, Tailwind CDN). Pure logic (scoring, mapping, CSV) lives in `js/leadLogic.js` as an ES module and is unit-tested with Node's built-in test runner. DOM/Google-SDK wiring lives in `js/app.js`. No backend, no database. The Google API key is entered once and stored in `localStorage`.

**Tech Stack:** HTML + Tailwind (CDN) + vanilla ES modules; Google Maps JavaScript API (Places library, `importLibrary`); Node.js (`node:http` for the server, `node:test` for tests). No npm dependencies.

## Global Constraints

- Single-user, local tool. No accounts, no backend, no database.
- All CSS inline in `index.html`; Tailwind via CDN `<script src="https://cdn.tailwindcss.com"></script>`.
- Follow CLAUDE.md: invoke the `frontend-design` skill before writing any UI/visual code; do NOT use default Tailwind blue/indigo as primary; no `transition-all`; animate only `transform`/`opacity`.
- Screenshot verification per CLAUDE.md is via `serve.mjs` + a Puppeteer screenshot script on localhost — but the paths in CLAUDE.md point to a different user (`nateh`) and may not exist. Verify/repair screenshot tooling in Task 1; if Puppeteer cannot be made to work, fall back to manual browser verification and say so explicitly.
- Google API key stored in `localStorage` under key `bl_google_api_key`. Never hard-code a key in source.
- Node's test runner runs with `node --test` (no install). Tests live in `test/`.
- Lead thresholds are named constants at the top of `js/leadLogic.js`: `LOW_REVIEW_COUNT = 10`, `LOW_RATING = 3.5`.

---

## File Structure

- `serve.mjs` — static file server on port 3000 (create).
- `index.html` — UI shell + inline styles; loads Tailwind CDN and `js/app.js` as a module.
- `js/leadLogic.js` — pure functions: `scoreBusiness`, `mapPlaceResult`, `toCSV`, plus threshold constants. No DOM, no network.
- `js/app.js` — DOM wiring: API-key handling, search form, Google Places calls, table render, map render, CSV download. Imports from `leadLogic.js`.
- `test/leadLogic.test.js` — `node:test` unit tests for the pure functions.
- `SETUP.md` — click-by-click Google API key + quota-cap guide.

---

### Task 1: Local server + project scaffold

**Files:**
- Create: `serve.mjs`
- Create: `index.html`
- Create: `js/app.js`

**Interfaces:**
- Produces: a running static server at `http://localhost:3000` serving repo root; `index.html` that loads `js/app.js` as an ES module.

- [ ] **Step 1: Write `serve.mjs`** (static server, no dependencies)

```javascript
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = process.cwd();
const PORT = 3000;
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon',
};

createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent(req.url.split('?')[0]);
    if (urlPath === '/') urlPath = '/index.html';
    const filePath = normalize(join(ROOT, urlPath));
    if (!filePath.startsWith(ROOT)) { res.writeHead(403); return res.end('Forbidden'); }
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': TYPES[extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}).listen(PORT, () => console.log(`Serving ${ROOT} at http://localhost:${PORT}`));
```

- [ ] **Step 2: Write a minimal `index.html` shell**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Business Locator</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body>
  <main id="app" class="p-6">Business Locator — loading…</main>
  <script type="module" src="js/app.js"></script>
</body>
</html>
```

- [ ] **Step 3: Write a placeholder `js/app.js`**

```javascript
document.getElementById('app').textContent = 'Business Locator ready.';
```

- [ ] **Step 4: Start the server and verify it serves the page**

Run: `node serve.mjs &` then `curl -s http://localhost:3000 | head -5`
Expected: HTML containing `<title>Business Locator</title>`.

- [ ] **Step 5: Verify screenshot tooling (or record fallback)**

Check whether a Puppeteer screenshot script exists and works on THIS machine. The CLAUDE.md paths reference user `nateh` and likely fail. If Puppeteer is not usable, note in the commit message that visual verification is manual. (Do not block the build on this.)

- [ ] **Step 6: Commit**

```bash
git add serve.mjs index.html js/app.js
git commit -m "chore: scaffold static server and app shell"
```
(If not a git repo, run `git init` first — but only with the user's OK.)

---

### Task 2: Lead scoring logic (pure, TDD)

**Files:**
- Create: `js/leadLogic.js`
- Test: `test/leadLogic.test.js`

**Interfaces:**
- Produces:
  - `LOW_REVIEW_COUNT` (number, 10), `LOW_RATING` (number, 3.5).
  - `scoreBusiness(record) -> { tags: string[], heat: number }` where `record` has `{ website: string|null, phone: string|null, rating: number|null, reviewCount: number|null }`. `tags` is a subset of `['NO WEBSITE','NO SITE · CALLABLE','WEAK PRESENCE','HAS SITE — CHECK']`. `heat` is 0–3 (max signal weight; higher = hotter lead).

- [ ] **Step 1: Write the failing test**

```javascript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreBusiness } from '../js/leadLogic.js';

test('no website is hottest', () => {
  const r = scoreBusiness({ website: null, phone: null, rating: 4.5, reviewCount: 50 });
  assert.ok(r.tags.includes('NO WEBSITE'));
  assert.equal(r.heat, 3);
});

test('no website + phone adds callable tag', () => {
  const r = scoreBusiness({ website: null, phone: '555-0100', rating: 4.5, reviewCount: 50 });
  assert.ok(r.tags.includes('NO WEBSITE'));
  assert.ok(r.tags.includes('NO SITE · CALLABLE'));
  assert.equal(r.heat, 3);
});

test('few reviews flags weak presence', () => {
  const r = scoreBusiness({ website: 'http://x.com', phone: '555', rating: 4.9, reviewCount: 4 });
  assert.ok(r.tags.includes('WEAK PRESENCE'));
});

test('low rating flags weak presence', () => {
  const r = scoreBusiness({ website: 'http://x.com', phone: '555', rating: 3.0, reviewCount: 200 });
  assert.ok(r.tags.includes('WEAK PRESENCE'));
});

test('has website only gets check tag, coolest', () => {
  const r = scoreBusiness({ website: 'http://x.com', phone: '555', rating: 4.8, reviewCount: 200 });
  assert.deepEqual(r.tags, ['HAS SITE — CHECK']);
  assert.equal(r.heat, 1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/leadLogic.test.js`
Expected: FAIL — cannot find `scoreBusiness` export.

- [ ] **Step 3: Write the implementation**

```javascript
export const LOW_REVIEW_COUNT = 10;
export const LOW_RATING = 3.5;

export function scoreBusiness(record) {
  const tags = [];
  let heat = 0;
  const hasSite = Boolean(record.website);
  const hasPhone = Boolean(record.phone);
  const reviewCount = record.reviewCount ?? 0;
  const rating = record.rating;

  if (!hasSite) {
    tags.push('NO WEBSITE');
    heat = Math.max(heat, 3);
    if (hasPhone) tags.push('NO SITE · CALLABLE');
  }
  const weak = reviewCount < LOW_REVIEW_COUNT || (rating != null && rating < LOW_RATING);
  if (weak) {
    tags.push('WEAK PRESENCE');
    heat = Math.max(heat, 2);
  }
  if (hasSite) {
    tags.push('HAS SITE — CHECK');
    heat = Math.max(heat, 1);
  }
  return { tags, heat };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/leadLogic.test.js`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add js/leadLogic.js test/leadLogic.test.js
git commit -m "feat: lead scoring logic with tests"
```

---

### Task 3: Map a raw Google Place to a normalized record (pure, TDD)

**Files:**
- Modify: `js/leadLogic.js`
- Modify: `test/leadLogic.test.js`

**Interfaces:**
- Consumes: nothing new.
- Produces: `mapPlaceResult(place) -> record` where `place` is a Google `Place` object (or plain object with the same fields) and `record` is `{ name, address, phone, website, rating, reviewCount, lat, lng, mapsUri, category }`. Missing fields become `null`.

- [ ] **Step 1: Write the failing test**

```javascript
import { mapPlaceResult } from '../js/leadLogic.js';

test('maps a full place object', () => {
  const place = {
    displayName: 'Joe Plumbing',
    formattedAddress: '1 Main St',
    nationalPhoneNumber: '555-0100',
    websiteURI: 'http://joe.com',
    rating: 4.2, userRatingCount: 33,
    location: { lat: 30.1, lng: -97.7 },
    googleMapsURI: 'https://maps.google.com/?cid=1',
    primaryType: 'plumber',
  };
  const r = mapPlaceResult(place);
  assert.equal(r.name, 'Joe Plumbing');
  assert.equal(r.phone, '555-0100');
  assert.equal(r.website, 'http://joe.com');
  assert.equal(r.reviewCount, 33);
  assert.equal(r.lat, 30.1);
  assert.equal(r.category, 'plumber');
});

test('missing fields become null', () => {
  const r = mapPlaceResult({ displayName: 'No Site Co' });
  assert.equal(r.website, null);
  assert.equal(r.phone, null);
  assert.equal(r.rating, null);
  assert.equal(r.reviewCount, null);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/leadLogic.test.js`
Expected: FAIL — `mapPlaceResult` not exported.

- [ ] **Step 3: Write the implementation** (append to `js/leadLogic.js`)

```javascript
function readLatLng(loc) {
  if (!loc) return { lat: null, lng: null };
  const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
  const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
  return { lat: lat ?? null, lng: lng ?? null };
}

export function mapPlaceResult(place) {
  const { lat, lng } = readLatLng(place.location);
  const name = typeof place.displayName === 'object'
    ? place.displayName?.text ?? null
    : place.displayName ?? null;
  return {
    name,
    address: place.formattedAddress ?? null,
    phone: place.nationalPhoneNumber ?? null,
    website: place.websiteURI ?? null,
    rating: place.rating ?? null,
    reviewCount: place.userRatingCount ?? null,
    lat, lng,
    mapsUri: place.googleMapsURI ?? null,
    category: place.primaryType ?? null,
  };
}
```
Note: the Google JS SDK may return `displayName` as a plain string; the guard above handles both string and `{text}` shapes.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/leadLogic.test.js`
Expected: PASS (7 tests total).

- [ ] **Step 5: Commit**

```bash
git add js/leadLogic.js test/leadLogic.test.js
git commit -m "feat: normalize Google Place results"
```

---

### Task 4: CSV export (pure, TDD)

**Files:**
- Modify: `js/leadLogic.js`
- Modify: `test/leadLogic.test.js`

**Interfaces:**
- Produces: `toCSV(records) -> string`. Columns in order: `Name, Category, Address, Phone, Website, Rating, Reviews, Tags, Heat, Google Maps`. `website` null → `NONE`. Tags joined by `;`. Fields containing `,`, `"`, or newlines are quoted with `"` and internal quotes doubled. Each `record` is a scored record: the normalized record plus `{ tags, heat }`.

- [ ] **Step 1: Write the failing test**

```javascript
import { toCSV } from '../js/leadLogic.js';

test('csv header and a row', () => {
  const csv = toCSV([{
    name: 'Joe Plumbing', category: 'plumber', address: '1 Main St',
    phone: '555-0100', website: null, rating: 4.2, reviewCount: 33,
    tags: ['NO WEBSITE'], heat: 3, mapsUri: 'https://maps.google.com/?cid=1',
  }]);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'Name,Category,Address,Phone,Website,Rating,Reviews,Tags,Heat,Google Maps');
  assert.ok(lines[1].includes('Joe Plumbing'));
  assert.ok(lines[1].includes('NONE'));
});

test('csv escapes commas and quotes', () => {
  const csv = toCSV([{
    name: 'Smith, Jones & Co "The Best"', category: null, address: null,
    phone: null, website: null, rating: null, reviewCount: null,
    tags: ['NO WEBSITE','WEAK PRESENCE'], heat: 3, mapsUri: null,
  }]);
  const row = csv.trim().split('\n')[1];
  assert.ok(row.includes('"Smith, Jones & Co ""The Best"""'));
  assert.ok(row.includes('NO WEBSITE;WEAK PRESENCE'));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/leadLogic.test.js`
Expected: FAIL — `toCSV` not exported.

- [ ] **Step 3: Write the implementation** (append to `js/leadLogic.js`)

```javascript
const CSV_HEADER = ['Name','Category','Address','Phone','Website','Rating','Reviews','Tags','Heat','Google Maps'];

function csvCell(value) {
  const s = value == null ? '' : String(value);
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function toCSV(records) {
  const rows = records.map((r) => [
    r.name, r.category, r.address, r.phone,
    r.website ?? 'NONE', r.rating, r.reviewCount,
    (r.tags || []).join(';'), r.heat, r.mapsUri,
  ].map(csvCell).join(','));
  return [CSV_HEADER.join(','), ...rows].join('\n');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/leadLogic.test.js`
Expected: PASS (9 tests total).

- [ ] **Step 5: Commit**

```bash
git add js/leadLogic.js test/leadLogic.test.js
git commit -m "feat: CSV export with escaping"
```

---

### Task 5: Google API key setup guide

**Files:**
- Create: `SETUP.md`

**Interfaces:** none (documentation deliverable).

- [ ] **Step 1: Write `SETUP.md`** with these exact sections:
  1. Create a Google Cloud project (console.cloud.google.com → project dropdown → New Project).
  2. Enable billing (required; explain it does not mean you'll be charged).
  3. Enable APIs: **Places API (New)** and **Maps JavaScript API** (APIs & Services → Library).
  4. Create key: APIs & Services → Credentials → Create credentials → API key.
  5. Restrict key: Application restrictions → Websites → add `http://localhost:3000/*` and `http://localhost/*`. API restrictions → limit to the two APIs above.
  6. Set a quota cap: APIs & Services → Places API (New) → Quotas → set requests/day to a low cap (e.g. 1000) so usage stops instead of billing.
  7. Set a $0 budget alert: Billing → Budgets & alerts → create a budget with a low amount and email alert.
  8. Paste the key into the tool when prompted (stored only in your browser).
  9. A note that the free allowance and pricing should be confirmed on Google's current pricing page, since Google changes it periodically.

- [ ] **Step 2: Commit**

```bash
git add SETUP.md
git commit -m "docs: Google API key setup guide"
```

---

### Task 6: UI — API key gate + search form (invoke frontend-design)

**Files:**
- Modify: `index.html`
- Modify: `js/app.js`

**Interfaces:**
- Consumes: none yet (search wiring is Task 9).
- Produces: `getApiKey()`/`saveApiKey(key)` (localStorage `bl_google_api_key`); a search form emitting a `search` intent with `{ location, category, radiusMeters }`; a category list constant `CATEGORIES` (plumber, restaurant, hair salon, dentist, hvac, landscaper, auto repair, gym, electrician, roofer + free-text).

- [ ] **Step 1: Invoke the `frontend-design` skill** and follow it for all visual work in this and later UI tasks. Apply the CLAUDE.md anti-generic guardrails (custom brand color, layered shadows, paired fonts, no `transition-all`).

- [ ] **Step 2: Build the API-key gate.** On load, if `localStorage.bl_google_api_key` is empty, show a first-run panel explaining the key, linking `SETUP.md`, with an input + Save. On save, store it and reveal the app. Provide a small "change key" control.

- [ ] **Step 3: Build the search form** with: location text input, category `<select>` populated from `CATEGORIES` plus a free-text option, a radius slider (1–25 mi, shown in mi, converted to meters), and a "Find businesses" button. No live call yet — on submit, log the `{ location, category, radiusMeters }` object.

- [ ] **Step 4: Screenshot verification.** Start `node serve.mjs`, screenshot `http://localhost:3000` on localhost, read the PNG, compare against the design guardrails, and do at least 2 comparison rounds fixing spacing/type/color mismatches. If screenshot tooling is unavailable (see Task 1), verify manually in a browser and state that in the commit.

- [ ] **Step 5: Commit**

```bash
git add index.html js/app.js
git commit -m "feat: API key gate and search form UI"
```

---

### Task 7: Results table with tags, heat sort, and filter chips

**Files:**
- Modify: `js/app.js`
- Modify: `index.html` (container only)

**Interfaces:**
- Consumes: `scoreBusiness`, `mapPlaceResult` from `leadLogic.js`.
- Produces: `renderResults(records)` that renders scored rows; `applyFilter(tag)`; current filtered set retained for Task 8 (map) and Task 9 (CSV). Rows show: name, colored tag/heat badge, phone (click-to-call), website status (`NONE` or "Open site" link), rating, review count, and an "Open in Google Maps" link.

- [ ] **Step 1: Render a scored table from a hard-coded sample array** of 3–4 records (covering each tag) so rendering is testable before live data. Sort by `heat` descending by default; provide clickable column sort for name/rating/reviews.

- [ ] **Step 2: Add filter chips** for each tag (`NO WEBSITE`, `NO SITE · CALLABLE`, `WEAK PRESENCE`, `HAS SITE — CHECK`) plus "All". Clicking filters the visible rows. Show a live result count.

- [ ] **Step 3: Screenshot verification** (2+ rounds, localhost), same as Task 6 Step 4.

- [ ] **Step 4: Commit**

```bash
git add index.html js/app.js
git commit -m "feat: results table with tag filters and sorting"
```

---

### Task 8: Map with color-coded pins

**Files:**
- Modify: `js/app.js`
- Modify: `index.html` (map container only)

**Interfaces:**
- Consumes: the filtered record set from Task 7; Google Maps `maps` + `marker` libraries via `await google.maps.importLibrary(...)`.
- Produces: `renderMap(records)` placing one marker per record with `lat`/`lng`, colored by strongest tag (e.g. red = `NO WEBSITE`, amber = `WEAK PRESENCE`, slate = `HAS SITE — CHECK`); clicking a marker shows an info window with name + tag + phone. A toggle shows/hides the map beside the table.

- [ ] **Step 1: Load the map** centered on the first result (fallback: a default center) using the sample records from Task 7. Add markers colored by tag; wire an info window.

- [ ] **Step 2: Keep the map in sync with filter chips** — re-render markers when the filtered set changes.

- [ ] **Step 3: Screenshot verification** (2+ rounds, localhost).

- [ ] **Step 4: Commit**

```bash
git add index.html js/app.js
git commit -m "feat: color-coded map pins synced to filters"
```

---

### Task 9: Live Google Places search + CSV download (end-to-end)

**Files:**
- Modify: `js/app.js`

**Interfaces:**
- Consumes: `getApiKey`, the search intent (Task 6), `mapPlaceResult`/`scoreBusiness`/`toCSV` (Tasks 2–4), `renderResults` (Task 7), `renderMap` (Task 8).
- Produces: a working pipeline: submit → geocode location → Places Text Search (paginate up to ~60) → map + score → render table + map → "Export CSV" downloads the current filtered view.

- [ ] **Step 1: Load the Google SDK** using the entered key via the official inline bootstrap loader, then `const { Place } = await google.maps.importLibrary('places')`. Use `Place.searchByText({ textQuery: \`${category} in ${location}\`, fields: ['displayName','formattedAddress','nationalPhoneNumber','websiteURI','rating','userRatingCount','location','googleMapsURI','primaryType'], maxResultCount: 20, ... })`, following pages up to ~60 results. Respect the chosen radius via `locationBias`/`locationRestriction` where available.

- [ ] **Step 2: Wire the pipeline** — on submit: fetch places, `mapPlaceResult` each, `scoreBusiness` each, sort by heat, `renderResults` + `renderMap`. Handle zero results and API errors with a visible message (bad key, quota exceeded, no results).

- [ ] **Step 3: Add "Export CSV"** — build `toCSV(filteredRecords)`, create a `Blob`, and trigger a download named `leads-<location>-<category>.csv`.

- [ ] **Step 4: Live test with a real key.** Ask the user to complete `SETUP.md` and provide a key, then run a real search (e.g. "plumbers in Austin, TX", 5 mi) and confirm: real businesses returned, "no website" businesses appear at top, filters work, CSV opens cleanly in a spreadsheet. If no key is available yet, document the manual test steps and mark this step blocked on the user.

- [ ] **Step 5: Screenshot verification** of the populated end-to-end state (2+ rounds, localhost).

- [ ] **Step 6: Commit**

```bash
git add js/app.js
git commit -m "feat: live Places search and CSV export end-to-end"
```

---

### Task 10: Final polish + responsive pass

**Files:**
- Modify: `index.html`, `js/app.js`

**Interfaces:** none new.

- [ ] **Step 1:** Loading state (spinner/disabled button) during search; empty-state and error copy; mobile-first responsive check at ~375px and desktop widths.
- [ ] **Step 2:** Full re-read of CLAUDE.md guardrails; confirm no default Tailwind blue/indigo primary, no `transition-all`, hover/focus-visible/active states on every clickable element.
- [ ] **Step 3:** Final screenshot rounds (2+), fix any remaining visual mismatches.
- [ ] **Step 4: Commit**

```bash
git add index.html js/app.js
git commit -m "polish: loading/error states and responsive pass"
```

---

## Self-Review

**Spec coverage:**
- Client-side single-page, `serve.mjs` on :3000 → Task 1. ✓
- Google Places (New) data + fields → Task 3 (mapping), Task 9 (live). ✓
- Lead scoring model + thresholds → Task 2. ✓
- Search by location + category + radius → Task 6 (form), Task 9 (execution). ✓
- Results table, sort, tag filters → Task 7. ✓
- Map with color-coded pins → Task 8. ✓
- CSV export of filtered view → Task 4 (logic), Task 9 (download). ✓
- API key in localStorage + setup guide → Task 6, Task 5. ✓
- Known limits (~60/search, manual outdated check) → surfaced in Task 9 Step 1 and UI copy (Task 7 "Open site"). ✓
- Out of scope (no CRM/backend) → respected; no such tasks. ✓

**Placeholder scan:** Pure-logic tasks (1–4) contain complete, runnable code and tests. UI tasks (6–10) intentionally specify structure, interfaces, and behavior rather than final markup because the `frontend-design` skill governs the visual layer and screenshot iteration reworks it — exact interfaces (`renderResults`, `renderMap`, `getApiKey`, `CATEGORIES`, tag names) are fixed so tasks compose. This is a deliberate, noted deviation, not an accidental placeholder.

**Type consistency:** Tag strings (`NO WEBSITE`, `NO SITE · CALLABLE`, `WEAK PRESENCE`, `HAS SITE — CHECK`) are identical across Tasks 2, 7, 8. Record shape from `mapPlaceResult` (Task 3) matches fields consumed by `toCSV` (Task 4), `renderResults` (Task 7), and `renderMap` (Task 8). `scoreBusiness` returns `{ tags, heat }` used consistently downstream.
