# Outreach Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Add browser-local outreach tracking (per-lead status + notes) to the Business Locator, persisted by Google Place ID so status survives across searches, and surfaced in a status filter and the CSV export.

**Architecture:** Pure, node-testable logic (status constant, record enrichment, CSV columns) lives in `js/leadLogic.js`. localStorage read/write wrappers + UI wiring live in `js/app.js`. Status/notes are stored in one `localStorage` object keyed by Place ID.

**Tech Stack:** Existing — vanilla ES modules, Tailwind CDN, node:test. No new dependencies.

## Global Constraints

- Browser-local only; no backend/accounts. localStorage object key: `bl_outreach`.
- Statuses, in order: `New`, `Contacted`, `Interested`, `Not a fit`, `Closed`. Default `New`.
- Status/notes keyed by `record.id` (Google Place ID). Records without an id fall back to a `name|address` composite key so nothing crashes.
- Pure logic (STATUSES, enrichment, CSV) goes in `js/leadLogic.js` with node:test coverage; localStorage I/O and DOM go in `js/app.js`.
- CLAUDE.md guardrails: ember/charcoal palette; no `transition-all`; animate only transform/opacity; every clickable element needs hover/focus-visible/active states.
- Committed code must still enforce the key gate and must NOT auto-load fake data.
- Run tests with `npm test` (already fixed for the spaced path).

---

### Task A: Add Google Place ID to the data pipeline

**Files:**
- Modify: `js/leadLogic.js` (mapPlaceResult adds `id`)
- Modify: `test/leadLogic.test.js`
- Modify: `js/app.js` (request the `id` field from Places)

**Interfaces:**
- Produces: normalized record gains `id: string|null` (from `place.id`). The Places `searchByText` `fields` array includes `'id'`.

- [ ] **Step 1: Update the failing test** — extend the existing "maps a full place object" test to include `id: 'places/ChIJ123'` in the input and assert `r.id === 'places/ChIJ123'`; extend the "missing fields become null" test to assert `r.id === null`.

- [ ] **Step 2: Run `npm test`** — expect the two updated assertions to FAIL (id undefined).

- [ ] **Step 3: Implement** — in `mapPlaceResult`, add `id: place.id ?? null,` to the returned object.

- [ ] **Step 4: Run `npm test`** — expect all tests PASS.

- [ ] **Step 5: Wire the request field** — in `js/app.js`, add `'id'` to the `fields` array passed to `Place.searchByText` so live results carry the Place ID.

- [ ] **Step 6: Commit** — `git commit -m "feat: carry Google Place ID through the pipeline"`

---

### Task B: Outreach storage logic (pure, TDD)

**Files:**
- Modify: `js/leadLogic.js`
- Modify: `test/leadLogic.test.js`

**Interfaces:**
- Produces:
  - `STATUSES` — `['New','Contacted','Interested','Not a fit','Closed']` (exported).
  - `outreachKey(record) -> string` — returns `record.id` if truthy, else `\`${record.name}|${record.address}\``.
  - `setOutreachEntry(map, key, patch) -> newMap` — pure; returns a NEW object with `map[key]` shallow-merged with `patch` (patch has optional `status`/`notes`). Does not mutate `map`.
  - `applyOutreach(records, map) -> records` — returns records each enriched with `status` (from `map[outreachKey(r)].status` or `'New'`) and `notes` (or `''`).

- [ ] **Step 1: Write the failing tests**

```javascript
import { STATUSES, outreachKey, setOutreachEntry, applyOutreach } from '../js/leadLogic.js';

test('STATUSES has the five statuses in order', () => {
  assert.deepEqual(STATUSES, ['New','Contacted','Interested','Not a fit','Closed']);
});

test('outreachKey prefers id, falls back to name|address', () => {
  assert.equal(outreachKey({ id: 'places/abc', name: 'X', address: 'Y' }), 'places/abc');
  assert.equal(outreachKey({ id: null, name: 'X', address: 'Y' }), 'X|Y');
});

test('setOutreachEntry merges without mutating', () => {
  const map = { a: { status: 'New', notes: '' } };
  const next = setOutreachEntry(map, 'a', { status: 'Contacted' });
  assert.equal(next.a.status, 'Contacted');
  assert.equal(next.a.notes, '');
  assert.equal(map.a.status, 'New'); // original unchanged
  const created = setOutreachEntry(map, 'b', { notes: 'hi' });
  assert.equal(created.b.notes, 'hi');
});

test('applyOutreach enriches records with status/notes and defaults', () => {
  const records = [{ id: 'places/abc', name: 'X', address: 'Y' }, { id: 'places/def', name: 'Z', address: 'W' }];
  const map = { 'places/abc': { status: 'Interested', notes: 'called' } };
  const [a, b] = applyOutreach(records, map);
  assert.equal(a.status, 'Interested');
  assert.equal(a.notes, 'called');
  assert.equal(b.status, 'New');
  assert.equal(b.notes, '');
});
```

- [ ] **Step 2: Run `npm test`** — expect the new tests to FAIL (exports missing).

- [ ] **Step 3: Implement in `js/leadLogic.js`**

```javascript
export const STATUSES = ['New', 'Contacted', 'Interested', 'Not a fit', 'Closed'];

export function outreachKey(record) {
  return record.id ? record.id : `${record.name}|${record.address}`;
}

export function setOutreachEntry(map, key, patch) {
  const current = map[key] || { status: 'New', notes: '' };
  return { ...map, [key]: { ...current, ...patch } };
}

export function applyOutreach(records, map) {
  return records.map((r) => {
    const entry = map[outreachKey(r)] || {};
    return { ...r, status: entry.status || 'New', notes: entry.notes || '' };
  });
}
```

- [ ] **Step 4: Run `npm test`** — expect ALL tests PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat: pure outreach status/notes logic with tests"`

---

### Task C: Status dropdown + notes per row, persisted (UI)

**Files:**
- Modify: `js/app.js`
- Modify: `index.html` (styles only if needed)

**Interfaces:**
- Consumes: `STATUSES`, `outreachKey`, `setOutreachEntry`, `applyOutreach` from `leadLogic.js`.
- Produces: `loadOutreach()`/`saveOutreach(map)` (localStorage `bl_outreach`, tolerant of missing/corrupt JSON → `{}`); results rows render a status `<select>` (color-coded per status) and a notes text input; changes persist immediately and survive re-render and re-search.

- [ ] **Step 1: Invoke the `frontend-design` skill.** Match the ember/charcoal design; status colors should be legible and distinct (e.g. New = slate, Contacted = ember, Interested = teal, Not a fit = muted/red-dim, Closed = green/positive).

- [ ] **Step 2: Storage wrappers** — add `loadOutreach()` (parse `localStorage['bl_outreach']`, return `{}` on missing/invalid) and `saveOutreach(map)` (JSON.stringify). Keep a module-scoped `state.outreach` initialized from `loadOutreach()`.

- [ ] **Step 3: Enrich before render** — wherever records are rendered (`renderResults`), pass them through `applyOutreach(records, state.outreach)` so each row knows its status/notes.

- [ ] **Step 4: Render controls** — each row gets a status `<select>` (options from `STATUSES`, current value selected, color-coded) and a notes `<input>`/textarea (value = record.notes, placeholder e.g. "notes — callback Fri…"). Give both proper interaction states.

- [ ] **Step 5: Persist on change** — on status change or notes input (debounce notes ~300ms), compute `key = outreachKey(record)`, `state.outreach = setOutreachEntry(state.outreach, key, patch)`, `saveOutreach(state.outreach)`. Update the row's status color without a full table rebuild if practical (avoid losing notes-field focus while typing).

- [ ] **Step 6: Screenshot verification (2+ rounds).** Seed a dummy key + a couple of fake records via the app's `renderResults` export to view the controls (do NOT commit any bypass). Verify the dropdown, colors, notes field, and that changing a status updates its color. Capture desktop + mobile. Confirm no layout overflow.

- [ ] **Step 7: Commit** — `git commit -m "feat: per-lead status and notes with local persistence"`

---

### Task D: Status filter + CSV columns

**Files:**
- Modify: `js/app.js`
- Modify: `js/leadLogic.js` (toCSV columns)
- Modify: `test/leadLogic.test.js`

**Interfaces:**
- Consumes: `STATUSES`, `applyOutreach`.
- Produces: a status filter control (filters visible rows by status, independent of the signal-tag chips); `toCSV` gains `Status` and `Notes` columns; export enriches records with outreach before CSV.

- [ ] **Step 1: Update the toCSV test** — extend a toCSV test so a record with `status: 'Contacted'` and `notes: 'called Tue'` yields a header ending `...,Heat,Google Maps,Status,Notes` and a row containing `Contacted` and `called Tue`. Run `npm test` → FAIL.

- [ ] **Step 2: Implement toCSV columns** — append `'Status'` and `'Notes'` to `CSV_HEADER` and `r.status`, `r.notes` (in that order) to each row's cell array in `toCSV`. Run `npm test` → PASS.

- [ ] **Step 3: Status filter UI** — add a status filter (a compact `<select>` labeled "Status" or a second chip row) near the existing signal chips. Selecting a status shows only rows whose current outreach status matches; "All statuses" clears it. It composes with the existing tag filter (both apply). Keep the live count accurate. All controls need interaction states.

- [ ] **Step 4: Export enrichment** — in the CSV export handler, enrich `state.filteredRecords` via `applyOutreach(..., state.outreach)` (if not already enriched) before calling `toCSV`, so Status/Notes are current. Confirm the filename scheme is unchanged.

- [ ] **Step 5: Screenshot verification (2+ rounds)** — verify the status filter works with seeded fake records (no committed bypass); verify a CSV downloaded from a seeded state contains the Status/Notes columns (you can inspect the generated CSV string via console/log during verification). Desktop + mobile.

- [ ] **Step 6: Commit** — `git commit -m "feat: status filter and Status/Notes CSV columns"`

---

## Self-Review

- Place ID pipeline → Task A. Persist by ID → Tasks A+B. ✓
- STATUSES, storage logic, enrichment (pure, tested) → Task B. ✓
- Per-row status dropdown + notes, persisted, survives re-search → Task C. ✓
- Status filter + CSV Status/Notes columns → Task D. ✓
- No placeholders; pure logic shown in full with tests; UI tasks specify interfaces + behavior (frontend-design governs visuals, screenshots verify). ✓
- Type consistency: `outreachKey`, `setOutreachEntry`, `applyOutreach`, `STATUSES`, `status`/`notes` fields used identically across leadLogic.js, app.js, and toCSV. ✓
- Guardrails + key-gate/no-fake-data constraints restated per task. ✓
