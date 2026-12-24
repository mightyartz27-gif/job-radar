import test from 'node:test'; import assert from 'node:assert/strict';
import { eligibility, parsePlace } from '../site/lib/geo.js';
import { analyse } from '../site/lib/analyse.js';
import { classifyRole, seniority, yearsRequired } from '../site/lib/roles.js';
import { salaryFromText } from '../site/lib/salary.js';
import { languageNeeds, detectLang } from '../site/lib/lang.js';
import { plain, titleKey } from '../site/lib/text.js';
const el = (location, workplace, description = '', x = {}) => eligibility({ location, workplace, description, ...x }).cls;

test('remote alone is never worldwide', () => {
  assert.equal(el('Remote', 'remote'), 'unclear');
  assert.equal(el('Remote - US', 'remote'), 'regional');
  assert.equal(el('Remote, Europe', 'remote'), 'regional');
  assert.equal(el('Anywhere in the US', 'remote'), 'regional');
  assert.equal(el('Germany', 'remote'), 'regional');
});
test('worldwide and regions that include Tunisia', () => {
  assert.equal(el('Worldwide', 'remote'), 'worldwide');
  assert.equal(el('Anywhere in the World', 'remote'), 'worldwide');
  assert.equal(el('Remote - EMEA', 'remote'), 'international');
  assert.equal(el('', 'remote', '', { allowedCountries: ['Tunisia', 'France', 'Germany'] }), 'international');
  assert.equal(el('', 'remote', '', { allowedCountries: [] }), 'worldwide');
  assert.equal(el('Tunis, Tunisia', 'onsite'), 'local');
});
test('a residence rule in the text beats a worldwide label', () => {
  assert.equal(el('Worldwide', 'remote', 'Candidates must be based in the United States.'), 'regional');
  assert.equal(el('Remote', 'remote', 'You must be located in the EU or the UK to be considered.'), 'regional');
});
test('visa and relocation wording', () => {
  assert.equal(el('Berlin, Germany', 'hybrid', 'We offer visa sponsorship and a relocation package.'), 'sponsor');
  assert.equal(el('Berlin, Germany', 'hybrid', 'Relocation support to Berlin is available.'), 'relocation');
  assert.equal(el('Berlin, Germany', 'hybrid', 'We are unable to sponsor visas for this role.'), 'restricted');
  assert.equal(el('London, UK', 'onsite', 'You must have the right to work in the UK.'), 'restricted');
  assert.equal(el('London, UK', 'onsite', 'We do not offer relocation assistance. Visa sponsorship is not available.'), 'restricted');
  assert.equal(el('Austin, TX', 'onsite', 'Must be authorized to work in the United States without sponsorship.'), 'restricted');
  assert.equal(el('Berlin', 'onsite', 'Great team and snacks.'), 'unclear');
});
test('wording that is not an offer', () => {
  assert.equal(el('Amsterdam', 'onsite', 'We can sponsor visas, if you are already based in the Netherlands.'), 'restricted');
  assert.equal(el('Singapore', 'onsite', 'Work with card schemes including Visa or Mastercard and BIN sponsorship support.'), 'unclear');
  assert.equal(el('San Mateo, CA', 'onsite', 'The Company may not be able to employ candidates for this role who require work authorization sponsorship.'), 'restricted');
  assert.equal(el('Worldwide', 'remote', 'If you are a California resident, we may collect information.'), 'worldwide');
  assert.equal(el('Cape Town, South Africa', 'remote'), 'regional');
  assert.equal(el('Dubai', 'onsite', 'Join our team.'), 'able');
  assert.equal(el('London', 'onsite', 'Join our team.', { licensed: { GB: 'Example Ltd' } }), 'able');
});
test('places', () => {
  assert.deepEqual(parsePlace('Germany').countries, ['DE']);
  assert.deepEqual(parsePlace('Austin, TX').countries, ['US']);
  assert.deepEqual(parsePlace('Nashville, TN').countries, ['US']);
  assert.deepEqual(parsePlace('Berlin, DE').countries, ['DE']);
  assert.deepEqual(parsePlace('CA - Canada').countries, ['CA']);
  assert.deepEqual(parsePlace('Atlanta, Georgia').countries, ['US']);
  assert.deepEqual(parsePlace('join us in Dubai').countries, ['AE']);
});
test('roles', () => {
  const c = (t, d) => classifyRole(t, d)?.category ?? null;
  assert.equal(c('Senior UX/UI Designer (m/w/d)'), 'ux-ui');
  assert.equal(c('Senior Product Designer, Payments'), 'product');
  assert.equal(c('UI/UX Artist - Paper.io 2'), 'game-ui');
  assert.equal(c('Senior UX Designer, Marketing'), 'ux');
  assert.equal(c('Lead UI Designer'), 'ui');
  assert.equal(c('Senior Frontend Engineer, Discovery UX'), null);
  assert.equal(c('Software Engineering Manager, Engine UI'), null);
  assert.equal(c('Sound Designer'), null);
  assert.equal(c('Mechanical Designer'), null);
  assert.equal(c('Director, Product Management - Design Systems'), null);
  assert.equal(c('Product Designer', 'You will design furniture in SolidWorks and work with injection moulding suppliers. '.repeat(6)), null);
  assert.equal(c('Senior Designer', 'Figma. UX. UI. User flows. Wireframes and usability.'), 'ux-ui');
  assert.equal(c('Web Designer (Part time)'), 'web');
  assert.equal(seniority('Senior Product Designer'), 'senior'); assert.equal(seniority('UI/UX Designer [Stage PFE]'), 'intern');
  assert.equal(yearsRequired('You have 5+ years of experience in product design.'), 5);
  assert.equal(yearsRequired('Founded 12 years ago. We want 3-5 years experience designing apps.'), 3);
});
test('no graphic, 3D, brand or illustration jobs', () => {
  const j = { title: '2D Character Artist', company: 'X', location: 'Worldwide', workplace: 'remote', url: 'https://x.y', description: '' };
  assert.equal(analyse(j), null); assert.equal(analyse(j, { game: true }), null);
  for (const t of ['Graphic Designer', '3D Artist', 'Brand Designer', 'Illustrator', 'Designer Produit / Mobilier']) assert.equal(classifyRole(t), null, t);
  assert.equal(classifyRole('Graphic Designer UI/UX').category, 'ux-ui');
  assert.equal(classifyRole('Senior 3D Environment Artist'), null); assert.equal(classifyRole('VFX Artist'), null);
  assert.equal(analyse({ ...j, title: 'Something else' }, { any: true }).geo.cls, 'worldwide');
});
test('salary', () => {
  const s = t => { const r = salaryFromText(t); return r && [r.min, r.max, r.cur, r.per]; };
  assert.deepEqual(s('Pay: €65,000 – €80,000 per year'), [65000, 80000, 'EUR', 'year']);
  assert.deepEqual(s('65.000 € bis 80.000 €'), [65000, 80000, 'EUR', 'year']);
  assert.deepEqual(s('$120K - $150K'), [120000, 150000, 'USD', 'year']);
  assert.deepEqual(s('€70-85k gross'), [70000, 85000, 'EUR', 'year']);
  assert.deepEqual(s('$40 - $60 per hour'), [40, 60, 'USD', 'hour']);
  assert.equal(s('We raised $20 - $30 million'), null); assert.equal(s('10-15 people'), null);
});
test('languages', () => {
  assert.equal(languageNeeds('Fluent German and English skills are required.')[0].level, 'required');
  assert.equal(languageNeeds('German is a plus.')[0].level, 'plus');
  assert.equal(detectLang('Wir suchen eine Person, die mit uns die Produkte gestaltet und für das Team arbeitet. '.repeat(4)), 'de');
});
test('text', () => {
  assert.equal(plain('&lt;p&gt;Hi &amp;amp; bye&lt;/p&gt;&lt;ul&gt;&lt;li&gt;One&lt;/li&gt;&lt;/ul&gt;'), 'Hi & bye\n\n• One');
  assert.equal(titleKey('Sr. UX Designer (m/w/d)'), titleKey('Senior UX Designer'));
});

test('Tunisian boards and Jobgether places', async () => {
  const { shortTitle, jobgetherPlace } = await import('../pipeline/sources.mjs');
  assert.equal(shortTitle('Product designer confirmé(e) (H/F) – UX/UI, Figma, fintech / Tunis'), 'Product designer confirmé(e)');
  assert.equal(shortTitle('UI/UX designer (H/F) – Figma, hybride / Tunis'), 'UI/UX designer');
  assert.equal(shortTitle('Designer UX (H/F)'), 'Designer UX');
  assert.equal(jobgetherPlace('Europe, European Union, EMEA, Spain'), 'Spain');
  assert.equal(jobgetherPlace('Anywhere, APAC, Peru'), 'Worldwide');
  assert.equal(jobgetherPlace('European Union, EMEA'), 'European Union');
  assert.equal(jobgetherPlace('EMEA'), 'EMEA');
  assert.equal(el('Ariana, Tunisie', 'hybrid'), 'local');
  assert.equal(el('Tunis, Tunisie', 'remote'), 'local');
  assert.equal(detectLang('Vi söker dig som är en UX-designer och som vill jobba med att utveckla våra digitala tjänster. Du kommer att arbeta i ett team med utvecklare och det är viktigt att du har erfarenhet av design. Hos oss får du en trygg anställning med goda förmåner och ett varierande arbete.'), 'sv');
});

test('daily feed files', async () => {
  const { readFeed } = await import('../pipeline/sources.mjs');
  assert.equal(readFeed('does-not-exist').length, 0);
});

test('new boards: AFJV, UI Peeps and EnglishJobs are read correctly', async () => {
  const { afjvItem, uiPeepsCards, englishJobs } = await import('../pipeline/sources.mjs');
  const a = afjvItem('<title>UI Designer (H/F)</title><link>https://x.fr/1</link><description>Studio X recrute un(e) UI Designer. Poste basé à Rennes (35)</description><pubDate>Mon, 14 Dec 2026 10:27:59 GMT</pubDate><category>CDI</category><category>France</category>');
  assert.deepEqual([a.title, a.company, a.location, a.type], ['UI Designer', 'Studio X', 'Rennes, France', 'CDI']);
  assert.equal(afjvItem('<title>Stage UI</title><description>Studio X recrute un(e) UI.</description><category>Stage</category>'), false);
  const [u] = uiPeepsCards('<span style="white-space:nowrap">Vertigo / Vertigo Games</span><span style="x"><time datetime="2026-12-12" style="y">Today</time></span><h3 style="z"><a href="https://a.b/c" target="_blank">UI Artist</a></h3><div><span>Istanbul, Türkiye</span></div><span>On-site</span><p>Create offers, stores and events from wireframe to final polish.</p><button>x</button>');
  assert.deepEqual([u.title, u.company, u.location, u.workplace, u.url], ['UI Artist', 'Vertigo Games', 'Istanbul, Türkiye', 'onsite', 'https://a.b/c']);
  const [e, f] = englishJobs('[### Senior *Product* *Designer* (m/f/d)](/clickout/ab12?sig=1)\n\n* Zenjob SE\n* Berlin\n* November 15\n\nThe *role*\n\nreport problem\n\n[### UI *Designer*](/clickout/cd34?sig=2)\n\n* X\n* Paris\n* January 3\n* remote work\n\nText\n\nreport problem\n', 'englishjobs.de', 'Germany', new Date('2026-12-24T12:00:00Z'));
  assert.deepEqual([e.title, e.company, e.location, e.posted.slice(0, 10), e.url], ['Senior Product Designer (m/f/d)', 'Zenjob SE', 'Berlin', '2026-11-15', 'https://englishjobs.de/jobs/Senior%20Product%20Designer%20Zenjob%20SE']);
  assert.deepEqual([f.workplace, f.posted.slice(0, 10)], ['remote', '2026-01-03']);
  assert.equal(classifyRole('Lecturer - Creative Industries (Game Design | User Experience)'), null);
  assert.equal(classifyRole('Mobile Game Designer', 'mobile game').category, 'game-design');
});

test('closed Workday ads are recognised, doubtful ones are kept', async () => {
  const { workdayAd, adIsGone } = await import('../pipeline/sources.mjs');
  const api = 'https://sega.wd3.myworkdayjobs.com/wday/cxs/sega/SEGA_Careers/job/London/UI-UX-Designer_JR1';
  assert.equal(workdayAd('https://sega.wd3.myworkdayjobs.com/SEGA_Careers/job/London/UI-UX-Designer_JR1/apply'), api);
  assert.equal(workdayAd('https://sega.wd3.myworkdayjobs.com/en-US/SEGA_Careers/job/London/UI-UX-Designer_JR1?source=x'), api);
  assert.equal(workdayAd('https://jobs.ashbyhq.com/supercell/1'), null);
  assert.equal(adIsGone(403, '{"errorCode":"S22","httpStatus":403}'), true);
  assert.equal(adIsGone(404), true);
  assert.equal(adIsGone(403, '<html>blocked</html>'), false);
  assert.equal(adIsGone(500), false);
  assert.equal(adIsGone(200), false);
});
