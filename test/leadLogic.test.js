import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreBusiness, mapPlaceResult, toCSV, STATUSES, outreachKey, setOutreachEntry, applyOutreach } from '../js/leadLogic.js';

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
    id: 'places/ChIJ123',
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
  assert.equal(r.id, 'places/ChIJ123');
});

test('missing fields become null', () => {
  const r = mapPlaceResult({ displayName: 'No Site Co' });
  assert.equal(r.website, null);
  assert.equal(r.phone, null);
  assert.equal(r.rating, null);
  assert.equal(r.reviewCount, null);
  assert.equal(r.id, null);
});

test('csv header and a row', () => {
  const csv = toCSV([{
    name: 'Joe Plumbing', category: 'plumber', address: '1 Main St',
    phone: '555-0100', website: null, rating: 4.2, reviewCount: 33,
    tags: ['NO WEBSITE'], heat: 3, mapsUri: 'https://maps.google.com/?cid=1',
  }]);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'Name,Category,Address,Phone,Website,Rating,Reviews,Tags,Heat,Google Maps,Status,Notes,Email');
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

test('csv guards against formula injection', () => {
  const csv = toCSV([{
    name: '=Ace Plumbing', category: null, address: null,
    phone: '+1 555-0100', website: null, rating: null, reviewCount: null,
    tags: [], heat: 0, mapsUri: null,
  }]);
  const row = csv.trim().split('\n')[1];
  const cells = row.split(',');
  assert.equal(cells[0], "'=Ace Plumbing");
  assert.equal(cells[3], "'+1 555-0100");
});

test('csv includes status and notes columns', () => {
  const csv = toCSV([{
    name: 'Joe Plumbing', category: 'plumber', address: '1 Main St',
    phone: '555-0100', website: null, rating: 4.2, reviewCount: 33,
    tags: ['NO WEBSITE'], heat: 3, mapsUri: 'https://maps.google.com/?cid=1',
    status: 'Contacted', notes: 'called Tue',
  }]);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'Name,Category,Address,Phone,Website,Rating,Reviews,Tags,Heat,Google Maps,Status,Notes,Email');
  assert.ok(lines[1].includes('Contacted'));
  assert.ok(lines[1].includes('called Tue'));
});

test('csv includes email column', () => {
  const csv = toCSV([{
    name: 'Joe Plumbing', category: 'plumber', address: '1 Main St',
    phone: '555-0100', website: null, rating: 4.2, reviewCount: 33,
    tags: ['NO WEBSITE'], heat: 3, mapsUri: 'https://maps.google.com/?cid=1',
    status: 'Contacted', notes: 'called Tue', email: 'a@b.com',
  }]);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'Name,Category,Address,Phone,Website,Rating,Reviews,Tags,Heat,Google Maps,Status,Notes,Email');
  assert.ok(lines[1].includes('a@b.com'));
});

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

test('applyOutreach enriches records with status/notes/email and defaults', () => {
  const records = [{ id: 'places/abc', name: 'X', address: 'Y' }, { id: 'places/def', name: 'Z', address: 'W' }];
  const map = { 'places/abc': { status: 'Interested', notes: 'called', email: 'a@b.com' } };
  const [a, b] = applyOutreach(records, map);
  assert.equal(a.status, 'Interested');
  assert.equal(a.notes, 'called');
  assert.equal(a.email, 'a@b.com');
  assert.equal(b.status, 'New');
  assert.equal(b.notes, '');
  assert.equal(b.email, '');
});
