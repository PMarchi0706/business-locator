// Business Locator — UI shell: API key gate + search form (Task 6).
// Live searching, results rendering, and the map are wired in later tasks.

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

populateCategories();
updateRadiusDisplay();
handleCategoryChange();
renderInitialState();

keyForm.addEventListener('submit', handleKeySubmit);
keyToggleVisibility.addEventListener('click', toggleKeyVisibility);
changeKeyBtn.addEventListener('click', showGate);
categorySelect.addEventListener('change', handleCategoryChange);
radiusSlider.addEventListener('input', updateRadiusDisplay);
searchForm.addEventListener('submit', handleSearchSubmit);
