import { fold, sentences, clip } from './text.js';

/* ---------- places ---------- */
const EU = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
const EUROPE = [...EU, ...'GB CH NO IS LI RS BA ME MK AL MD UA XK'.split(' ')];
const GULF = 'AE SA QA KW BH OM'.split(' ');
const MENA = [...GULF, ...'EG JO LB IQ MA TN DZ LY YE PS SY IR'.split(' ')];
const AFRICA = 'TN MA DZ LY EG NG KE ZA GH SN CI ET UG TZ RW CM ZW ZM MZ AO NA BW ML BF NE TD SD SO BJ TG GN GA CG CD MG MU'.split(' ');
export const REGIONS = {
  EMEA: [...new Set([...EUROPE, ...MENA, ...AFRICA, 'TR', 'IL'])], EU, EUROPE, DACH: ['DE', 'AT', 'CH'], NORDICS: ['SE', 'NO', 'DK', 'FI', 'IS'], BENELUX: ['BE', 'NL', 'LU'],
  MENA, GULF, AFRICA, 'NORTH AMERICA': ['US', 'CA', 'MX'], LATAM: 'MX BR AR CL CO PE UY EC BO PY VE CR PA GT DO HN SV NI'.split(' '),
  AMERICAS: 'US CA MX BR AR CL CO PE UY EC CR'.split(' '), APAC: 'AU NZ JP KR CN HK TW SG MY ID PH TH VN IN PK BD LK'.split(' '), ASIA: 'JP KR CN HK TW SG MY ID PH TH VN IN PK BD LK'.split(' '), OCEANIA: ['AU', 'NZ']
};
const REGION_RE = [
  ['EMEA', /\bemea\b|europe,? (?:the )?middle east(?:,)?(?: and| &)? africa/], ['EU', /\b(eu|european union|eea|eu countries)\b/], ['EUROPE', /\b(europe|european|europa|europaweit|cet|cest)\b/], ['DACH', /\bdach\b/], ['NORDICS', /\bnordics?\b/], ['BENELUX', /\bbenelux\b/],
  ['MENA', /\bmena\b|\bmiddle east\b|western asia/], ['GULF', /\bgcc\b|\bgulf\b/], ['AFRICA', /(?<!south |central )\bafrica\b/], ['NORTH AMERICA', /\bnorth america\b/], ['LATAM', /\blatam\b|\blatin america\b|\bsouth america\b/],
  ['AMERICAS', /\bamericas\b/], ['APAC', /\bapac\b|asia[- ]pacific/], ['ASIA', /\basia\b(?![- ]pacific)/], ['OCEANIA', /\boceania\b/]
];
const NAME = {};
for (const l of ['en', 'fr', 'de']) {
  const dn = new Intl.DisplayNames([l], { type: 'region' });
  for (let i = 65; i < 91; i++) for (let j = 65; j < 91; j++) { const c = String.fromCharCode(i, j); if (Intl.getCanonicalLocales(`und-${c}`)[0] !== `und-${c}`) continue; let n; try { n = dn.of(c); } catch { continue; } if (n && n !== c && !/unknown|unbekannt|inconnu/i.test(n) && !['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ'].includes(c)) NAME[fold(n)] ??= c; }
}
Object.assign(NAME, { usa: 'US', 'u.s.': 'US', 'u.s.a.': 'US', us: 'US', 'united states of america': 'US', america: 'US', uk: 'GB', 'u.k.': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB', 'great britain': 'GB', uae: 'AE', 'u.a.e.': 'AE', ksa: 'SA', holland: 'NL', nederland: 'NL', deutschland: 'DE', sverige: 'SE', danmark: 'DK', suomi: 'FI', italia: 'IT', espana: 'ES', polska: 'PL', belgie: 'BE', maroc: 'MA', tunisie: 'TN', 'the netherlands': 'NL', 'czech republic': 'CZ', 'south korea': 'KR', korea: 'KR', russia: 'RU', turkiye: 'TR', turkey: 'TR', 'hong kong': 'HK', macedonia: 'MK' });
delete NAME['chad']; delete NAME['jersey']; delete NAME['georgia'];
const CITY = {};
const cities = { DE: 'berlin munich munchen hamburg cologne koln frankfurt dusseldorf stuttgart leipzig dresden karlsruhe hannover nuremberg nurnberg bremen mannheim bonn potsdam freiburg heidelberg darmstadt munster mainz augsburg', FR: 'paris lyon marseille bordeaux nantes lille toulouse montpellier strasbourg rennes nice annecy grenoble levallois montreuil', AE: 'dubai|abu dhabi|sharjah', SA: 'riyadh|jeddah|dammam|khobar|neom', QA: 'doha', NL: 'amsterdam|rotterdam|utrecht|eindhoven|the hague|den haag|delft', GB: 'london|manchester|edinburgh|brighton|bristol|leamington spa|guildford|cambridge|oxford|birmingham|leeds|glasgow|newcastle|liverpool|nottingham|sheffield|dundee|belfast', ES: 'barcelona|madrid|valencia|malaga|seville|sevilla|bilbao', IT: 'milan|milano|rome|roma|turin|torino|florence|bologna', PT: 'lisbon|lisboa|porto|braga', IE: 'dublin|cork|galway', BE: 'brussels|bruxelles|antwerp|ghent|leuven', CH: 'zurich|geneva|lausanne|basel|bern', AT: 'vienna|wien|graz|linz|salzburg', SE: 'stockholm|gothenburg|goteborg|malmo|uppsala|skovde|lund|linkoping|solna|umea', DK: 'copenhagen|kobenhavn|aarhus', NO: 'oslo|bergen', FI: 'helsinki|espoo|tampere', PL: 'warsaw|warszawa|krakow|cracow|wroclaw|gdansk|poznan|lodz|katowice', CZ: 'prague|praha|brno', HU: 'budapest', RO: 'bucharest|cluj|cluj-napoca|iasi', BG: 'sofia', RS: 'belgrade|novi sad', HR: 'zagreb|split', SI: 'ljubljana', GR: 'athens|thessaloniki', CY: 'limassol|nicosia|larnaca', EE: 'tallinn|tartu', LV: 'riga', LT: 'vilnius|kaunas', UA: 'kyiv|kiev|lviv|odesa', MT: 'malta|valletta', TR: 'istanbul|ankara|izmir', IL: 'tel aviv|tel-aviv|herzliya|jerusalem|haifa', EG: 'cairo', MA: 'casablanca|rabat|tangier', TN: 'tunis|sfax|sousse|ariana|monastir|la marsa|ben arous|nabeul|hammamet', JO: 'amman', LB: 'beirut', US: 'new york|new york city|nyc|san francisco|los angeles|seattle|austin|boston|chicago|denver|atlanta|miami|san diego|san mateo|san jose|mountain view|palo alto|santa monica|culver city|bellevue|redwood city|philadelphia|dallas|houston|portland|washington|pittsburgh|brooklyn|irvine|novato|las vegas|salt lake city|phoenix|nashville|remote us', CA: 'toronto|vancouver|montreal|quebec|ottawa|calgary|waterloo', MX: 'mexico city|guadalajara', BR: 'sao paulo|rio de janeiro', AR: 'buenos aires', CO: 'bogota|medellin', IN: 'bangalore|bengaluru|mumbai|delhi|new delhi|hyderabad|pune|gurgaon|gurugram|chennai|noida', SG: 'singapore', JP: 'tokyo|osaka|kyoto', KR: 'seoul|pangyo', CN: 'shanghai|beijing|shenzhen|guangzhou|chengdu|hangzhou', TW: 'taipei', ID: 'jakarta|bali', PH: 'manila|makati|cebu', VN: 'ho chi minh|ho chi minh city|hanoi', TH: 'bangkok', MY: 'kuala lumpur', AU: 'sydney|melbourne|brisbane|adelaide|perth', NZ: 'auckland|wellington', ZA: 'cape town|johannesburg', NG: 'lagos', KE: 'nairobi' };
for (const [c, l] of Object.entries(cities)) for (const n of l.split(l.includes('|') ? '|' : ' ')) CITY[n] = c;
const STATES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
const STATE_NAMES = 'california|texas|florida|washington state|massachusetts|colorado|illinois|oregon|virginia|north carolina|pennsylvania|new jersey|ohio|michigan|utah|arizona|tennessee|maryland|minnesota|wisconsin|connecticut'.split('|');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mk = keys => new RegExp(`(?<![a-z0-9])(${keys.sort((a, b) => b.length - a.length).map(esc).join('|')})(?![a-z0-9])`, 'g');
const NAME_RE = mk(Object.keys(NAME).filter(k => k.length > 2 || ['us', 'uk'].includes(k))), CITY_RE = mk(Object.keys(CITY)), STATE_RE = mk([...STATE_NAMES]);
const WORLD = /\b(worldwide|world[- ]wide|anywhere|globally|global|everywhere|all countries|work from anywhere|any location|weltweit|monde entier|international)\b/;

/** "Remote - Berlin or anywhere in the EU" -> { countries, regions, world } */
export function parsePlace(text) {
  const raw = String(text || ''), f = fold(raw), countries = new Set(), regions = new Set();
  for (const m of f.matchAll(NAME_RE)) { if (m[1] === 'us' && !/\bU\.?S\b/.test(raw)) continue; countries.add(NAME[m[1]]); }
  for (const m of f.matchAll(CITY_RE)) countries.add(CITY[m[1]]);
  if (STATE_RE.test(f)) countries.add('US'); STATE_RE.lastIndex = 0;
  if (!countries.size) { const st = raw.match(/,\s*([A-Z]{2})\b/); if (st && STATES.includes(st[1])) countries.add('US'); else { const cc = raw.match(/^\s*([A-Z]{2})\s*$/); if (cc && NAME[fold(new Intl.DisplayNames(['en'], { type: 'region' }).of(cc[1]))]) countries.add(cc[1]); } }
  for (const [r, re] of REGION_RE) if (re.test(f)) regions.add(r);
  if (regions.has('EMEA')) ['EUROPE', 'MENA', 'AFRICA'].forEach(r => regions.delete(r));
  return { countries: [...countries], regions: [...regions], world: WORLD.test(f) && !countries.size && !regions.size };
}
const DN = new Intl.DisplayNames(['en'], { type: 'region' });
const RN = { EMEA: 'EMEA', EU: 'the EU', EUROPE: 'Europe', DACH: 'Germany, Austria or Switzerland', NORDICS: 'the Nordics', BENELUX: 'Benelux', MENA: 'the Middle East and North Africa', GULF: 'the Gulf', AFRICA: 'Africa', 'NORTH AMERICA': 'North America', LATAM: 'Latin America', AMERICAS: 'the Americas', APAC: 'Asia-Pacific', ASIA: 'Asia', OCEANIA: 'Oceania' };
export const placeName = p => { const l = [...p.regions.map(r => RN[r]), ...p.countries.map(c => c === 'US' ? 'the US' : c === 'GB' ? 'the UK' : c === 'NL' ? 'the Netherlands' : c === 'AE' ? 'the UAE' : c === 'PH' ? 'the Philippines' : c === 'HK' ? 'Hong Kong' : DN.of(c))]; return l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : l.length > 1 ? l.slice(0, -1).join(', ') + ' or ' + l.at(-1) : l[0] || ''; };

/* ---------- what the ad says ---------- */
const NEG = /\b(not|no|unable|cannot|can't|can’t|won't|won’t|don't|don’t|doesn't|doesn’t|without|unfortunately|never|isn't|isn’t|aren't|aren’t|kein(e|en)?|nicht|pas de|ne\b.{0,20}\bpas)\b/;
const SPONSOR = /\bvisa[- ]?(support|assistance|help|process|sponsor\w*|application|costs?|unterstutzung)\b|\bsponsor(ship|ing|ed|s)?\b.{0,40}\b(visa|work permit|immigration|employment)|\b(visa|work permit|immigration|work authori[sz]ation|employment)\b.{0,40}\b(sponsor|support|assist|help)|\bhelp\b.{0,40}\b(visa|work permit)\b|\bvisum(s)?(unterstutzung)?\b|\baide.{0,20}\bvisa\b/;
const RELOC = /\brelocat(ion|e|ing)\b.{0,50}\b(package|support|assist\w*|bonus|budget|help|allowance|offered|provided|available|cover\w*|benefits?|service|stipend|reimburse\w*)\b|\b(support|help|assist\w*|cover|offer|provide|package|budget)\b.{0,40}\brelocat(ion|e|ing)\b|\bumzug\w*\b.{0,30}(unterstutz|hilfe|kosten)|\baide (a la|au) (relocation|demenagement|mobilite)\b/;
const RIGHT = /\b(right to work|work authori[sz]ation|authori[sz]ed to work|eligible to work|eligibility to work|legally (able|entitled|permitted|authori[sz]ed)|valid work(ing)? (permit|visa)|existing work permit|work permit for|citizens?(hip)? (only|required)|us citizen|security clearance|gultige arbeitserlaubnis|arbeitserlaubnis|permis de travail|autorisation de travail)\b/;
const BLOCKED = /\b(may|will|would) not be able to (employ|hire|sponsor|consider)|do(es)? not require .{0,30}sponsor|without .{0,40}sponsor|no .{0,25}sponsor/;
const VERIFY = /\b(verify|verification|e-verify|i-9|regardless|equal opportunity|discriminat|participat)\b/;
const MUST_LIVE = /\b(must|need to|have to|required to|only (consider|accept|hir)\w*|candidates?|applicants?|you('re| are| should be)?|open to|restricted to|limited to|this (role|position) is|this is an? .{0,30}(role|position)|we can only|currently (hiring|able))\b.{0,70}\b(based|located|reside|residing|residents?|living|live|hire|within|candidates (in|from)|people in)\b/;
const CONTRACT = /\b(contractor|freelance|freelancer|b2b contract|independent contractor|contract basis|freiberuflich)\b/;

const CARDS = /master ?card|\bamex\b|\bbin sponsor|card (scheme|network|issu|program)|\bvisa(,| and| or|\/) (american|paypal|discover)|sponsor(ed|s)? (events?|content|bank)|sponsor bank/;
const NOT_A_RULE = /^if you|\b(salary|pay range|compensation|roles? based in)\b|\bunable to consider|\bnot (currently |able to |eligible )?.{0,20}(consider|hire|accept)|\bexcept\b|\bexcluding\b/;
export function readSignals(desc) {
  const r = { sponsor: null, relocation: null, rightToWork: null, mustLive: null, contractor: false };
  for (const s of sentences(desc)) {
    const f = fold(s); if (f.length > 700) continue;
    if (CONTRACT.test(f)) r.contractor = true;
    if (SPONSOR.test(f) && !CARDS.test(f)) {
      const m = f.match(SPONSOR), near = f.slice(Math.max(0, m.index - 70), m.index + m[0].length + 45);
      const bad = BLOCKED.test(f) || /\balready (based|living|located|resid)/.test(f) || (RIGHT.test(f) && !/\b(we|can|will|do|offer|provide)\b.{0,25}\bsponsor/.test(f)) || NEG.test(near) && !/not (only|every|all|a problem)\b|no (problem|matter)/.test(near);
      if (bad) r.sponsor = { ok: false, says: clip(s) }; else if (r.sponsor?.ok !== false && !/\?$/.test(s.trim())) r.sponsor ??= { ok: true, says: clip(s) };
    }
    if (RELOC.test(f)) {
      const m = f.match(RELOC), near = f.slice(Math.max(0, m.index - 50), m.index + m[0].length + 35);
      const domestic = /within (the )?(us|u\.s\.|uk|country)/.test(f);
      if (NEG.test(near)) r.relocation ??= { ok: false, says: clip(s) }; else if (!domestic) r.relocation = { ok: true, says: clip(s) };
    }
    if (RIGHT.test(f) && !VERIFY.test(f)) r.rightToWork ??= { says: clip(s) };
    if (!r.mustLive && MUST_LIVE.test(f) && !NOT_A_RULE.test(f)) { const p = parsePlace(s); if ((p.countries.length || p.regions.length) && p.countries.length < 12) r.mustLive = { place: p, says: clip(s) }; }
  }
  return r;
}

const GULF_NAMES = { AE: 'the UAE', SA: 'Saudi Arabia', QA: 'Qatar', KW: 'Kuwait', BH: 'Bahrain', OM: 'Oman' };
/** The ad is silent, but there is outside evidence that this employer can bring someone in. */
function canSponsor(job, place, home) {
  for (const c of place.countries) { const e = job.companySponsors?.[c]; if (e) return { reason: `This ad does not mention visas, but the company offers visa help in another ad for the same country (${e.title}).`, says: e.says }; }
  const reg = place.countries.find(c => job.licensed?.[c]);
  if (reg) return { reason: `This ad does not mention visas, but "${job.licensed[reg]}" is on the official ${reg === 'GB' ? 'UK' : 'Dutch'} list of employers licensed to sponsor work visas.` };
  const g = place.countries.find(c => GULF_NAMES[c]);
  if (g && !/\b(nationals? only|emirati|saudi nationals?|saudization|uae national)\b/i.test(`${job.title} ${job.description}`)) return { reason: `This ad does not mention visas. In ${GULF_NAMES[g]} the employer normally arranges the work permit; confirm that they hire from abroad.` };
  return null;
}

/** Decides whether someone living in `home` can take the job. Unknown stays unknown. */
export function eligibility(job, home = 'TN') {
  const loc = parsePlace(job.location), sig = job.signals || readSignals(job.description);
  const listed = Array.isArray(job.allowedCountries) ? job.allowedCountries : null;
  let place = loc;
  if (listed?.length) { const p = parsePlace(listed.join('; ')); place = { countries: p.countries, regions: p.regions, world: p.world }; }
  const remote = job.workplace === 'remote';
  const has = p => p.world || p.countries.includes(home) || p.regions.some(r => REGIONS[r].includes(home));
  const out = (cls, reason, says) => ({ cls, reason, says: says || null, countries: place.countries.slice(0, 40), regions: place.regions, sponsor: sig.sponsor?.ok ?? null, relocation: sig.relocation?.ok ?? null, contractor: sig.contractor, unverified: ['unclear'].includes(cls) });
  const help = (sig.sponsor?.ok && sig.sponsor) || (sig.relocation?.ok && sig.sponsor?.ok !== false && sig.relocation) || ((job.relocationFlag || job.sponsorFlag) && sig.sponsor?.ok !== false && { says: null });
  const helpCls = sig.sponsor?.ok || job.sponsorFlag ? 'sponsor' : 'relocation', helpSays = helpCls === 'sponsor' ? 'The ad offers visa or work permit support.' : 'The ad offers relocation help but does not mention the visa. Confirm it.';
  const refuses = sig.sponsor?.ok === false ? sig.sponsor : null;

  if (remote) {
    if (sig.mustLive && !has(sig.mustLive.place)) {
      place = sig.mustLive.place;
      if (help) return out(helpCls, `Remote, but you need to live in ${placeName(place)}. ${helpSays}`, help.says);
      return out(refuses ? 'restricted' : 'regional', `Remote, but only for people living in ${placeName(place)}.`, sig.mustLive.says);
    }
    if (place.countries.includes(home) && (listed?.length || 0) < 60 && !place.world) return out(place.countries.length === 1 ? 'local' : 'international', place.countries.length === 1 ? 'Based in your country.' : `Accepts applicants from ${place.countries.length} listed countries, including yours.`);
    if (refuses && !place.world && !listed?.length) return out('restricted', 'The company says it will not sponsor a visa.', refuses.says);
    if (place.world || (listed && (listed.length === 0 || listed.length >= 60) && !loc.countries.length)) {
      if (listed?.length >= 60 && !place.countries.includes(home)) return out('regional', 'Open to many countries, but yours is not on the list.');
      return out('worldwide', listed && !listed.length ? 'Remote, and the job board lists no country limits. Confirm with the company.' : 'Remote from anywhere.');
    }
    if (has(place)) return out('international', place.countries.includes(home) ? 'Your country is on the list of accepted countries.' : `Open across ${placeName(place)}, which includes your country.`);
    if (place.countries.length || place.regions.length) {
      if (help) return out(helpCls, `Remote within ${placeName(place)}. ${helpSays}`, help.says);
      return out('regional', `Remote, but only within ${placeName(place)}.`);
    }
    return out('unclear', 'Says remote, but not from which countries. Ask before applying.');
  }
  if (place.countries.length === 1 && place.countries[0] === home) return out('local', 'Based in your country.');
  if (refuses) return out('restricted', 'The company says it will not sponsor a visa.', refuses.says);
  if (help) return out(helpCls, helpSays, help.says);
  if (sig.rightToWork) return out('restricted', 'Asks for an existing right to work there.', sig.rightToWork.says);
  const able = canSponsor(job, place, home); if (able) return out('able', able.reason, able.says);
  if (!place.countries.length && !place.regions.length) return out('unclear', 'The ad does not say where the job is based.');
  return out('unclear', `Based in ${placeName(place)}. The ad does not mention visa sponsorship, so ask.`);
}
