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
  };
}
