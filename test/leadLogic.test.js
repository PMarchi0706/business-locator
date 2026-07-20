import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreBusiness, mapPlaceResult } from '../js/leadLogic.js';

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
