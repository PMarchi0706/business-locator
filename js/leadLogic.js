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
    id: place.id ?? null,
  };
}

const CSV_HEADER = ['Name','Category','Address','Phone','Website','Rating','Reviews','Tags','Heat','Google Maps','Status','Notes','Email'];

// Leading =, +, -, @, tab, or CR make Excel/Google Sheets treat the cell as
// a formula (CSV formula injection). Prefixing with an apostrophe forces
// text interpretation — the standard mitigation — before the existing
// quote/comma/newline escaping runs.
function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function toCSV(records) {
  const rows = records.map((r) => [
    r.name, r.category, r.address, r.phone,
    r.website ?? 'NONE', r.rating, r.reviewCount,
    (r.tags || []).join(';'), r.heat, r.mapsUri,
    r.status, r.notes, r.email,
  ].map(csvCell).join(','));
  return [CSV_HEADER.join(','), ...rows].join('\n');
}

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
    return { ...r, status: entry.status || 'New', notes: entry.notes || '', email: entry.email || '' };
  });
}
