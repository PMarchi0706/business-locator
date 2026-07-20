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
