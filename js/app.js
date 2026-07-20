// Business Locator — UI shell: API key gate + search form (Task 6),
// results table with tag filters and column sorting (Task 7).
// Live searching and the map are wired in later tasks (9 and 8).

import { scoreBusiness } from './leadLogic.js';

const STORAGE_KEY = 'bl_google_api_key';
const CUSTOM_CATEGORY_VALUE = '__custom__';
const MILES_TO_METERS = 1609.34;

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

const LINK_CLASSES =
  'inline-flex items-center gap-1 rounded-sm text-teal underline decoration-teal/40 underline-offset-4 ' +
  'transition-colors duration-150 hover:text-teal-bright hover:decoration-teal active:text-teal-bright/80 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal';

// Hard-coded sample leads so the table is renderable/testable before live
// Google data exists. Covers every tag scoreBusiness() can produce:
//   Riverside Plumbing  -> NO WEBSITE + NO SITE · CALLABLE (has a phone)
//   Blue Ridge Auto     -> NO WEBSITE only (no phone on file)
//   Sunset Nail Studio  -> WEAK PRESENCE + HAS SITE — CHECK (site, but thin reviews)
//   Maple & Co. Bakery  -> HAS SITE — CHECK only (strong presence)
//   Golden Gate HVAC    -> NO WEBSITE + WEAK PRESENCE (no phone, thin reviews)
// TASK 9 TODO: replace SAMPLE_RECORDS with normalized live results from
// leadLogic.mapPlaceResult() and call renderResults(liveRecords) instead.
const SAMPLE_RECORDS = [
  {
    name: 'Riverside Plumbing Co.',
    address: '4420 Riverside Dr, Boise, ID 83714',
    phone: '(208) 555-0142',
    website: null,
    rating: 4.6,
    reviewCount: 58,
    lat: 43.6535, lng: -116.2415,
    mapsUri: 'https://www.google.com/maps/search/?api=1&query=Riverside+Plumbing+Co+Boise+ID',
    category: 'Plumber',
  },
  {
    name: 'Blue Ridge Auto Repair',
    address: '812 Vista Ave, Boise, ID 83705',
    phone: null,
    website: null,
    rating: 4.2,
    reviewCount: 31,
    lat: 43.5985, lng: -116.2146,
    mapsUri: 'https://www.google.com/maps/search/?api=1&query=Blue+Ridge+Auto+Repair+Boise+ID',
    category: 'Auto Repair',
  },
  {
    name: 'Sunset Nail Studio',
    address: '2210 W State St, Boise, ID 83702',
    phone: '(208) 555-0198',
    website: 'https://sunsetnailstudio.example.com',
    rating: 3.3,
    reviewCount: 5,
    lat: 43.6187, lng: -116.2312,
    mapsUri: 'https://www.google.com/maps/search/?api=1&query=Sunset+Nail+Studio+Boise+ID',
    category: 'Nail Salon',
  },
  {
    name: 'Maple & Co. Bakery',
    address: '917 N 8th St, Boise, ID 83702',
    phone: '(208) 555-0176',
    website: 'https://mapleandcobakery.example.com',
    rating: 4.8,
    reviewCount: 212,
    lat: 43.6225, lng: -116.2038,
    mapsUri: 'https://www.google.com/maps/search/?api=1&query=Maple+%26+Co+Bakery+Boise+ID',
    category: 'Bakery',
  },
  {
    name: 'Golden Gate HVAC',
    address: '5510 Overland Rd, Boise, ID 83705',
    phone: null,
    website: null,
    rating: 3.1,
    reviewCount: 3,
    lat: 43.5891, lng: -116.2564,
    mapsUri: 'https://www.google.com/maps/search/?api=1&query=Golden+Gate+HVAC+Boise+ID',
    category: 'HVAC',
  },
];

// Module-scoped so Task 8 (map) and Task 9 (CSV export) can read the current
// filtered/sorted lead set without re-deriving it.
export const state = {
  records: [],          // full scored set from the last renderResults() call
  filterTag: 'All',
  sortKey: 'heat',
  sortDir: 'desc',
  filteredRecords: [],  // currently visible rows — what Task 8/9 should consume
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function telHref(phone) {
  return phone.replace(/[^\d+]/g, '');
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

function getVisibleRecords() {
  const base = state.filterTag === 'All'
    ? state.records
    : state.records.filter((r) => r.tags.includes(state.filterTag));
  return [...base].sort(compareRecords);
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
      class="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] transition-[transform,box-shadow,background-color,border-color,color] duration-150 ease-out active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal ${active ? activeClasses : idleClasses}"
    >${escapeHtml(label)}<span class="rounded-full bg-black/20 px-1.5 py-0.5 text-[10px] ${active ? 'opacity-90' : 'opacity-70'}">${count}</span></button>`;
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

  const websiteCell = record.website
    ? `<a href="${escapeHtml(record.website)}" target="_blank" rel="noopener" class="${LINK_CLASSES}">Open site &#8599;</a>`
    : `<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">NONE</span>`;

  const ratingCell = record.rating != null
    ? `${record.rating.toFixed(1)} <span class="text-muted">&#9733;</span>`
    : `<span class="text-muted">&mdash;</span>`;

  const reviewsCell = record.reviewCount != null ? String(record.reviewCount) : '&mdash;';

  const mapsCell = record.mapsUri
    ? `<a href="${escapeHtml(record.mapsUri)}" target="_blank" rel="noopener" class="${LINK_CLASSES}">Open in Google Maps &#8599;</a>`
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
      <td class="py-4 pl-3 pr-5 align-top text-right whitespace-nowrap font-mono text-[13px]">${mapsCell}</td>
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
    return emptyPanelHtml(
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

  const count = state.filteredRecords.length;
  const countLabel = `${count} lead${count === 1 ? '' : 's'}`;

  const tableOrEmpty = count === 0
    ? emptyPanelHtml('No leads match this filter', 'Try a different tag, or select "All" to see every result.')
    : `
      <div class="table-scroll overflow-x-auto rounded-2xl border border-white/5 bg-charcoal shadow-card">
        <table class="w-full min-w-[900px] border-collapse text-left">
          <thead>
            <tr class="border-b border-white/10 bg-ink/30">
              ${plainHeaderHtml('Signal')}
              ${sortHeaderHtml('Business', 'name')}
              ${plainHeaderHtml('Phone')}
              ${plainHeaderHtml('Website')}
              ${sortHeaderHtml('Rating', 'rating', 'right')}
              ${sortHeaderHtml('Reviews', 'reviewCount', 'right')}
              ${plainHeaderHtml('Google Maps', 'right')}
            </tr>
          </thead>
          <tbody>${state.filteredRecords.map(rowHtml).join('')}</tbody>
        </table>
      </div>`;

  return `
    <p class="font-mono text-[12px] uppercase tracking-[0.18em] text-ember">Results</p>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap gap-2">${chips}</div>
      <p class="font-mono text-[12px] text-muted" role="status">${countLabel}</p>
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
}

export function applyFilter(tag) {
  state.filterTag = tag;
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

// --- DOM refs ---
const keyGate = document.getElementById('key-gate');
const mainApp = document.getElementById('main-app');
const keyForm = document.getElementById('key-form');
const keyInput = document.getElementById('key-input');
const keyToggleVisibility = document.getElementById('key-toggle-visibility');
const keyError = document.getElementById('key-error');
const changeKeyBtn = document.getElementById('change-key-btn');

const categorySelect = document.getElementById('category-select');
const categoryCustom = document.getElementById('category-custom');
const radiusSlider = document.getElementById('radius-slider');
const radiusValueEl = document.getElementById('radius-value');
const radiusMetersEl = document.getElementById('radius-meters');
const searchForm = document.getElementById('search-form');
const searchStatus = document.getElementById('search-status');
const locationInput = document.getElementById('location-input');
const resultsSection = document.getElementById('results');

let statusTimer = null;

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
  saveApiKey(value);
  showApp();
}

function handleSearchSubmit(event) {
  event.preventDefault();

  const location = locationInput.value.trim();
  const category = categorySelect.value === CUSTOM_CATEGORY_VALUE
    ? categoryCustom.value.trim()
    : categorySelect.value;
  const radiusMeters = Math.round(Number(radiusSlider.value) * MILES_TO_METERS);

  const params = { location, category, radiusMeters };
  console.log('Business Locator search:', params);

  searchStatus.textContent = `Logged to console — ${location || 'no location'} · ${category || 'no category'} · ${radiusMeters.toLocaleString('en-US')} m`;
  searchStatus.classList.remove('opacity-0');
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    searchStatus.classList.add('opacity-0');
  }, 4000);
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
  }
}

populateCategories();
updateRadiusDisplay();
handleCategoryChange();
renderInitialState();
// TASK 9 TODO: SAMPLE_RECORDS stands in for live Google results — replace
// this call with renderResults(liveRecords) once search is wired up.
renderResults(SAMPLE_RECORDS);

keyForm.addEventListener('submit', handleKeySubmit);
keyToggleVisibility.addEventListener('click', toggleKeyVisibility);
changeKeyBtn.addEventListener('click', showGate);
categorySelect.addEventListener('change', handleCategoryChange);
radiusSlider.addEventListener('input', updateRadiusDisplay);
searchForm.addEventListener('submit', handleSearchSubmit);
resultsSection.addEventListener('click', handleResultsClick);
