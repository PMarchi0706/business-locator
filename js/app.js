// Business Locator — UI shell: API key gate + search form (Task 6),
// results table with tag filters and column sorting (Task 7), the map
// (Task 8), and live Google Places search + CSV export (Task 9).

import {
  scoreBusiness, mapPlaceResult, toCSV,
  STATUSES, outreachKey, setOutreachEntry, applyOutreach,
} from './leadLogic.js';
import { DEFAULT_TEMPLATES, buildPitch, mailtoUrl } from './pitch.js';

const STORAGE_KEY = 'bl_google_api_key';
const OUTREACH_STORAGE_KEY = 'bl_outreach';
const SENDER_STORAGE_KEY = 'bl_sender';
const TEMPLATES_STORAGE_KEY = 'bl_templates';
const CUSTOM_CATEGORY_VALUE = '__custom__';
const MILES_TO_METERS = 1609.34;
const TEMPLATE_KEYS = ['no-website', 'weak-presence', 'has-site'];

// --- Outreach persistence (Task C) ---
//
// One JSON object in localStorage, keyed by outreachKey(record) (the Google
// Place ID, or a name|address fallback — see leadLogic.js). Tolerant of a
// missing key or corrupt JSON: both just fall back to an empty map rather
// than throwing during startup.
function loadOutreach() {
  try {
    const raw = localStorage.getItem(OUTREACH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveOutreach(map) {
  localStorage.setItem(OUTREACH_STORAGE_KEY, JSON.stringify(map));
}

// --- Pitch settings persistence (Pitch Drafting Task 2) ---
//
// Sender profile: { name, business, offer, link }. Templates: a sparse map —
// only keys the user has actually edited away from DEFAULT_TEMPLATES (see
// js/pitch.js) are present; buildPitch()/the settings panel fall back to the
// default for any key missing here. Both wrappers are tolerant of a missing
// key or corrupt JSON, same pattern as loadOutreach/saveOutreach above.
function loadSender() {
  try {
    const raw = localStorage.getItem(SENDER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveSender(obj) {
  localStorage.setItem(SENDER_STORAGE_KEY, JSON.stringify(obj || {}));
}

function loadTemplates() {
  try {
    const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveTemplates(obj) {
  localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(obj || {}));
}

export const CATEGORIES = [
  { value: 'plumber', label: 'Plumber' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'hair-salon', label: 'Hair Salon' },
  { value: 'dentist', label: 'Dentist' },
  { value: 'hvac', label: 'HVAC' },
  { value: 'landscaper', label: 'Landscaper' },
  { value: 'auto-repair', label: 'Auto Repair' },
  { value: 'gym', label: 'Gym' },
  { value: 'electrician', label: 'Electrician' },
  { value: 'roofer', label: 'Roofer' },
];

// --- Results table (Task 7) ---

// Tag order matches the priority scoreBusiness() pushes them in: hottest first.
export const TAGS = ['NO WEBSITE', 'NO SITE · CALLABLE', 'WEAK PRESENCE', 'HAS SITE — CHECK'];

// heat weight used only to pick the single "strongest" tag to headline a row's
// badge — scoreBusiness() itself already computed the row's numeric heat.
const TAG_WEIGHT = {
  'NO WEBSITE': 3,
  'NO SITE · CALLABLE': 3,
  'WEAK PRESENCE': 2,
  'HAS SITE — CHECK': 1,
};

// Color coding: NO WEBSITE / NO SITE · CALLABLE = ember (hot), WEAK PRESENCE =
// amber (warm/caution), HAS SITE — CHECK = teal (cool, lowest urgency).
const TAG_META = {
  'NO WEBSITE': {
    badge: 'border-ember/30 bg-ember/15 text-ember-bright',
    chip: 'border-ember bg-ember/20 text-ember-bright',
  },
  'NO SITE · CALLABLE': {
    badge: 'border-ember-dim/40 bg-ember-dim/20 text-ember',
    chip: 'border-ember-dim bg-ember-dim/25 text-ember',
  },
  'WEAK PRESENCE': {
    badge: 'border-amber/30 bg-amber/15 text-amber-bright',
    chip: 'border-amber bg-amber/20 text-amber-bright',
  },
  'HAS SITE — CHECK': {
    badge: 'border-teal/25 bg-teal/10 text-teal',
    chip: 'border-teal bg-teal/20 text-teal-bright',
  },
};

// Outreach status → color mapping (Task C). New reads neutral/unstarted;
// Contacted picks up the site's ember accent (an action has been taken);
// Interested is teal (positive momentum); Not a fit is a muted, dim red —
// distinct from ember so it never reads as "hot" — a closed-out negative;
// Closed is moss green — a calm, positive "done" that doesn't compete with
// the ember-hot signal badges in the first column.
const STATUS_META = {
  New: { select: 'border-white/15 bg-white/5 text-muted' },
  Contacted: { select: 'border-ember/35 bg-ember/15 text-ember-bright' },
  Interested: { select: 'border-teal/35 bg-teal/15 text-teal-bright' },
  'Not a fit': { select: 'border-rose/35 bg-rose/15 text-rose-bright' },
  Closed: { select: 'border-moss/35 bg-moss/15 text-moss-bright' },
};

const STATUS_SELECT_BASE =
  'status-select w-full min-w-[112px] cursor-pointer appearance-none rounded-full border px-3 py-1.5 pr-7 font-mono text-[11px] font-medium uppercase tracking-[0.05em] ' +
  'transition-[transform,box-shadow,background-color,border-color,color,filter] duration-150 ease-out hover:brightness-110 active:scale-[0.96] active:brightness-95 ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal';

function statusSelectClasses(status) {
  const meta = STATUS_META[status] || STATUS_META.New;
  return `${STATUS_SELECT_BASE} ${meta.select}`;
}

const NOTES_INPUT_CLASSES =
  'notes-input w-full min-w-[130px] rounded-lg border border-white/10 bg-ink/50 px-3 py-2 text-[12.5px] text-paper shadow-inner placeholder:text-muted/40 ' +
  'transition-colors duration-150 hover:border-white/20 hover:bg-ink/70 active:border-ember/50 active:bg-ink ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal';

function statusSelectHtml(record) {
  const key = outreachKey(record);
  const options = STATUSES.map((s) => (
    `<option value="${escapeHtml(s)}" ${s === record.status ? 'selected' : ''}>${escapeHtml(s)}</option>`
  )).join('');
  return `
    <div class="relative inline-block w-full">
      <select
        data-outreach-key="${escapeHtml(key)}"
        data-field="status"
        aria-label="Outreach status for ${escapeHtml(record.name)}"
        class="${statusSelectClasses(record.status)}"
      >${options}</select>
      <svg class="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 opacity-70" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </div>`;
}

function notesInputHtml(record) {
  const key = outreachKey(record);
  return `
    <input
      type="text"
      data-outreach-key="${escapeHtml(key)}"
      data-field="notes"
      value="${escapeHtml(record.notes)}"
      placeholder="notes — callback Fri…"
      aria-label="Notes for ${escapeHtml(record.name)}"
      class="${NOTES_INPUT_CLASSES}"
    />`;
}

const LINK_CLASSES =
  'inline-flex items-center gap-1 rounded-sm text-teal underline decoration-teal/40 underline-offset-4 ' +
  'transition-colors duration-150 hover:text-teal-bright hover:decoration-teal active:text-teal-bright/80 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal';

const DRAFT_PITCH_BTN_CLASSES =
  'draft-pitch-btn inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-amber/25 bg-amber/10 px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-amber-bright ' +
  'transition-[transform,box-shadow,background-color,border-color] duration-150 ease-out hover:border-amber/50 hover:bg-amber/20 active:scale-[0.96] active:bg-amber/25 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal';

function draftPitchButtonHtml(record) {
  const key = outreachKey(record);
  return `
    <button
      type="button"
      data-action="draft-pitch"
      data-outreach-key="${escapeHtml(key)}"
      aria-haspopup="dialog"
      aria-label="Draft pitch for ${escapeHtml(record.name)}"
      class="${DRAFT_PITCH_BTN_CLASSES}"
    >
      <svg class="h-3 w-3 flex-none" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M12.3 3.7 16.3 7.7 7 17H3v-4z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      Draft pitch
    </button>`;
}

// Module-scoped so Task 8 (map) and Task 9 (CSV export) can read the current
// filtered/sorted lead set without re-deriving it.
export const state = {
  records: [],          // full scored set from the last renderResults() call
  filterTag: 'All',
  statusFilter: 'All',  // outreach status filter — a second, independent axis from filterTag
  sortKey: 'heat',
  sortDir: 'desc',
  filteredRecords: [],  // currently visible rows — what Task 8/9 should consume
  hasSearched: false,   // true once a live search has actually run — distinguishes
                         // the first-run "No searches yet" empty state from a
                         // genuine zero-result search (FIX 2, code review follow-up)
  outreach: loadOutreach(), // { [outreachKey]: { status, notes } }, persisted to
                             // localStorage — see loadOutreach/saveOutreach above.
  sender: loadSender(),     // { name, business, offer, link } — see loadSender/saveSender above.
  templates: loadTemplates(), // sparse { [templateKey]: { subject, body } } overrides —
                               // see loadTemplates/saveTemplates above.
  lastSearchArea: '',       // the last submitted "location" search field, passed to
                             // buildPitch() as `area` (Pitch Drafting Task 4) — see
                             // handleSearchSubmit, which sets this alongside lastSearchParams.
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function telHref(phone) {
  return phone.replace(/[^\d+]/g, '');
}

// Defensive scheme allowlist for URLs coming out of Google's API responses
// (record.website / record.mapsUri) before they're written into an href.
// Google only ever returns http(s) URLs here, but this keeps a malformed or
// tampered value (e.g. "javascript:" or "data:") from ever being emitted as
// a clickable link — callers fall back to rendering it as plain, non-link
// text when this returns null.
function safeHref(url) {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) return url;
  return null;
}

function primaryTag(tags) {
  return tags.reduce((best, t) => (
    !best || TAG_WEIGHT[t] > TAG_WEIGHT[best] ? t : best
  ), null);
}

function compareRecords(a, b) {
  const { sortKey, sortDir } = state;
  if (sortKey === 'name') {
    const cmp = (a.name || '').toLowerCase().localeCompare((b.name || '').toLowerCase());
    return sortDir === 'asc' ? cmp : -cmp;
  }
  const av = a[sortKey];
  const bv = b[sortKey];
  const aNull = av == null;
  const bNull = bv == null;
  if (aNull && bNull) return 0;
  if (aNull) return 1; // nulls always sort last, regardless of direction
  if (bNull) return -1;
  const cmp = av - bv;
  return sortDir === 'asc' ? cmp : -cmp;
}

// Signal-tag filter + sort + outreach enrichment, WITHOUT the status filter
// applied yet. Exposed separately (rather than inlined in getVisibleRecords)
// so the status filter's option counts can reflect "how many of the
// currently tag-filtered rows have each status" — i.e. the counts update
// live as the tag chip selection changes, same as the tag chips' own counts
// reacting to context.
function getTagFilteredEnriched() {
  const base = state.filterTag === 'All'
    ? state.records
    : state.records.filter((r) => r.tags.includes(state.filterTag));
  const sorted = [...base].sort(compareRecords);
  // Re-derive status/notes from the persisted outreach map on every render —
  // this is what makes outreach survive a re-search or a filter/sort change:
  // state.outreach (not the record objects) is the single source of truth.
  return applyOutreach(sorted, state.outreach);
}

function getVisibleRecords() {
  const enriched = getTagFilteredEnriched();
  // Status filter is a second, independent axis from the signal-tag chips —
  // it can only be applied AFTER enrichment, since status lives on the
  // outreach map, not the raw record. Both filters compose: a row must pass
  // the tag filter (already applied above) AND match the selected status.
  return state.statusFilter === 'All'
    ? enriched
    : enriched.filter((r) => r.status === state.statusFilter);
}

function chipHtml(tag, count, active) {
  const label = tag === 'All' ? 'All' : tag;
  const activeClasses = tag === 'All'
    ? 'border-paper/30 bg-paper/10 text-paper'
    : `${TAG_META[tag].chip}`;
  const idleClasses = 'border-white/10 bg-ink/40 text-muted hover:border-white/25 hover:bg-ink/70 hover:text-paper';
  return `
    <button
      type="button"
      data-filter-tag="${escapeHtml(tag)}"
      aria-pressed="${active}"
      class="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] transition-[transform,box-shadow,background-color,border-color,color,filter] duration-150 ease-out hover:brightness-110 active:scale-[0.96] active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal ${active ? activeClasses : idleClasses}"
    >${escapeHtml(label)}<span class="rounded-full bg-black/20 px-1.5 py-0.5 text-[10px] ${active ? 'opacity-90' : 'opacity-70'}">${count}</span></button>`;
}

// Status filter select — a compact, labeled control kept visually distinct
// from the signal-tag chips above it (plain select vs. pill buttons, its own
// "Status" label, a hairline divider separating the two rows) so the two
// filter axes never read as one control. Neutral/muted styling (no per-
// status color) reinforces that this is a filter, not a status badge —
// STATUS_META coloring stays reserved for the per-row select in the table.
const STATUS_FILTER_SELECT_CLASSES =
  'w-full min-w-[168px] cursor-pointer appearance-none rounded-full border border-white/10 bg-ink/40 px-3.5 py-1.5 pr-8 font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-muted ' +
  'transition-[transform,box-shadow,background-color,border-color,color] duration-150 ease-out hover:border-teal/40 hover:bg-ink/70 hover:text-paper active:scale-[0.97] ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal';

function statusFilterHtml(enrichedRecords) {
  const options = ['All', ...STATUSES].map((s) => {
    const optCount = s === 'All'
      ? enrichedRecords.length
      : enrichedRecords.filter((r) => r.status === s).length;
    const label = s === 'All' ? 'All statuses' : s;
    return `<option value="${escapeHtml(s)}" ${state.statusFilter === s ? 'selected' : ''}>${escapeHtml(label)} (${optCount})</option>`;
  }).join('');
  return `
    <div class="flex items-center gap-2">
      <label for="status-filter-select" class="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted/70">Status</label>
      <div class="relative inline-block">
        <select
          id="status-filter-select"
          data-action="status-filter"
          aria-label="Filter results by outreach status"
          class="${STATUS_FILTER_SELECT_CLASSES}"
        >${options}</select>
        <svg class="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 opacity-70" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
    </div>`;
}

function sortHeaderHtml(label, key, align) {
  const active = state.sortKey === key;
  const dir = active ? state.sortDir : null;
  const arrow = dir === 'asc' ? '↑' : dir === 'desc' ? '↓' : '↕';
  const ariaSort = active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const justify = align === 'right' ? 'justify-end' : 'justify-start';
  return `
    <th scope="col" aria-sort="${ariaSort}" class="py-3 px-3 text-${align || 'left'}">
      <button
        type="button"
        data-sort-key="${key}"
        class="inline-flex ${justify} items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.1em] transition-colors duration-150 hover:text-paper active:text-teal-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal rounded-sm ${active ? 'text-paper' : 'text-muted'}"
      >${label}<span class="sort-arrow text-[10px] ${active ? 'text-ember-bright' : 'text-muted opacity-60'}">${arrow}</span></button>
    </th>`;
}

function plainHeaderHtml(label, align) {
  return `<th scope="col" class="py-3 px-3 text-${align || 'left'} font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">${label}</th>`;
}

function rowHtml(record) {
  const primary = primaryTag(record.tags);
  const secondary = record.tags.filter((t) => t !== primary);

  const phoneCell = record.phone
    ? `<a href="tel:${telHref(record.phone)}" class="${LINK_CLASSES}">${escapeHtml(record.phone)}</a>`
    : `<span class="text-muted">&mdash;</span>`;

  const websiteHref = safeHref(record.website);
  const websiteCell = websiteHref
    ? `<a href="${escapeHtml(websiteHref)}" target="_blank" rel="noopener" class="${LINK_CLASSES}">Open site &#8599;</a>`
    : `<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">NONE</span>`;

  const ratingCell = record.rating != null
    ? `${record.rating.toFixed(1)} <span class="text-muted">&#9733;</span>`
    : `<span class="text-muted">&mdash;</span>`;

  const reviewsCell = record.reviewCount != null ? record.reviewCount.toLocaleString('en-US') : '&mdash;';

  const mapsHref = safeHref(record.mapsUri);
  const mapsCell = mapsHref
    ? `<a href="${escapeHtml(mapsHref)}" target="_blank" rel="noopener" class="${LINK_CLASSES}">Open in Google Maps &#8599;</a>`
    : `<span class="text-muted">&mdash;</span>`;

  return `
    <tr class="group border-b border-white/5 transition-colors duration-150 last:border-0 hover:bg-white/[0.035]">
      <td class="py-4 pl-5 pr-3 align-top">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] ${TAG_META[primary].badge}">${escapeHtml(primary)}</span>
          ${secondary.map((t) => `<span class="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.04em] opacity-80 ${TAG_META[t].badge}">${escapeHtml(t)}</span>`).join('')}
        </div>
      </td>
      <td class="py-4 px-3 align-top">
        <p class="font-display text-[15px] font-medium leading-snug text-paper">${escapeHtml(record.name)}</p>
        <p class="mt-1 text-[12.5px] leading-snug text-muted">${escapeHtml(record.address || '—')}</p>
      </td>
      <td class="py-4 px-3 align-top whitespace-nowrap font-mono text-[13px]">${phoneCell}</td>
      <td class="py-4 px-3 align-top whitespace-nowrap font-mono text-[13px]">${websiteCell}</td>
      <td class="py-4 px-3 align-top text-right whitespace-nowrap font-mono text-[13px] text-paper">${ratingCell}</td>
      <td class="py-4 px-3 align-top text-right whitespace-nowrap font-mono text-[13px] text-muted">${reviewsCell}</td>
      <td class="py-4 px-3 align-top text-right whitespace-nowrap font-mono text-[13px]">${mapsCell}</td>
      <td class="py-4 px-3 align-top">${statusSelectHtml(record)}</td>
      <td class="py-4 px-3 align-top">${notesInputHtml(record)}</td>
      <td class="py-4 pl-3 pr-5 align-top min-w-[128px]">${draftPitchButtonHtml(record)}</td>
    </tr>`;
}

function emptyPanelHtml(title, body) {
  return `
    <div class="rounded-2xl border border-dashed border-white/10 bg-charcoal/40 p-10 text-center">
      <p class="font-display text-lg text-paper">${escapeHtml(title)}</p>
      <p class="mx-auto mt-2 max-w-sm text-[14px] leading-[1.7] text-muted">${escapeHtml(body)}</p>
    </div>`;
}

function resultsBlockHtml() {
  if (state.records.length === 0) {
    return state.hasSearched
      ? emptyPanelHtml(
          'No leads found',
          "That search didn't turn up any businesses. Try a broader area or a different category."
        )
      : emptyPanelHtml(
          'No searches yet',
          'Run a search above and qualifying leads will show up here, ranked by how strongly they need a website.'
        );
  }

  const chips = ['All', ...TAGS].map((tag) => {
    const count = tag === 'All'
      ? state.records.length
      : state.records.filter((r) => r.tags.includes(tag)).length;
    return chipHtml(tag, count, state.filterTag === tag);
  }).join('');

  const statusFilter = statusFilterHtml(getTagFilteredEnriched());

  const count = state.filteredRecords.length;
  const countLabel = `${count} lead${count === 1 ? '' : 's'}`;

  const tableOrEmpty = count === 0
    ? emptyPanelHtml('No leads match this filter', 'Try a different signal or status, or select "All" to see every result.')
    : `
      <div class="table-scroll overflow-x-auto rounded-2xl border border-white/5 bg-charcoal shadow-card">
        <table class="w-full min-w-[1260px] border-collapse text-left">
          <thead>
            <tr class="border-b border-white/10 bg-ink/30">
              ${plainHeaderHtml('Signal')}
              ${sortHeaderHtml('Business', 'name')}
              ${plainHeaderHtml('Phone')}
              ${plainHeaderHtml('Website')}
              ${sortHeaderHtml('Rating', 'rating', 'right')}
              ${sortHeaderHtml('Reviews', 'reviewCount', 'right')}
              ${plainHeaderHtml('Google Maps', 'right')}
              ${plainHeaderHtml('Status')}
              ${plainHeaderHtml('Notes')}
              ${plainHeaderHtml('Pitch')}
            </tr>
          </thead>
          <tbody>${state.filteredRecords.map(rowHtml).join('')}</tbody>
        </table>
      </div>`;

  const exportDisabled = count === 0;
  const exportBtn = `
    <button
      type="button"
      id="export-csv-btn"
      data-action="export-csv"
      ${exportDisabled ? 'disabled' : ''}
      class="inline-flex items-center gap-2 rounded-full border border-white/10 bg-ink/40 px-4 py-2 font-mono text-[12px] text-muted transition-[transform,box-shadow,background-color,border-color,color] duration-150 hover:border-teal/40 hover:text-teal active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/10 disabled:hover:text-muted disabled:active:scale-100"
    >
      <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M10 3v9.5m0 0 3.5-3.6M10 12.5 6.5 8.9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M4 14.5v1.2a1.3 1.3 0 0 0 1.3 1.3h9.4a1.3 1.3 0 0 0 1.3-1.3v-1.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      Export CSV
    </button>`;

  return `
    <p class="font-mono text-[12px] uppercase tracking-[0.18em] text-ember">Results</p>
    <div class="mt-3 flex flex-wrap items-center gap-2">${chips}</div>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-3">
      ${statusFilter}
      <div class="flex flex-wrap items-center gap-3">
        <p class="font-mono text-[12px] text-muted" role="status">${countLabel}</p>
        ${exportBtn}
      </div>
    </div>
    <div class="mt-4">${tableOrEmpty}</div>`;
}

function attachScrollFade() {
  const el = resultsSection.querySelector('.table-scroll');
  if (!el) return;
  const check = () => {
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    el.dataset.scrolledEnd = String(atEnd);
  };
  check();
  el.addEventListener('scroll', check, { passive: true });
}

function update() {
  state.filteredRecords = getVisibleRecords();
  resultsSection.innerHTML = resultsBlockHtml();
  attachScrollFade();
  // Keep the map in sync with whatever's currently visible in the table —
  // only bother re-rendering markers while the map panel is actually open.
  if (mapVisible) {
    renderMap(state.filteredRecords);
  }
}

export function applyFilter(tag) {
  state.filterTag = tag;
  update();
}

export function applyStatusFilter(status) {
  state.statusFilter = status;
  update();
}

function handleSortClick(key) {
  if (state.sortKey === key) {
    state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
  } else {
    state.sortKey = key;
    state.sortDir = key === 'name' ? 'asc' : 'desc';
  }
  update();
}

export function renderResults(records) {
  state.records = records.map((r) => ({ ...r, ...scoreBusiness(r) }));
  state.filterTag = 'All';
  state.statusFilter = 'All';
  state.sortKey = 'heat';
  state.sortDir = 'desc';
  update();
}

export function getApiKey() {
  return (localStorage.getItem(STORAGE_KEY) || '').trim();
}

export function saveApiKey(key) {
  localStorage.setItem(STORAGE_KEY, (key || '').trim());
}

// --- Map (Task 8) ---
//
// loadGoogleMaps() bootstraps the Google Maps JS SDK once and imports
// whichever libraries are requested, tracking per-library import state so a
// later call for a library that wasn't previously requested (e.g. Task 9
// calling loadGoogleMaps(['places'])) actually imports it instead of being
// silently swallowed by an already-resolved cache — see FIX 1 above.
//
// renderMap() is defensive end to end: no key, a bad key, a network hiccup,
// or any SDK exception all fall through to the same in-container fallback
// panel rather than a blank/broken map. Real pin rendering can only be
// confirmed once a live key exists (Task 9) — see task-8-report.md.

// Marker colors mirror the table badges' accent color per tag (TAG_META
// above), so the map and table read as one system.
const MARKER_COLORS = {
  'NO WEBSITE': '#FF8A42', // ember-bright — hottest
  'NO SITE · CALLABLE': '#E8752C', // ember (co-occurs with NO WEBSITE; primaryTag() never surfaces this one — see Task 7 notes)
  'WEAK PRESENCE': '#F0BE5C', // amber-bright
  'HAS SITE — CHECK': '#4FBDB0', // teal
};

const MAP_DEFAULT_CENTER = { lat: 39.8283, lng: -98.5795 }; // continental US, used when no records have coordinates
const MAP_DEFAULT_ZOOM = 4;
// Google's public placeholder Map ID for vector-map features (required by
// AdvancedMarkerElement). Swap for a real Map ID in Google Cloud Console if
// custom cloud-based map styling is ever wanted.
const MAP_ID = 'DEMO_MAP_ID';

// FIX 1 (Task 8 follow-up): the SDK bootstrap only needs injecting once per
// key, but WHICH libraries have actually been imported is tracked
// separately — a stale single-promise cache used to key only on the API
// key, so a later loadGoogleMaps(['places']) call after maps+marker were
// already loaded would hit that cache and silently skip importing 'places'.
// googleMapsBootstrapPromise resolves once window.google.maps exists for
// the current key; googleMapsImportedLibraries maps library name -> its
// own import promise, so each library is only ever imported once per key,
// independent of what else has already loaded.
let googleMapsLoadKey = null;
let googleMapsBootstrapPromise = null;
let googleMapsImportedLibraries = new Map();

// Google's SDK doesn't throw or reject anything on an invalid/restricted key
// — it loads fine over the network, then asynchronously renders its own grey
// "Oops! Something went wrong" box directly into the map div and calls this
// global hook. We register it once so an invalid key still degrades to our
// own fallback panel instead of Google's broken-looking default UI.
//
// mapsAuthFailure (Task 9) is a module-scoped flag set here and read by
// describeSearchError() below — a live Places search against a bad key
// doesn't reliably reject with wording we can pattern-match on, but this
// global hook fires reliably, so search errors check it first.
let mapsAuthFailure = false;
window.gm_authFailure = () => {
  mapsAuthFailure = true;
  googleMapsBootstrapPromise = null;
  googleMapsImportedLibraries = new Map();
  renderMapFallback(new Error('Google Maps auth failure (invalid or restricted API key).'));
};

// Injects Google's official inline bootstrap loader (unminified) once. This
// defines window.google.maps.importLibrary, which lazily loads whichever
// library each caller asks for — the mechanism Task 9 will reuse for
// 'places' without touching this function.
function injectGoogleMapsBootstrap(apiKey) {
  if (window.google?.maps?.importLibrary) return;
  ((g) => {
    let h, a, k;
    const p = 'The Google Maps JavaScript API';
    const c = 'google', l = 'importLibrary', q = '__ib__';
    const m = document;
    let b = window;
    b = b[c] || (b[c] = {});
    const d = b.maps || (b.maps = {});
    const r = new Set();
    const e = new URLSearchParams();
    const u = () => h || (h = new Promise(async (f, n) => {
      a = m.createElement('script');
      e.set('libraries', [...r] + '');
      for (k in g) e.set(k.replace(/[A-Z]/g, (t) => '_' + t[0].toLowerCase()), g[k]);
      e.set('callback', c + '.maps.' + q);
      a.src = `https://maps.${c}apis.com/maps/api/js?` + e;
      d[q] = f;
      a.onerror = () => (h = n(Error(p + ' could not load.')));
      a.nonce = m.querySelector('script[nonce]')?.nonce || '';
      m.head.append(a);
    }));
    d[l] ? console.warn(p + ' only loads once. Ignoring:', g) : (d[l] = (f, ...n) => r.add(f) && u().then(() => d[l](f, ...n)));
  })({ key: apiKey, v: 'weekly' });
}

// Idempotent per (key, library): re-requesting a library already imported
// for the current key resolves fast off the cached per-library promise;
// requesting a library that hasn't been imported yet for this key actually
// imports it, even if the bootstrap script/other libraries already loaded.
// If the key changes (e.g. via "Change key") all tracked state resets, so
// the next call starts a fresh bootstrap + import from scratch. Rejects
// immediately, without touching the DOM, when no key is stored — callers
// decide how to degrade.
export function loadGoogleMaps(libraries = ['maps', 'marker']) {
  const key = getApiKey();
  if (!key) {
    return Promise.reject(new Error('missing-api-key'));
  }

  if (googleMapsLoadKey !== key) {
    googleMapsLoadKey = key;
    googleMapsBootstrapPromise = null;
    googleMapsImportedLibraries = new Map();
  }

  if (!googleMapsBootstrapPromise) {
    googleMapsBootstrapPromise = (async () => {
      injectGoogleMapsBootstrap(key);
      return google.maps;
    })().catch((err) => {
      googleMapsBootstrapPromise = null; // allow a retry (e.g. after the user fixes the key)
      throw err;
    });
  }

  for (const lib of libraries) {
    if (googleMapsImportedLibraries.has(lib)) continue; // already imported (or importing) for this key
    const importPromise = googleMapsBootstrapPromise
      .then(() => google.maps.importLibrary(lib))
      .catch((err) => {
        googleMapsImportedLibraries.delete(lib); // allow a retry of just this library
        throw err;
      });
    googleMapsImportedLibraries.set(lib, importPromise);
  }

  return Promise.all(libraries.map((lib) => googleMapsImportedLibraries.get(lib)))
    .then(() => google.maps);
}

let gmap = null;
let mapCanvasEl = null;
let mapMarkers = [];
let mapInfoWindow = null;

function mapPinIconSvg() {
  return `
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 2.5C6.96 2.5 4.5 4.96 4.5 8c0 4.5 5.5 9.5 5.5 9.5s5.5-5 5.5-9.5c0-3.04-2.46-5.5-5.5-5.5z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" />
      <circle cx="10" cy="8" r="1.9" stroke="currentColor" stroke-width="1.4" />
    </svg>`;
}

function renderMapFallback(reason) {
  gmap = null;
  mapCanvasEl = null;
  mapMarkers = [];
  mapInfoWindow = null;

  const missingKey = !getApiKey();
  const title = missingKey ? 'Map needs your Google API key' : 'Map unavailable';
  const body = missingKey
    ? 'Add a key with the Maps JavaScript API enabled to see color-coded pins here.'
    : "Google Maps couldn't load right now — double-check your API key and connection, then reopen the map.";

  mapEl.innerHTML = `
    <div class="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <span class="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-ink/40 text-ember/70">
        ${mapPinIconSvg()}
      </span>
      <p class="font-display text-base text-paper">${escapeHtml(title)}</p>
      <p class="max-w-xs text-[13px] leading-[1.7] text-muted">${escapeHtml(body)}</p>
    </div>`;

  if (reason) console.warn('Business Locator map:', reason);
}

// FIX 3 (Task 8 follow-up): zero geocoded records (no records at all, or
// none with valid lat/lng) used to fall through to a technically-working
// but visually blank basemap with no pins. Show the same empty-state
// treatment as renderMapFallback() instead, so the map panel never reads as
// broken/empty-by-accident. Tears down the current canvas/map instance just
// like renderMapFallback() does, so the next renderMap() call with records
// rebuilds a fresh map via ensureMapCanvas() — that's how the map "restores
// to normal" once there's something to plot again.
function renderMapEmpty() {
  gmap = null;
  mapCanvasEl = null;
  mapMarkers = [];
  mapInfoWindow = null;

  mapEl.innerHTML = `
    <div class="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <span class="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-ink/40 text-teal/70">
        ${mapPinIconSvg()}
      </span>
      <p class="font-display text-base text-paper">No leads to plot</p>
      <p class="max-w-xs text-[13px] leading-[1.7] text-muted">Nothing in the current filter has a mappable location. Try a different tag, or run a new search.</p>
    </div>`;
}

function ensureMapCanvas() {
  if (mapCanvasEl && mapEl.contains(mapCanvasEl)) return;
  mapEl.innerHTML = '';
  mapCanvasEl = document.createElement('div');
  mapCanvasEl.className = 'h-full w-full';
  mapEl.appendChild(mapCanvasEl);
}

function clearMapMarkers() {
  mapMarkers.forEach((m) => { m.map = null; });
  mapMarkers = [];
}

function mapInfoWindowHtml(record, tag) {
  const color = MARKER_COLORS[tag] || MARKER_COLORS['HAS SITE — CHECK'];
  const phone = record.phone ? escapeHtml(record.phone) : 'No phone on file';
  return `
    <div style="font-family:'Space Grotesk',sans-serif;color:#12151A;min-width:170px;">
      <p style="margin:0 0 4px;font-weight:600;font-size:14px;line-height:1.3;">${escapeHtml(record.name)}</p>
      <p style="margin:0 0 6px;font-size:10.5px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:${color};">${escapeHtml(tag)}</p>
      <p style="margin:0;font-size:12.5px;">${phone}</p>
    </div>`;
}

// FIX 4 (Task 8 follow-up): module-scoped sequence token guarding against
// overlapping renderMap() calls (e.g. rapid filter clicks while a previous
// call is still awaiting the SDK/library load). Each call claims the next
// number; after every await, a call whose number no longer matches the
// latest-issued one knows a newer call has superseded it and bails out
// without touching gmap/mapMarkers/the DOM.
let renderMapSeq = 0;

// Renders one marker per record with finite lat/lng, colored by its
// strongest tag; fits bounds to the markers. Zero geocoded records shows the
// empty-state panel (FIX 3) instead of a blank basemap. Falls back to
// renderMapFallback() on any load/SDK error so a missing/invalid key never
// shows a broken map. Stale/superseded calls bail out (FIX 4) — see
// renderMapSeq above.
export async function renderMap(records) {
  const mySeq = ++renderMapSeq;

  const withLocation = (records || []).filter(
    (r) => Number.isFinite(r.lat) && Number.isFinite(r.lng)
  );

  if (withLocation.length === 0) {
    renderMapEmpty();
    return;
  }

  let maps;
  try {
    maps = await loadGoogleMaps();
  } catch (err) {
    if (mySeq !== renderMapSeq) return; // a newer renderMap() call superseded this one
    renderMapFallback(err);
    return;
  }
  if (mySeq !== renderMapSeq) return; // superseded while awaiting the SDK load

  try {
    const { Map } = await maps.importLibrary('maps');
    const { AdvancedMarkerElement, PinElement } = await maps.importLibrary('marker');
    if (mySeq !== renderMapSeq) return; // superseded while awaiting the libraries

    ensureMapCanvas();
    if (!gmap) {
      gmap = new Map(mapCanvasEl, {
        center: MAP_DEFAULT_CENTER,
        zoom: MAP_DEFAULT_ZOOM,
        mapId: MAP_ID,
        clickableIcons: false,
      });
      mapInfoWindow = new google.maps.InfoWindow();
    }

    clearMapMarkers();

    const bounds = new google.maps.LatLngBounds();

    withLocation.forEach((record) => {
      const tag = primaryTag(record.tags || []);
      const color = MARKER_COLORS[tag] || MARKER_COLORS['HAS SITE — CHECK'];
      const pin = new PinElement({
        background: color,
        borderColor: 'rgba(18,21,26,0.55)',
        glyphColor: 'rgba(18,21,26,0.85)',
      });
      const marker = new AdvancedMarkerElement({
        map: gmap,
        position: { lat: record.lat, lng: record.lng },
        content: pin.element,
        title: record.name,
      });
      marker.addListener('click', () => {
        mapInfoWindow.setContent(mapInfoWindowHtml(record, tag));
        mapInfoWindow.open({ anchor: marker, map: gmap });
      });
      mapMarkers.push(marker);
      bounds.extend({ lat: record.lat, lng: record.lng });
    });

    if (withLocation.length === 1) {
      gmap.setCenter(bounds.getCenter());
      gmap.setZoom(13);
    } else {
      gmap.fitBounds(bounds, 48);
    }
  } catch (err) {
    if (mySeq !== renderMapSeq) return; // superseded — don't clobber a newer call's map with a fallback
    renderMapFallback(err);
  }
}

// --- DOM refs ---
const keyGate = document.getElementById('key-gate');
const mainApp = document.getElementById('main-app');
const keyForm = document.getElementById('key-form');
const keyInput = document.getElementById('key-input');
const keyToggleVisibility = document.getElementById('key-toggle-visibility');
const keyError = document.getElementById('key-error');
const changeKeyBtn = document.getElementById('change-key-btn');

// Pitch settings modal (Pitch Drafting Task 2)
const pitchSettingsBtn = document.getElementById('pitch-settings-btn');
const pitchSettingsModal = document.getElementById('pitch-settings-modal');
const pitchSettingsCloseBtn = document.getElementById('pitch-settings-close-btn');
const pitchSettingsCancelBtn = document.getElementById('pitch-settings-cancel-btn');
const pitchSettingsSaveBtn = document.getElementById('pitch-settings-save-btn');
const senderNameInput = document.getElementById('sender-name-input');
const senderBusinessInput = document.getElementById('sender-business-input');
const senderOfferInput = document.getElementById('sender-offer-input');
const senderLinkInput = document.getElementById('sender-link-input');

// Draft pitch modal (Pitch Drafting Task 4)
const draftPitchModal = document.getElementById('draft-pitch-modal');
const draftPitchCloseBtn = document.getElementById('draft-pitch-close-btn');
const draftPitchCancelBtn = document.getElementById('draft-pitch-cancel-btn');
const draftPitchCopyBtn = document.getElementById('draft-pitch-copy-btn');
const draftPitchMailtoBtn = document.getElementById('draft-pitch-mailto-btn');
const draftPitchOpenSettingsBtn = document.getElementById('draft-pitch-open-settings-btn');
const draftPitchBusinessNameEl = document.getElementById('draft-pitch-business-name');
const draftPitchSignalBadgeEl = document.getElementById('draft-pitch-signal-badge');
const draftPitchMetaEl = document.getElementById('draft-pitch-meta');
const draftPitchSenderHint = document.getElementById('draft-pitch-sender-hint');
const draftPitchEmailInput = document.getElementById('draft-pitch-email-input');
const draftPitchSubjectInput = document.getElementById('draft-pitch-subject-input');
const draftPitchBodyTextarea = document.getElementById('draft-pitch-body-textarea');
const draftPitchCopyConfirmEl = document.getElementById('draft-pitch-copy-confirm');

const categorySelect = document.getElementById('category-select');
const categoryCustom = document.getElementById('category-custom');
const radiusSlider = document.getElementById('radius-slider');
const radiusValueEl = document.getElementById('radius-value');
const radiusMetersEl = document.getElementById('radius-meters');
const searchForm = document.getElementById('search-form');
const searchStatus = document.getElementById('search-status');
const searchSubmitBtn = document.getElementById('search-submit-btn');
const searchSubmitSpinner = document.getElementById('search-submit-spinner');
const searchSubmitLabel = document.getElementById('search-submit-label');
const searchErrorEl = document.getElementById('search-error');
const searchErrorTextEl = document.getElementById('search-error-text');
const locationInput = document.getElementById('location-input');
const resultsSection = document.getElementById('results');

const mapEl = document.getElementById('map');
const mapToggleBtn = document.getElementById('map-toggle-btn');
const mapToggleLabel = document.getElementById('map-toggle-label');

let statusTimer = null;
let mapVisible = false;

function setMapVisible(visible) {
  mapVisible = visible;
  mapEl.classList.toggle('hidden', !visible);
  mapToggleBtn.setAttribute('aria-expanded', String(visible));
  mapToggleLabel.textContent = visible ? 'Hide map' : 'Show map';
  if (visible) {
    renderMap(state.filteredRecords);
  }
}

function handleMapToggleClick() {
  setMapVisible(!mapVisible);
}

function populateCategories() {
  categorySelect.innerHTML = '';
  for (const cat of CATEGORIES) {
    const opt = document.createElement('option');
    opt.value = cat.value;
    opt.textContent = cat.label;
    categorySelect.appendChild(opt);
  }
  const customOpt = document.createElement('option');
  customOpt.value = CUSTOM_CATEGORY_VALUE;
  customOpt.textContent = 'Other (type your own)';
  categorySelect.appendChild(customOpt);
}

function updateRadiusDisplay() {
  const min = Number(radiusSlider.min);
  const max = Number(radiusSlider.max);
  const miles = Number(radiusSlider.value);
  const meters = Math.round(miles * MILES_TO_METERS);
  radiusValueEl.textContent = String(miles);
  radiusMetersEl.textContent = meters.toLocaleString('en-US');
  const pct = ((miles - min) / (max - min)) * 100;
  radiusSlider.style.setProperty('--fill', `${pct}%`);
}

function toggleKeyVisibility() {
  const isHidden = keyInput.type === 'password';
  keyInput.type = isHidden ? 'text' : 'password';
  keyToggleVisibility.textContent = isHidden ? 'Hide' : 'Show';
  keyToggleVisibility.setAttribute('aria-label', isHidden ? 'Hide API key' : 'Show API key');
  keyToggleVisibility.setAttribute('aria-pressed', String(isHidden));
  keyInput.focus({ preventScroll: true });
}

function handleCategoryChange() {
  const isCustom = categorySelect.value === CUSTOM_CATEGORY_VALUE;
  categoryCustom.classList.toggle('hidden', !isCustom);
  if (isCustom) categoryCustom.focus();
}

function showGate() {
  keyInput.value = getApiKey();
  keyError.classList.add('hidden');
  keyGate.classList.remove('hidden');
  mainApp.classList.add('hidden');
  window.requestAnimationFrame(() => keyInput.focus());
}

function showApp() {
  keyGate.classList.add('hidden');
  mainApp.classList.remove('hidden');
}

function renderInitialState() {
  if (getApiKey()) {
    showApp();
  } else {
    showGate();
  }
}

function handleKeySubmit(event) {
  event.preventDefault();
  const value = keyInput.value.trim();
  if (!value) {
    keyError.textContent = 'Enter a key to continue — see the setup guide if you need one.';
    keyError.classList.remove('hidden');
    keyInput.focus();
    return;
  }

  const previousKey = getApiKey();
  saveApiKey(value);

  // FIX 2 (Task 8 follow-up): Google's bootstrap loader binds the API key
  // into the injected <script> the FIRST time it's injected (see
  // injectGoogleMapsBootstrap) — swapping localStorage's key afterward
  // doesn't re-authenticate an already-loaded SDK. Since users will often
  // enter a bad key once and fix it via "Change key", a genuine key CHANGE
  // (there was a different key stored before) needs a full reload so the
  // next SDK load picks up the corrected key. First-time entry (no prior
  // key) doesn't need this — nothing has loaded yet. Reload only happens
  // AFTER the new key is persisted above.
  if (previousKey && previousKey !== value) {
    location.reload();
    return;
  }

  showApp();
}

// --- Live search + CSV export (Task 9) ---

// FINDING: with an invalid/restricted key, google.maps.importLibrary('places')
// and Place.searchByText() were observed (via a dummy key against real
// Google infra) to neither resolve nor reject — they hang indefinitely once
// the SDK's internal auth check has failed (the same failure gm_authFailure
// reports for the map). Without this guard the search button would stay
// stuck on "Searching…" forever with no way to recover but a page reload.
const SEARCH_TIMEOUT_MS = 20000;

function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timer));
}

const PLACES_PAGE_SIZE = 20;
const PLACES_MAX_RESULTS = 60;
const PLACES_FIELDS = [
  'displayName', 'formattedAddress', 'nationalPhoneNumber', 'websiteURI',
  'rating', 'userRatingCount', 'location', 'googleMapsURI', 'primaryType', 'id',
];

let isSearching = false;
let lastSearchParams = { location: '', category: '' };

function setSearching(searching) {
  isSearching = searching;
  searchSubmitBtn.disabled = searching;
  searchSubmitSpinner.classList.toggle('hidden', !searching);
  searchSubmitLabel.textContent = searching ? 'Searching…' : 'Find businesses';
}

function clearSearchError() {
  searchErrorEl.classList.add('hidden');
  searchErrorTextEl.textContent = '';
}

function showSearchError(message) {
  searchErrorTextEl.textContent = message;
  searchErrorEl.classList.remove('hidden');
}

function showSearchStatus(message) {
  searchStatus.textContent = message;
  searchStatus.classList.remove('opacity-0');
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    searchStatus.classList.add('opacity-0');
  }, 4000);
}

// Translates whatever a failed search throws into one human-readable line —
// callers never see a raw exception message. Checked in priority order:
// a missing key (shouldn't normally happen behind the gate, but defensive),
// the gm_authFailure global hook (see above — the SDK doesn't reject
// searches the same way it fails map loads, so this flag is the reliable
// signal for a bad/restricted key), then pattern-matching common Google
// error text, then a generic network/unknown fallback.
function describeSearchError(err) {
  if (mapsAuthFailure) {
    mapsAuthFailure = false;
    return "Your API key was rejected by Google. Double-check it under \"Change key\", and make sure the Places API (New), Maps JavaScript API, and Geocoding API are all enabled for it.";
  }

  const message = String(err && err.message ? err.message : err || '');

  if (message === 'missing-api-key') {
    return 'No API key found — reload the page and enter your Google API key to search.';
  }
  if (message === 'search-timeout') {
    return "Google didn't respond in time. This can happen with an invalid API key or a slow connection — double-check your key under \"Change key\" and try again.";
  }
  if (/REQUEST_DENIED|InvalidKey|ApiNotActivated|not authorized|PERMISSION_DENIED/i.test(message)) {
    return "Your API key was rejected by Google. Double-check it under \"Change key\", and make sure the Places API (New) is enabled for it.";
  }
  if (/OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|quota/i.test(message)) {
    return "You've hit your Google API quota. Check your billing/quota settings in Google Cloud Console, then try again shortly.";
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You appear to be offline. Check your connection and try again.';
  }
  return "Couldn't reach Google Places right now. Check your connection and API key, then try again.";
}

// Best-effort center point for locationBias — Text Search ranks by the
// textQuery itself and doesn't strictly enforce a radius, but biasing toward
// a geocoded center nudges results toward the chosen area. Any failure here
// (bad geocode, library hiccup) is swallowed by the caller; search still
// proceeds on the text query alone.
async function geocodeLocation(locationText) {
  const maps = await loadGoogleMaps(['geocoding']);
  const { Geocoder } = await maps.importLibrary('geocoding');
  const geocoder = new Geocoder();
  const { results } = await geocoder.geocode({ address: locationText });
  const loc = results && results[0] && results[0].geometry && results[0].geometry.location;
  if (!loc) return null;
  const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
  const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

// Runs the Places (New) Text Search and normalizes results via
// leadLogic.mapPlaceResult(). Follows a next-page handle if the SDK response
// happens to expose one (feature-detected — the JS SDK's searchByText
// pagination surface isn't consistently documented across versions), up to
// ~60 results total; otherwise returns the single page of up to 20, which is
// an accepted outcome per the task spec.
async function fetchPlaces({ location, category, radiusMeters, Place }) {
  const request = {
    textQuery: `${category} in ${location}`,
    fields: PLACES_FIELDS,
    maxResultCount: PLACES_PAGE_SIZE,
  };

  try {
    const center = await geocodeLocation(location);
    if (center) {
      request.locationBias = { center, radius: radiusMeters };
    }
  } catch (err) {
    console.warn('Business Locator: location bias geocode failed, continuing without it.', err);
  }

  const allPlaces = [];
  let response = await Place.searchByText(request);
  allPlaces.push(...(response.places || []));

  while (
    allPlaces.length < PLACES_MAX_RESULTS &&
    response &&
    typeof response.hasNextPage === 'function' &&
    response.hasNextPage()
  ) {
    response = await response.nextPage();
    allPlaces.push(...((response && response.places) || []));
  }

  return allPlaces.slice(0, PLACES_MAX_RESULTS).map(mapPlaceResult);
}

async function handleSearchSubmit(event) {
  event.preventDefault();
  if (isSearching) return;

  const location = locationInput.value.trim();
  const rawCategory = categorySelect.value === CUSTOM_CATEGORY_VALUE
    ? categoryCustom.value.trim()
    : categorySelect.value;
  const category = categorySelect.value === CUSTOM_CATEGORY_VALUE
    ? rawCategory
    : (CATEGORIES.find((c) => c.value === rawCategory) || {}).label || rawCategory;
  const radiusMeters = Math.round(Number(radiusSlider.value) * MILES_TO_METERS);

  clearSearchError();
  setSearching(true);
  lastSearchParams = { location, category };
  state.lastSearchArea = location;

  try {
    const records = await withTimeout((async () => {
      await loadGoogleMaps(['places']);
      const { Place } = await google.maps.importLibrary('places');
      return fetchPlaces({ location, category, radiusMeters, Place });
    })(), SEARCH_TIMEOUT_MS, 'search-timeout');

    state.hasSearched = true;

    if (records.length === 0) {
      renderResults([]);
      showSearchError('No businesses found for that search — try a broader area or different category.');
      return;
    }

    renderResults(records); // scores, sorts by heat, and (if the map is open) re-renders it via update()
    showSearchStatus(`Found ${records.length} lead${records.length === 1 ? '' : 's'} for "${category}" near ${location}.`);
  } catch (err) {
    console.error('Business Locator search failed:', err);
    showSearchError(describeSearchError(err));
  } finally {
    setSearching(false);
  }
}

function sanitizeFilenamePart(value) {
  const slug = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'search';
}

function handleExportCsv() {
  if (state.filteredRecords.length === 0) return;
  const csv = toCSV(state.filteredRecords);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const filename = `leads-${sanitizeFilenamePart(lastSearchParams.location)}-${sanitizeFilenamePart(lastSearchParams.category)}.csv`;
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Debounce timers for notes writes, one per outreach key, so rapid keystrokes
// don't hammer localStorage — see handleResultsInput below.
const notesDebounceTimers = new Map();
const NOTES_DEBOUNCE_MS = 300;

// Status changes persist immediately: compute the outreach key, merge the
// patch into state.outreach (pure — setOutreachEntry returns a new map),
// save it, then re-style just this <select> in place. Crucially this does
// NOT call update()/re-render the table, so a notes field mid-edit elsewhere
// in the table never loses focus because of a status change on another row.
function handleResultsChange(event) {
  const statusFilterSelect = event.target.closest('[data-action="status-filter"]');
  if (statusFilterSelect) {
    applyStatusFilter(statusFilterSelect.value);
    return;
  }
  const select = event.target.closest('[data-field="status"]');
  if (!select) return;
  const key = select.dataset.outreachKey;
  const status = select.value;
  state.outreach = setOutreachEntry(state.outreach, key, { status });
  saveOutreach(state.outreach);
  select.className = statusSelectClasses(status);

  // FIX 1 (status-filter contract, tracker-D follow-up): if a status filter
  // is active and this row's new status no longer matches it, the row must
  // disappear immediately rather than staying visible until the next full
  // update(). Recompute filteredRecords so the map/CSV/count stay correct,
  // then remove just this <tr> via targeted DOM surgery — deliberately NOT
  // calling update() (full innerHTML rebuild) here, to stay symmetric with
  // the notes-input handler above, which must never rebuild the table. A
  // status <select> change has no caret to lose, but keeping both handlers
  // rebuild-free keeps this fix minimal and low-risk.
  state.filteredRecords = getVisibleRecords();
  if (state.statusFilter !== 'All' && status !== state.statusFilter) {
    const row = select.closest('tr');
    if (row) row.remove();
    const countEl = resultsSection.querySelector('[role="status"]');
    if (countEl) {
      const count = state.filteredRecords.length;
      countEl.textContent = `${count} lead${count === 1 ? '' : 's'}`;
    }
    // If that was the last visible row, fall back to a full render so the
    // "No leads match this filter" empty state replaces the (now-empty)
    // table rather than leaving a bare <tbody>.
    if (state.filteredRecords.length === 0) {
      update();
    }
  }
}

// Notes persist on a debounce (~300ms after the user stops typing) and,
// critically, never trigger a table rebuild — only state.outreach and
// localStorage are touched. Because the table is rendered via innerHTML,
// rebuilding it on every keystroke would tear down and recreate the <input>
// the user is actively typing into, dropping focus/caret position. Skipping
// the rebuild here is what keeps focus intact.
function handleResultsInput(event) {
  const input = event.target.closest('[data-field="notes"]');
  if (!input) return;
  const key = input.dataset.outreachKey;
  const notes = input.value;
  window.clearTimeout(notesDebounceTimers.get(key));
  notesDebounceTimers.set(key, window.setTimeout(() => {
    state.outreach = setOutreachEntry(state.outreach, key, { notes });
    saveOutreach(state.outreach);
    notesDebounceTimers.delete(key);
  }, NOTES_DEBOUNCE_MS));
}

// --- Pitch settings panel (Pitch Drafting Task 2) ---
//
// A modal for the sender profile + per-signal template overrides. Editing
// happens entirely in the DOM; nothing touches state.sender/state.templates
// until Save is clicked, so Cancel/close/backdrop-click/Escape always
// discards in-progress edits cleanly — reopening re-populates from the last
// saved state. "Reset to default" only rewrites that template's two form
// fields back to DEFAULT_TEMPLATES; it's Save's job to actually drop the
// override (see handleSavePitchSettings below), so a reset that's never
// saved has no effect on persisted state, same as any other unsaved edit.
function templateFieldEl(key, field) {
  return document.getElementById(`tpl-${key}-${field}`);
}

function populatePitchSettingsForm() {
  senderNameInput.value = state.sender.name || '';
  senderBusinessInput.value = state.sender.business || '';
  senderOfferInput.value = state.sender.offer || '';
  senderLinkInput.value = state.sender.link || '';

  for (const key of TEMPLATE_KEYS) {
    const tpl = (state.templates && state.templates[key]) || DEFAULT_TEMPLATES[key];
    templateFieldEl(key, 'subject').value = tpl.subject;
    templateFieldEl(key, 'body').value = tpl.body;
  }
}

function openPitchSettings() {
  populatePitchSettingsForm();
  pitchSettingsModal.classList.remove('hidden');
  window.requestAnimationFrame(() => senderNameInput.focus());
}

function closePitchSettings() {
  pitchSettingsModal.classList.add('hidden');
  pitchSettingsBtn.focus({ preventScroll: true });
}

function handleResetTemplate(key) {
  const def = DEFAULT_TEMPLATES[key];
  if (!def) return;
  templateFieldEl(key, 'subject').value = def.subject;
  templateFieldEl(key, 'body').value = def.body;
}

// Persists the sender profile as-is, and persists templates as a SPARSE
// override map: a template whose current subject+body exactly match
// DEFAULT_TEMPLATES[key] (whether the user never touched it, or touched it
// and then hit Reset) is simply omitted, so it keeps following the default
// going forward — this is what makes Reset-then-Save behave like a true
// reset rather than freezing in today's default text.
function handleSavePitchSettings() {
  state.sender = {
    name: senderNameInput.value.trim(),
    business: senderBusinessInput.value.trim(),
    offer: senderOfferInput.value.trim(),
    link: senderLinkInput.value.trim(),
  };
  saveSender(state.sender);

  const nextTemplates = {};
  for (const key of TEMPLATE_KEYS) {
    const subject = templateFieldEl(key, 'subject').value;
    const body = templateFieldEl(key, 'body').value;
    const def = DEFAULT_TEMPLATES[key];
    if (subject !== def.subject || body !== def.body) {
      nextTemplates[key] = { subject, body };
    }
  }
  state.templates = nextTemplates;
  saveTemplates(state.templates);

  closePitchSettings();
}

function handlePitchSettingsModalClick(event) {
  if (event.target === pitchSettingsModal) {
    closePitchSettings();
    return;
  }
  const resetBtn = event.target.closest('[data-action="reset-template"]');
  if (resetBtn) {
    handleResetTemplate(resetBtn.dataset.templateKey);
  }
}

// --- Draft pitch panel (Pitch Drafting Task 4) ---
//
// currentDraftRecord tracks which lead the open panel belongs to, so the
// email-input "change" handler and the mailto/copy actions all know which
// outreach entry to read/write — set on open, cleared on close.
// draftPitchTriggerEl remembers whichever per-row "Draft pitch" button
// opened the panel, so focus returns there on close (same pattern as
// closePitchSettings() returning focus to pitchSettingsBtn).
let currentDraftRecord = null;
let draftPitchTriggerEl = null;
let draftPitchCopyTimer = null;

function findRecordByKey(key) {
  const found = state.filteredRecords.find((r) => outreachKey(r) === key)
    || state.records.find((r) => outreachKey(r) === key)
    || null;
  if (!found) {
    console.warn('Draft pitch: no record found for outreach key', key);
  }
  return found;
}

function senderIsEmpty(sender) {
  return !(sender && (sender.name || '').trim()) && !(sender && (sender.business || '').trim());
}

function openDraftPanel(record, triggerEl) {
  currentDraftRecord = record;
  draftPitchTriggerEl = triggerEl || null;

  const primary = primaryTag(record.tags || []) || 'HAS SITE — CHECK';
  draftPitchBusinessNameEl.textContent = record.name || 'Untitled lead';
  draftPitchSignalBadgeEl.textContent = primary;
  draftPitchSignalBadgeEl.className = `inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] ${TAG_META[primary].badge}`;
  draftPitchMetaEl.textContent = record.address || '';

  draftPitchSenderHint.classList.toggle('hidden', !senderIsEmpty(state.sender));

  const area = state.lastSearchArea || '';
  const { subject, body } = buildPitch({ record, sender: state.sender, templates: state.templates, area });
  draftPitchSubjectInput.value = subject;
  draftPitchBodyTextarea.value = body;

  // Read the recipient email straight from state.outreach (the single
  // source of truth) rather than record.email — the table row this record
  // came from isn't rebuilt on an email edit (see handleDraftEmailChange),
  // so a stale row object could otherwise show an outdated address here.
  const key = outreachKey(record);
  const savedEmail = (state.outreach[key] && state.outreach[key].email) || record.email || '';
  draftPitchEmailInput.value = savedEmail;

  window.clearTimeout(draftPitchCopyTimer);
  draftPitchCopyConfirmEl.classList.add('hidden');

  draftPitchModal.classList.remove('hidden');
  window.requestAnimationFrame(() => draftPitchEmailInput.focus());
}

function closeDraftPanel() {
  draftPitchModal.classList.add('hidden');
  currentDraftRecord = null;
  window.clearTimeout(draftPitchCopyTimer);
  draftPitchCopyConfirmEl.classList.add('hidden');
  const returnFocusEl = draftPitchTriggerEl && document.contains(draftPitchTriggerEl)
    ? draftPitchTriggerEl
    : null;
  draftPitchTriggerEl = null;
  if (returnFocusEl) {
    returnFocusEl.focus({ preventScroll: true });
  }
}

function handleDraftEmailChange() {
  if (!currentDraftRecord) return;
  const email = draftPitchEmailInput.value.trim();
  const key = outreachKey(currentDraftRecord);
  state.outreach = setOutreachEntry(state.outreach, key, { email });
  saveOutreach(state.outreach);

  // Recompute filteredRecords so the map/CSV/count stay correct — mirrors
  // the status-change handler above. A just-typed email must be reflected
  // in state.filteredRecords immediately, since the user may export CSV
  // right after editing it here without triggering any other update().
  state.filteredRecords = getVisibleRecords();
}

function handleDraftMailto() {
  const url = mailtoUrl({
    to: draftPitchEmailInput.value.trim(),
    subject: draftPitchSubjectInput.value,
    body: draftPitchBodyTextarea.value,
  });
  window.location.href = url;
}

function showDraftCopyConfirmation() {
  window.clearTimeout(draftPitchCopyTimer);
  draftPitchCopyConfirmEl.classList.remove('hidden');
  draftPitchCopyTimer = window.setTimeout(() => {
    draftPitchCopyConfirmEl.classList.add('hidden');
  }, 1500);
}

function legacyCopyToClipboard(text) {
  const tempTextarea = document.createElement('textarea');
  tempTextarea.value = text;
  tempTextarea.style.position = 'fixed';
  tempTextarea.style.opacity = '0';
  document.body.appendChild(tempTextarea);
  tempTextarea.select();
  try {
    document.execCommand('copy');
  } finally {
    tempTextarea.remove();
  }
}

async function handleDraftCopy() {
  const text = `Subject: ${draftPitchSubjectInput.value}\n\n${draftPitchBodyTextarea.value}`;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      legacyCopyToClipboard(text);
    }
    showDraftCopyConfirmation();
  } catch (err) {
    console.warn('Business Locator: copy to clipboard failed.', err);
  }
}

function handleDraftPitchOpenSettings() {
  closeDraftPanel();
  openPitchSettings();
}

function handleDraftPitchModalClick(event) {
  if (event.target === draftPitchModal) {
    closeDraftPanel();
  }
}

function handleGlobalModalKeydown(event) {
  if (event.key !== 'Escape') return;
  if (!draftPitchModal.classList.contains('hidden')) {
    closeDraftPanel();
    return;
  }
  if (!pitchSettingsModal.classList.contains('hidden')) {
    closePitchSettings();
  }
}

function handleResultsClick(event) {
  const sortBtn = event.target.closest('[data-sort-key]');
  if (sortBtn) {
    handleSortClick(sortBtn.dataset.sortKey);
    return;
  }
  const chip = event.target.closest('[data-filter-tag]');
  if (chip) {
    applyFilter(chip.dataset.filterTag);
    return;
  }
  const exportBtn = event.target.closest('[data-action="export-csv"]');
  if (exportBtn && !exportBtn.disabled) {
    handleExportCsv();
    return;
  }
  const draftBtn = event.target.closest('[data-action="draft-pitch"]');
  if (draftBtn) {
    const key = draftBtn.dataset.outreachKey;
    const record = findRecordByKey(key);
    if (record) openDraftPanel(record, draftBtn);
  }
}

populateCategories();
updateRadiusDisplay();
handleCategoryChange();
renderInitialState();
// No fake data on load — the table/map only ever populate from a live
// search (handleSearchSubmit below). This renders the "No searches yet"
// empty state.
renderResults([]);

keyForm.addEventListener('submit', handleKeySubmit);
keyToggleVisibility.addEventListener('click', toggleKeyVisibility);
changeKeyBtn.addEventListener('click', showGate);
categorySelect.addEventListener('change', handleCategoryChange);
radiusSlider.addEventListener('input', updateRadiusDisplay);
searchForm.addEventListener('submit', handleSearchSubmit);
resultsSection.addEventListener('click', handleResultsClick);
resultsSection.addEventListener('change', handleResultsChange);
resultsSection.addEventListener('input', handleResultsInput);
mapToggleBtn.addEventListener('click', handleMapToggleClick);

pitchSettingsBtn.addEventListener('click', openPitchSettings);
pitchSettingsCloseBtn.addEventListener('click', closePitchSettings);
pitchSettingsCancelBtn.addEventListener('click', closePitchSettings);
pitchSettingsSaveBtn.addEventListener('click', handleSavePitchSettings);
pitchSettingsModal.addEventListener('click', handlePitchSettingsModalClick);

draftPitchCloseBtn.addEventListener('click', closeDraftPanel);
draftPitchCancelBtn.addEventListener('click', closeDraftPanel);
draftPitchModal.addEventListener('click', handleDraftPitchModalClick);
draftPitchEmailInput.addEventListener('change', handleDraftEmailChange);
draftPitchMailtoBtn.addEventListener('click', handleDraftMailto);
draftPitchCopyBtn.addEventListener('click', handleDraftCopy);
draftPitchOpenSettingsBtn.addEventListener('click', handleDraftPitchOpenSettings);

document.addEventListener('keydown', handleGlobalModalKeydown);
