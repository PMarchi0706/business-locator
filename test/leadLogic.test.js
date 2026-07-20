import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreBusiness } from '../js/leadLogic.js';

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
