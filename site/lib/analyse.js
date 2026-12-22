/* Turns a raw ad into a job record. Used by the search on GitHub and by "Add a job" in the browser. */
import { classifyRole, seniority, yearsRequired } from './roles.js';
import { eligibility, parsePlace } from './geo.js';
import { salaryFromText } from './salary.js';
import { detectLang, languageNeeds } from './lang.js';
import { findSkills } from './skills.js';
import { fold, hash, companyKey, titleKey, clip } from './text.js';

const TOPICS = {
  gaming: /\b(video ?games?|mobile games?|game (studio|development|industry|ui|ux|design)|gamers?|esports|unity|unreal|gameplay|players?)\b/g, social: /\b(social (network|media app|app|platform)|communit(y|ies) app|creators?|messaging|dating)\b/g,
  streaming: /\b(live[- ]?stream\w*|streaming|broadcast\w*|tv|entertainment|music|podcast)\b/g, ecommerce: /\b(e-?commerce|marketplace|checkout|retail|shopping|merchants?)\b/g,
  education: /\b(edtech|education|e-?learning|learners?|students?|courses?)\b/g, health: /\b(health ?care|health ?tech|medical|patients?|clinical|doctors?|fitness|wellness)\b/g,
  ai: /\b(artificial intelligence|gen(erative)? ?ai|llms?|ai[- ](powered|native|first|products?|agents?|tools?)|machine learning)\b/g, fintech: /\b(fintech|payments?|banking|wallets?|crypto|trading|insurance)\b/g,
  gamification: /\b(gamif\w+|rewards?|loyalty|quests?|engagement loops?|retention)\b/g, saas: /\b(saas|b2b|enterprise software|dashboards?)\b/g
};
// Benefits and legal text mention health, insurance and wellness for every employer, so they are left out.
const PERKS = /(^|\n)[^\n]{0,60}\b(benefits|perks|what we offer|we offer|compensation and|equal opportunity|our offer|was wir bieten|nos avantages)\b[^\n]{0,60}(\n|$)/i;
const topics = (j, game) => { const cut = j.description.slice(600).search(PERKS), body = cut < 0 ? j.description : j.description.slice(0, 600 + cut), f = fold(`${j.title} ${body}`), r = Object.entries(TOPICS).map(([k, re]) => [k, (f.match(re) || []).length]).map(([k, n]) => k === 'ai' ? [k, n + ((f.match(/\bai\b/g) || []).length >= 6 ? 3 : 0)] : [k, n]).filter(([k, n]) => n >= (k === 'gaming' ? 3 : 2)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]); return game ? ['gaming', ...r.filter(x => x !== 'gaming')] : r; };


/** extra: {game, licensed, companySponsors, home, any}. With any:true every title is accepted. */
export function analyse(raw, extra = {}) {
  const description = raw.description || '';
  let role = classifyRole(raw.title, description);
  const game = !!extra.game || (role?.category === 'game-ui' && /\bgames?\b/.test(fold(raw.title + description)));
  if (role?.category === 'game-art' && !game) role = null; // art roles only count at game studios
  if (!role) { if (!extra.any) return null; role = { category: 'ux-ui', fit: .7 }; }
  let workplace = raw.workplace;
  if (!workplace) { const f = fold(`${raw.title} ${raw.location} ${description}`); workplace = /\bhybrid\b|\bdays? (a|per) week (in|at)( the| our)? office/.test(f) ? 'hybrid' : /\b(fully|100%|full) remote\b|remote[- ]first|\bremote\b/.test(fold(raw.title + ' ' + raw.location)) ? 'remote' : 'onsite'; }
  const geo = eligibility({ ...raw, workplace, licensed: extra.licensed, companySponsors: extra.companySponsors }, extra.home || 'TN'), loc = parsePlace(raw.location || '');
  return {
    id: hash(`${companyKey(raw.company)}|${titleKey(raw.title)}|${geo.countries.slice(0, 3).join()}`),
    title: raw.title, company: raw.company.trim(), location: clip(raw.location || '', 160), workplace,
    countries: loc.countries.length ? loc.countries.slice(0, 40) : geo.countries, geo: { cls: geo.cls, reason: geo.reason, says: geo.says, sponsor: geo.sponsor, relocation: geo.relocation, contractor: geo.contractor, regions: geo.regions },
    category: role.category, fit: role.fit, level: seniority(raw.title), years: yearsRequired(description), game, topics: topics({ ...raw, description }, game), skills: findSkills(`${raw.title}\n${description}`), hasText: description.length > 400,
    type: raw.type || null, salary: raw.salary || salaryFromText(raw.payText) || salaryFromText(description), lang: detectLang(description), langs: languageNeeds(description),
    posted: raw.posted || null, url: raw.url, applyUrl: raw.applyUrl || null
  };
}
