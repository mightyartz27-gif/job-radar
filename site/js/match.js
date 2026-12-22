export const SKILL_NAMES = { figma: 'Figma', 'design-systems': 'Design systems', prototyping: 'Prototyping', wireframes: 'Wireframes', flows: 'User flows', research: 'User research', usability: 'Usability testing', interaction: 'Interaction design', visual: 'Visual design', mobile: 'Mobile apps', web: 'Web design', accessibility: 'Accessibility', ia: 'Information architecture', tokens: 'Design tokens', adobe: 'Adobe tools', unity: 'Unity', unreal: 'Unreal Engine', blender: 'Blender', illustration: 'Illustration', 'game-ui': 'Game UI', gamification: 'Gamification and monetisation', 'ai-tools': 'AI products and tools', handoff: 'Work with developers', 'html-css': 'HTML/CSS', react: 'Front-end code', motion: 'Motion design', webflow: 'Webflow or Framer', data: 'Product analytics', leadership: 'Mentoring or managing', workshops: 'Workshops', service: 'Service design' };
export const TOPIC_NAMES = { gaming: 'Gaming', social: 'Social', streaming: 'Streaming and entertainment', ecommerce: 'E-commerce', education: 'Education', health: 'Health', ai: 'AI', fintech: 'Fintech', gamification: 'Gamification', saas: 'B2B software' };
export const ROLES = { product: 'Product design', 'ux-ui': 'UX/UI design', ux: 'UX design', ui: 'UI design', 'game-ui': 'Game UI', interaction: 'Interaction design', systems: 'Design systems', web: 'Web design', visual: 'Visual design', research: 'UX research', service: 'Service design', technologist: 'Creative technologist', 'game-art': 'Game art (2D, character, concept)', 'game-design': 'Game design' };
export const LEVELS = { junior: 'Junior', mid: 'Mid-level', senior: 'Senior', lead: 'Lead', principal: 'Staff or principal', manager: 'Manager', director: 'Director' };
export const LANGS = { de: 'German', fr: 'French', es: 'Spanish', it: 'Italian', nl: 'Dutch', pl: 'Polish', pt: 'Portuguese', tr: 'Turkish', ja: 'Japanese', ko: 'Korean', zh: 'Chinese', ar: 'Arabic', sv: 'Swedish', da: 'Danish', fi: 'Finnish', ru: 'Russian', he: 'Hebrew', no: 'Norwegian', cs: 'Czech', asian: 'an Asian language', en: 'English' };
export const GEO = {
  worldwide: { label: 'Open worldwide', tone: 'open', pts: 1 }, local: { label: 'In your country', tone: 'open', pts: 1 }, international: { label: 'Accepts your country', tone: 'open', pts: 1 },
  sponsor: { label: 'Visa support offered', tone: 'open', pts: .97 }, able: { label: 'Can sponsor, ask first', tone: 'likely', pts: .72 }, relocation: { label: 'Relocation help, ask about visa', tone: 'likely', pts: .76 },
  unclear: { label: 'Visa not mentioned', tone: 'unknown', pts: .3 }, regional: { label: 'Residents only', tone: 'closed', pts: .06 }, restricted: { label: 'Needs existing permit', tone: 'closed', pts: 0 }
};
export const CONFIRMED = ['worldwide', 'local', 'international', 'sponsor'], OPEN = [...CONFIRMED, 'able', 'relocation'];
const EU = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
export const LEVEL_FILTER = [['', 'Any level'], ['ms', 'Mid-level and senior'], ['mid', 'Mid-level or not stated'], ['senior', 'Senior'], ['junior', 'Junior'], ['lead', 'Lead'], ['principal', 'Staff or principal'], ['up', 'Manager or director']];
export const levelOk = (j, f) => !f || j.level === f || (f === 'ms' && ['mid', 'senior'].includes(j.level)) || (f === 'up' && ['manager', 'director'].includes(j.level));
export const REGIONS = [
  ['all', 'All regions', () => true], ['world', 'Remote from anywhere', j => j.geo.cls === 'worldwide'],
  ['TN', 'Tunisia', j => j.countries.includes('TN')], ['DE', 'Germany', j => j.countries.includes('DE')], ['FR', 'France', j => j.countries.includes('FR')],
  ['europe', 'Europe', j => j.countries.some(c => EU.includes(c) || ['GB', 'CH', 'NO', 'IS', 'RS', 'UA', 'BA', 'ME', 'MK', 'AL'].includes(c)) || j.geo.regions.some(r => ['EU', 'EUROPE', 'EMEA', 'DACH', 'NORDICS', 'BENELUX'].includes(r))],
  ['gulf', 'Gulf (UAE, Saudi Arabia, Qatar)', j => j.countries.some(c => ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'].includes(c))], ['mena', 'Middle East and North Africa', j => j.countries.some(c => 'AE SA QA KW BH OM EG JO LB IQ MA TN DZ LY'.split(' ').includes(c)) || j.geo.regions.some(r => ['MENA', 'GULF', 'EMEA'].includes(r))],
  ['na', 'USA and Canada', j => j.countries.some(c => 'US CA'.split(' ').includes(c)) || j.geo.regions.includes('NORTH AMERICA')], ['latam', 'Latin America', j => j.countries.some(c => 'MX BR AR CL CO PE UY EC CR'.split(' ').includes(c)) || j.geo.regions.includes('LATAM')],
  ['apac', 'Asia and Pacific', j => j.countries.some(c => 'AU NZ JP KR CN HK TW SG MY ID PH TH VN IN PK BD LK'.split(' ').includes(c)) || j.geo.regions.some(r => ['APAC', 'ASIA', 'OCEANIA'].includes(r))], ['africa', 'Africa', j => j.countries.some(c => 'ZA NG KE GH EG MA TN DZ SN CI ET RW'.split(' ').includes(c)) || j.geo.regions.includes('AFRICA')]
];
const RATE = { EUR: 1, USD: .86, GBP: 1.15, AED: .234, SAR: .229, QAR: .236, CHF: 1.07, CAD: .62, PLN: .235, SEK: .092 };
export const yearlyEUR = s => !s || !RATE[s.cur] ? null : Math.round((s.min + s.max) / 2 * RATE[s.cur] * ({ year: 1, month: 12, hour: 1800 }[s.per] || 1));
const days = d => d ? (Date.now() - new Date(d)) / 864e5 : null;

/** 30 skills, 25 location, 20 experience, 15 industry, 10 pay and freshness. */
export function score(j, p) {
  const have = j.skills.filter(s => p.skills.includes(s)), miss = j.skills.filter(s => !p.skills.includes(s)), notes = [];
  const skill = j.hasText ? j.fit * (.42 + .58 * Math.min(1, (have.length + .5) / (have.length + miss.length * .8 + .5)) * Math.min(1, .55 + have.length * .09)) : j.fit * .66;
  let geo = GEO[j.geo.cls].pts;
  if (['able', 'relocation'].includes(j.geo.cls) && j.countries.length && j.countries.every(c => ['US', 'CA', 'AU'].includes(c))) geo = .4; // work visas there are slow and capped
  if (j.geo.cls === 'unclear') { const c = j.countries; geo = c.some(x => p.targetCountries.includes(x)) ? .45 : c.some(x => EU.includes(x)) ? .38 : c.includes('GB') ? .28 : c.some(x => ['US', 'CA', 'AU'].includes(x)) ? .1 : .25; }
  let exp = { senior: 1, mid: 1, lead: .78, principal: .45, manager: .3, junior: .6, director: .12 }[j.level] ?? .9;
  if (j.years > p.years) exp = Math.max(.1, exp - .11 * (j.years - p.years));
  const W = { gaming: 1, gamification: .9, social: .88, streaming: .88, ecommerce: .8, ai: .8, education: .75, health: .75, fintech: .6, saas: .55 };
  const ind = j.topics.length ? Math.max(...j.topics.map(t => W[t] || .5)) : .5;
  const eur = yearlyEUR(j.salary), age = days(j.posted), pay = eur == null ? .5 : eur >= 68000 ? 1 : eur >= p.blueCard ? .7 : eur >= 35000 ? .3 : .1;
  const fresh = age == null ? .5 : age <= 14 ? 1 : age <= 45 ? .65 : .2;
  const parts = [['Skills', 30, skill], ['Location', 25, geo], ['Experience', 20, exp], ['Industry', 15, ind], ['Pay and freshness', 10, pay * .7 + fresh * .3]].map(([n, max, v]) => ({ n, max, v: Math.round(max * Math.min(1, v)) }));
  let total = parts.reduce((a, x) => a + x.v, 0), blocked = ['regional', 'restricted'].includes(j.geo.cls) ? j.geo.reason : null;
  const need = (j.langs || []).find(l => l.level === 'required' && !p.speaks.includes(l.lang));
  if (need) { total -= 22; notes.push({ bad: true, t: `Asks for strong ${LANGS[need.lang]}: “${need.says}”` }); blocked ??= `Asks for strong ${LANGS[need.lang]}.`; }
  else if (j.lang && j.lang !== 'en' && !p.speaks.includes(j.lang)) { total -= 16; notes.push({ bad: true, t: `The ad is written in ${LANGS[j.lang] || 'another language'}, so the team may not work in English.` }); }
  if (j.years > p.years) notes.push({ bad: j.years > p.years + 1, t: `Asks for ${j.years}+ years. You have ${p.years}+.` });
  if (['director', 'manager'].includes(j.level)) { total -= 18; notes.push({ bad: true, t: 'This job is about managing other designers. Your profile does not show people management.' }); }
  if (j.level === 'principal') notes.push({ bad: true, t: `${LEVELS[j.level]} level is above your current title.` });
  if (j.game && ['game-ui', 'ux-ui', 'ui', 'ux', 'product', 'interaction'].includes(j.category)) { total += 6; notes.push({ good: true, t: 'UI/UX in games: your design, art and game background all count here.' }); }
  if (j.category === 'game-art') notes.push({ t: 'This is an art job, not a UI job. Send illustration, character and 3D work, not only app screens.' });
  if (j.level === 'junior') notes.push({ t: 'Junior level is below your experience.' });
  if (j.countries.includes('DE') && eur != null && j.salary.cur === 'EUR' && j.salary.max * ({ month: 12, hour: 1800 }[j.salary.per] || 1) < p.blueCard) notes.push({ bad: true, t: `Pay is below €${p.blueCard.toLocaleString('en')}, the standard EU Blue Card minimum in Germany from 1 January 2027.` });
  if (!j.hasText) notes.push({ t: 'Only the title and basic facts are available here. Read the full ad before you apply.' });
  if (age > 60) notes.push({ bad: true, t: `Posted ${Math.round(age)} days ago. Check that it is still open.` });
  if (j.places > 1) notes.push({ t: `The company posted this job in ${j.places} places.` });
  total = Math.max(0, Math.min(100, total));
  const verdict = blocked ? 'Skip' : total >= 78 ? 'Strong match' : total >= 66 ? 'Good match' : total >= 54 ? 'Possible' : 'Weak match';
  return { total, parts, have, miss, notes, blocked, verdict };
}
