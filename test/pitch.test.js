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
