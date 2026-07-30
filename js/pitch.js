// Pure pitch-drafting logic: default templates, template selection, merge-field
// substitution, and mailto URL building. No DOM, no localStorage, no network.

export const DEFAULT_TEMPLATES = {
  'no-website': {
    subject: '{business} — quick question about your website',
    body:
`Hi {business},

I was looking for {category}s in {area} and noticed {business} doesn't have a website yet — you're relying on your Google listing alone. For a {category}, that usually means losing calls to competitors who show up with a proper site.

I'm {myName} at {myBusiness}. I build clean, mobile-friendly websites for local businesses — {offer}. I'd be happy to put together a quick mockup for {business} at no cost so you can see what it'd look like.

Worth a short chat?

{myName}
{link}`,
  },
  'weak-presence': {
    subject: '{business} — a couple of easy online wins',
    body:
`Hi {business},

I came across {business} while looking at {category}s in {area}. Your online presence looks a little thin right now, which makes it harder for new customers to find and trust you.

I'm {myName} at {myBusiness} — {offer}. A few small changes (a proper site, better Google presence) usually pay for themselves fast for a {category}.

Happy to show you what I'd do, free. Interested?

{myName}
{link}`,
  },
  'has-site': {
    subject: '{business} — your website could be working harder',
    body:
`Hi {business},

I found {business} while looking at {category}s in {area} and took a look at your current website. A few things stood out that are likely costing you customers (it doesn't look great on phones, which is where most people will find you).

I'm {myName} at {myBusiness} — {offer}. I'd be glad to send over a quick before/after of what a refreshed site for {business} could look like, no charge.

Open to a quick look?

{myName}
{link}`,
  },
};

export function pickTemplateKey(record) {
  const tags = record.tags || [];
  if (tags.includes('NO WEBSITE')) return 'no-website';
  if (tags.includes('WEAK PRESENCE')) return 'weak-presence';
  return 'has-site';
}

function prettifyCategory(category) {
  if (!category) return 'business';
  return String(category).replace(/[-_]+/g, ' ').trim() || 'business';
}

export function mergeFields(record, sender, area) {
  const s = sender || {};
  return {
    business: record.name || 'there',
    category: prettifyCategory(record.category),
    area: area || 'your area',
    myName: s.name || '',
    myBusiness: s.business || '',
    offer: s.offer || '',
    link: s.link || '',
  };
}

export function renderTemplate(str, fields) {
  return String(str).replace(/\{(\w+)\}/g, (_, token) => {
    const value = fields[token];
    return value == null ? '' : String(value);
  });
}

export function buildPitch({ record, sender, templates, area }) {
  const key = pickTemplateKey(record);
  const tpl = (templates && templates[key]) || DEFAULT_TEMPLATES[key];
  const fields = mergeFields(record, sender, area);
  return {
    subject: renderTemplate(tpl.subject, fields),
    body: renderTemplate(tpl.body, fields),
  };
}

export function mailtoUrl({ to, subject, body }) {
  const params = `subject=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(body || '')}`;
  return `mailto:${to || ''}?${params}`;
}
