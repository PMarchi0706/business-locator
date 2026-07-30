# Pitch Drafting + One-Click Send Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Let the user draft a personalized outreach pitch per lead (subject + body, from editable smart templates merged with the lead's data and the user's sender profile) and send it via a one-click `mailto:` into their own email app, with a Copy fallback for DM/contact-form outreach. A per-lead recipient email is stored with the lead and added to the CSV export.

**Architecture:** A new PURE module `js/pitch.js` (default templates, template pick, merge-field substitution, mailto URL building) with node:test coverage in `test/pitch.test.js`. All DOM/localStorage/UI lives in `js/app.js`. No backend, no new API keys — fully client-side.

**Tech Stack:** Existing — vanilla ES modules, Tailwind CDN, node:test. No new dependencies.

## Global Constraints

- Client-side only; no backend/accounts/API keys for this feature.
- localStorage keys: sender profile `bl_sender`; edited templates `bl_templates`; per-lead email joins the existing `bl_outreach` entries as an `email` field (keyed by Place ID via `outreachKey`).
- Merge tokens (exact): `{business}`, `{category}`, `{area}`, `{myName}`, `{myBusiness}`, `{offer}`, `{link}`. Unknown/empty tokens render as empty string (never literal `{token}` or `undefined`).
- Template keys (exact): `'no-website'`, `'weak-presence'`, `'has-site'`. Chosen by the lead's strongest tag: `NO WEBSITE`→no-website; else `WEAK PRESENCE`→weak-presence; else (`HAS SITE — CHECK`)→has-site.
- Pure pitch logic (templates, pick, merge, mailto) in `js/pitch.js`, node:test-covered; DOM/localStorage in `js/app.js`.
- CLAUDE.md guardrails: ember/charcoal palette; no `transition-all`; animate only transform/opacity; every clickable element needs hover/focus-visible/active states.
- Committed code must still enforce the key gate and must NOT auto-load fake data.
- `mailto:` subject/body MUST be percent-encoded via `encodeURIComponent`; keep bodies short (well under ~1800 chars) so no client truncates them.
- Run tests with `npm test`.

---

### Task 1: Pure pitch module (js/pitch.js) + tests

**Files:**
- Create: `js/pitch.js`
- Create: `test/pitch.test.js`

**Interfaces:**
- Produces (all exported, all pure):
  - `DEFAULT_TEMPLATES` — object keyed by the three template keys; each value `{ subject: string, body: string }` containing merge tokens.
  - `pickTemplateKey(record) -> 'no-website'|'weak-presence'|'has-site'` — from `record.tags` (falls back to `'has-site'` if none match).
  - `mergeFields(record, sender, area) -> object` — `{ business, category, area, myName, myBusiness, offer, link }`, each a string (empty string when the source is missing). `category` uses `record.category` prettified (replace `-`/`_` with spaces; if missing, `'business'`). `business` = `record.name || 'there'`.
  - `renderTemplate(str, fields) -> string` — replaces every `{token}` with `fields[token]` (empty string if the field is absent/empty). Leaves no stray braces for known tokens.
  - `buildPitch({ record, sender, templates, area }) -> { subject, body }` — picks the template (`templates[key]` falling back to `DEFAULT_TEMPLATES[key]`), builds fields, renders subject+body.
  - `mailtoUrl({ to, subject, body }) -> string` — `mailto:<to>?subject=<enc>&body=<enc>` using `encodeURIComponent`; if `to` is empty, `mailto:?subject=...&body=...`.

- [ ] **Step 1: Write the failing tests** in `test/pitch.test.js`

```javascript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TEMPLATES, pickTemplateKey, mergeFields, renderTemplate, buildPitch, mailtoUrl,
} from '../js/pitch.js';

test('pickTemplateKey picks by strongest tag', () => {
  assert.equal(pickTemplateKey({ tags: ['NO WEBSITE', 'WEAK PRESENCE'] }), 'no-website');
  assert.equal(pickTemplateKey({ tags: ['WEAK PRESENCE'] }), 'weak-presence');
  assert.equal(pickTemplateKey({ tags: ['HAS SITE — CHECK'] }), 'has-site');
  assert.equal(pickTemplateKey({ tags: [] }), 'has-site');
});

test('mergeFields prettifies category and fills sender', () => {
  const f = mergeFields(
    { name: 'Joe Plumbing', category: 'auto-repair' },
    { name: 'Paolo', business: 'PM Web', offer: 'a fast site', link: 'pmweb.com' },
    'Boise, ID',
  );
  assert.equal(f.business, 'Joe Plumbing');
  assert.equal(f.category, 'auto repair');
  assert.equal(f.area, 'Boise, ID');
  assert.equal(f.myName, 'Paolo');
  assert.equal(f.myBusiness, 'PM Web');
});

test('mergeFields defaults missing values to empty/safe strings', () => {
  const f = mergeFields({ name: null, category: null }, {}, '');
  assert.equal(f.business, 'there');
  assert.equal(f.category, 'business');
  assert.equal(f.myName, '');
  assert.equal(f.offer, '');
});

test('renderTemplate substitutes tokens and blanks unknown/empty', () => {
  assert.equal(renderTemplate('Hi {business} — {myName}', { business: 'Joe', myName: 'Paolo' }), 'Hi Joe — Paolo');
  assert.equal(renderTemplate('X {offer} Y', { offer: '' }), 'X  Y');
  assert.equal(renderTemplate('X {unknown} Y', {}), 'X  Y');
});

test('buildPitch returns subject and body with data merged in', () => {
  const out = buildPitch({
    record: { name: 'Joe Plumbing', category: 'plumber', tags: ['NO WEBSITE'] },
    sender: { name: 'Paolo', business: 'PM Web', offer: 'a clean site', link: 'pmweb.com' },
    templates: {},
    area: 'Boise, ID',
  });
  assert.ok(out.subject.length > 0);
  assert.ok(out.body.includes('Joe Plumbing'));
  assert.ok(!out.body.includes('{business}'));
  assert.ok(!out.body.includes('undefined'));
});

test('mailtoUrl encodes subject and body', () => {
  const url = mailtoUrl({ to: 'a@b.com', subject: 'Hi & bye', body: 'Line 1\nLine 2' });
  assert.ok(url.startsWith('mailto:a@b.com?'));
  assert.ok(url.includes('subject=Hi%20%26%20bye'));
  assert.ok(url.includes('body=Line%201%0ALine%202'));
});

test('mailtoUrl with no recipient omits address', () => {
  const url = mailtoUrl({ to: '', subject: 'S', body: 'B' });
  assert.ok(url.startsWith('mailto:?'));
});
```

- [ ] **Step 2: Run `npm test`** — expect the new pitch tests to FAIL (module missing).

- [ ] **Step 3: Implement `js/pitch.js`**

```javascript
// Pure pitch-drafting logic: default templates, template selection, merge-field
// substitution, and mailto URL building. No DOM, no localStorage, no network.

export const DEFAULT_TEMPLATES = {
  'no-website': {
    subject: '{business} — quick question about your website',
    body:
`Hi {business},

I was looking for {category}s in {area} and noticed {business} doesn't have a website yet — you're relying on your Google listing alone. For a {category}, that usually means losing calls to competitors who show up with a proper site.

I'm {myName} at {myBusiness}. I build clean, mobile-friendly websites for local businesses — {offer}. I'd be happy to put together a quick mockup for {business} at no cost so you can see what it'd look like.

Worth a short chat?

{myName}
{link}`,
  },
  'weak-presence': {
    subject: '{business} — a couple of easy online wins',
    body:
`Hi {business},

I came across {business} while looking at {category}s in {area}. Your online presence looks a little thin right now, which makes it harder for new customers to find and trust you.

I'm {myName} at {myBusiness} — {offer}. A few small changes (a proper site, better Google presence) usually pay for themselves fast for a {category}.

Happy to show you what I'd do, free. Interested?

{myName}
{link}`,
  },
  'has-site': {
    subject: '{business} — your website could be working harder',
    body:
`Hi {business},

I found {business} while looking at {category}s in {area} and took a look at your current website. A few things stood out that are likely costing you customers (it doesn't look great on phones, which is where most people will find you).

I'm {myName} at {myBusiness} — {offer}. I'd be glad to send over a quick before/after of what a refreshed site for {business} could look like, no charge.

Open to a quick look?

{myName}
{link}`,
  },
};

export function pickTemplateKey(record) {
  const tags = record.tags || [];
  if (tags.includes('NO WEBSITE')) return 'no-website';
  if (tags.includes('WEAK PRESENCE')) return 'weak-presence';
  return 'has-site';
}

function prettifyCategory(category) {
  if (!category) return 'business';
  return String(category).replace(/[-_]+/g, ' ').trim() || 'business';
}

export function mergeFields(record, sender, area) {
  const s = sender || {};
  return {
    business: record.name || 'there',
    category: prettifyCategory(record.category),
    area: area || 'your area',
    myName: s.name || '',
    myBusiness: s.business || '',
    offer: s.offer || '',
    link: s.link || '',
  };
}

export function renderTemplate(str, fields) {
  return String(str).replace(/\{(\w+)\}/g, (_, token) => {
    const value = fields[token];
    return value == null ? '' : String(value);
  });
}

export function buildPitch({ record, sender, templates, area }) {
  const key = pickTemplateKey(record);
  const tpl = (templates && templates[key]) || DEFAULT_TEMPLATES[key];
  const fields = mergeFields(record, sender, area);
  return {
    subject: renderTemplate(tpl.subject, fields),
    body: renderTemplate(tpl.body, fields),
  };
}

export function mailtoUrl({ to, subject, body }) {
  const params = `subject=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(body || '')}`;
  return `mailto:${to || ''}?${params}`;
}
```

- [ ] **Step 4: Run `npm test`** — expect ALL tests PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat: pure pitch drafting + mailto logic with tests"`

---

### Task 2: Pitch Settings panel (sender profile + editable templates)

**Files:**
- Modify: `js/app.js`
- Modify: `index.html` (styles/markup only as needed)

**Interfaces:**
- Consumes: `DEFAULT_TEMPLATES` from `pitch.js`.
- Produces: `loadSender()`/`saveSender(obj)` (localStorage `bl_sender`, `{}` on missing/corrupt); `loadTemplates()`/`saveTemplates(obj)` (localStorage `bl_templates`, `{}` on missing/corrupt); `state.sender`, `state.templates`; a "Pitch settings" button in the header that opens a settings panel/modal.

- [ ] **Step 1: Invoke the `frontend-design` skill.** Match the ember/charcoal design; the settings surface should feel consistent with the key-gate panel.

- [ ] **Step 2: Storage wrappers + state** — add `loadSender()`/`saveSender()` and `loadTemplates()`/`saveTemplates()` (each wraps JSON parse in try/catch → `{}`). Initialize `state.sender = loadSender()` and `state.templates = loadTemplates()`.

- [ ] **Step 3: Header control** — add a "Pitch settings" button in the header (near "Change key"), with hover/focus-visible/active states.

- [ ] **Step 4: Settings panel** — a modal/panel with:
  - Sender fields: Your name, Your business, One-line offer, Link (portfolio/Calendly/phone). Each maps to `state.sender` keys `name`/`business`/`offer`/`link`.
  - Editable templates: for each of the three template keys, an editable Subject + Body textarea, pre-filled from `state.templates[key]` or `DEFAULT_TEMPLATES[key]`. A visible list of the available merge tokens. A per-template (or global) "Reset to default" that clears the override.
  - Save persists `state.sender` and `state.templates`; close returns to the app.
- [ ] **Step 5: Screenshot verification (2+ rounds).** Seed a dummy key to reach the app, open the settings panel, verify layout/fields/tokens legibility, edit + save + reopen to confirm persistence. Desktop + mobile. Do NOT commit any key-gate bypass. Stop the server when done and kill it (`netstat -ano | grep :3100` → `taskkill //PID <pid> //F`; note this project's running server is on 3100 — screenshot on a DIFFERENT port, e.g. `PORT=3200 node serve.mjs`, so you don't disturb the always-on instance).

- [ ] **Step 6: Commit** — `git commit -m "feat: pitch settings — sender profile and editable templates"`

---

### Task 3: Per-lead email in the data model + CSV Email column

**Files:**
- Modify: `js/leadLogic.js` (applyOutreach surfaces `email`; toCSV gains Email column)
- Modify: `test/leadLogic.test.js`

**Interfaces:**
- Produces: `applyOutreach` adds `email` (from `map[key].email` or `''`) alongside status/notes; `toCSV` header gains a trailing `Email` column and rows append `r.email`.

- [ ] **Step 1: Update the failing tests** — extend the existing `applyOutreach` test so a map entry with `email: 'a@b.com'` yields `record.email === 'a@b.com'`, and a record with no entry yields `email === ''`. Extend a `toCSV` test so the header ends `...,Status,Notes,Email` and a row with `email:'a@b.com'` contains `a@b.com`. Run `npm test` → FAIL.

- [ ] **Step 2: Implement** — in `applyOutreach`, add `email: entry.email || ''` to the returned record. In `toCSV`, append `'Email'` to `CSV_HEADER` (after `'Notes'`) and `r.email` to each row's cell array (after `r.notes`). Run `npm test` → PASS (expect 17 total: 15 prior + 2 new assertions folded into existing/added tests — confirm the exact count after writing).

- [ ] **Step 3: Commit** — `git commit -m "feat: per-lead email in outreach data and CSV export"`

---

### Task 4: Per-lead draft panel (mailto + copy)

**Files:**
- Modify: `js/app.js`
- Modify: `index.html` (styles/markup as needed)

**Interfaces:**
- Consumes: `buildPitch`, `mailtoUrl` from `pitch.js`; `outreachKey`, `setOutreachEntry` from `leadLogic.js`; `state.sender`, `state.templates`, `state.outreach`; the searched location (`area`).
- Produces: a per-row "Draft pitch" action opening a draft panel; recipient email persists to the lead's `bl_outreach` entry (`email`); "Open in email app" (mailto) + "Copy" actions.

- [ ] **Step 1: Invoke the `frontend-design` skill.** Match the design; the draft panel is a modal/drawer consistent with the settings panel from Task 2.

- [ ] **Step 2: "Draft pitch" button** — add one per results row (near the status/notes controls), with hover/focus-visible/active states. Clicking opens the draft panel for that record.

- [ ] **Step 3: Draft panel** — on open, compute `buildPitch({ record, sender: state.sender, templates: state.templates, area: <searched location> })` and populate:
  - An editable Subject input and Body textarea (pre-filled; the user can tweak before sending — edits are local to the panel session).
  - A recipient Email input, pre-filled from the lead's saved `email` (via the outreach map); on change, persist via `setOutreachEntry(state.outreach, outreachKey(record), { email })` + `saveOutreach` (and reflect it so the CSV Email column and re-opens see it).
  - If `state.sender` is empty (no name/business set), show a gentle inline hint linking to Pitch settings (so drafts aren't unsigned) — but still allow drafting.

- [ ] **Step 4: Send + copy actions**
  - "Open in email app": build `mailtoUrl({ to: emailInput, subject: subjectInput, body: bodyInput })` from the CURRENT (possibly edited) field values and open it (`window.location.href = url` or an anchor click).
  - "Copy pitch": copy the current subject + body to the clipboard (`navigator.clipboard.writeText`), with a brief "Copied" confirmation. This is the reliable path for DM/contact-form outreach.
  - Both buttons need hover/focus-visible/active states.

- [ ] **Step 5: Screenshot verification (2+ rounds)** — seed a dummy key + a few fake records (temporary, revert; no committed fake-data auto-load), set a sender profile, open the draft panel on a NO-WEBSITE lead and confirm the body merged the business name/category/your details, edit a field, verify the Copy confirmation, and verify the email input persists (reopen shows it). Verify a WEAK PRESENCE and a HAS SITE lead pick different templates. Desktop + mobile; no layout overflow. Screenshot on `PORT=3200` so the always-on server on 3100 is undisturbed; kill your screenshot server when done.

- [ ] **Step 6: Commit** — `git commit -m "feat: per-lead pitch draft panel with mailto send and copy"`

---

## Self-Review

- Pure pitch logic (templates, pick, merge, mailto), tested → Task 1. ✓
- Sender profile + editable templates, persisted → Task 2. ✓
- Per-lead email in data model + CSV → Task 3 (pure/tested). ✓
- Draft panel: build → edit → mailto/copy, recipient persisted → Task 4. ✓
- Send method = mailto + copy (user's choice); drafting = templates (user's choice); recipient = per-lead email field (user's choice). ✓
- No placeholders; pure logic shown in full with tests; UI tasks specify interfaces + behavior (frontend-design governs visuals, screenshots verify). ✓
- Type consistency: template keys, merge tokens, `buildPitch`/`mailtoUrl`/`mergeFields` signatures, and the `email` field are used identically across `pitch.js`, `leadLogic.js`, and `app.js`. ✓
- Guardrails + key-gate/no-fake-data restated per task; screenshots use PORT=3200 to avoid disturbing the always-on :3100 server. ✓
