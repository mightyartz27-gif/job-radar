import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { SOURCES } from './sources.mjs';
import { classifyRole, seniority, yearsRequired } from './lib/roles.mjs';
import { eligibility, parsePlace } from './lib/geo.mjs';
import { salaryFromText } from './lib/salary.mjs';
import { detectLang, languageNeeds } from './lib/lang.mjs';
import { findSkills } from './lib/skills.mjs';
import { loadRegisters, legalKey } from './lib/registers.mjs';
import { fold, hash, companyKey, titleKey, clip } from './lib/text.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'pipeline/config.json')));
const textOf = id => read(`text/${id[0]}.json`, {})[id] || '';
const DATA = path.join(root, 'site/data'); fs.mkdirSync(DATA, { recursive: true });
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f))); } catch { return d; } };
const now = new Date(), prev = read('jobs.json', { jobs: [] }), prevSources = Object.fromEntries((read('status.json', { sources: [] }).sources).map(s => [s.id, s]));
const CACHE = path.join(root, 'pipeline/cache.json');
cfg.cache = { apply: {}, boards: {}, names: {} }; try { Object.assign(cfg.cache, JSON.parse(fs.readFileSync(CACHE))); } catch { /* first run */ }
for (const [k, v] of Object.entries(cfg.cache.boards)) cfg.boards[k] = [...new Set([...(cfg.boards[k] || []), ...v])];
cfg.companySponsors = {};
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(',');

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

function normalise(raw, src) {
  if (!raw?.title || !raw.company || !/^https?:\/\//.test(raw.url || '')) return null;
  const role = classifyRole(raw.title, raw.description); if (!role) return null;
  const level = seniority(raw.title); if (level === 'intern') return null;
  const age = raw.posted ? (now - new Date(raw.posted)) / 864e5 : null, max = raw.direct ? cfg.maxAgeDaysCompanyBoard : cfg.maxAgeDays;
  if (age > max) return null;
  const description = raw.description || '';
  const game = !!src.games || cfg.gameCompanies.some(g => fold(raw.company).includes(g)) || role.category === 'game-ui' && /\bgames?\b/.test(fold(raw.title + description));
  let workplace = raw.workplace;
  if (!workplace) { const f = fold(`${raw.title} ${raw.location} ${description}`); workplace = /\bhybrid\b|\bdays? (a|per) week (in|at)( the| our)? office/.test(f) ? 'hybrid' : /\b(fully|100%|full) remote\b|remote[- ]first|\bremote\b/.test(fold(raw.title + ' ' + raw.location)) ? 'remote' : 'onsite'; }
  const k = legalKey(raw.company), licensed = { GB: registers.GB.get(k), NL: registers.NL.get(k) };
  const job = { ...raw, workplace, licensed, companySponsors: sponsorsByKey[companyKey(raw.company)] };
  const geo = eligibility(job, cfg.homeCountry);
  const loc = parsePlace(raw.location || '');
  return {
    id: hash(`${companyKey(raw.company)}|${titleKey(raw.title)}|${geo.countries.slice(0, 3).join()}`),
    title: raw.title, company: raw.company.trim(), location: clip(raw.location || (raw.allowedCountries?.length ? '' : ''), 160), workplace,
    countries: loc.countries.length ? loc.countries.slice(0, 40) : geo.countries, geo: { cls: geo.cls, reason: geo.reason, says: geo.says, sponsor: geo.sponsor, relocation: geo.relocation, contractor: geo.contractor, regions: geo.regions },
    category: role.category, fit: role.fit, level, years: yearsRequired(description), game, topics: topics(raw, game), skills: findSkills(`${raw.title}\n${description}`), hasText: description.length > 400,
    type: raw.type || null, salary: raw.salary || salaryFromText(raw.payText) || salaryFromText(description), lang: detectLang(description), langs: languageNeeds(description),
    posted: raw.posted, url: raw.url, applyUrl: raw.applyUrl || null, sources: [{ id: src.id, url: raw.url }], direct: !!raw.direct,
    description: description.length > cfg.descriptionLimit ? description.slice(0, cfg.descriptionLimit) + '…' : description
  };
}
const overlap = (a, b) => !a.countries.length || !b.countries.length || a.countries.some(c => b.countries.includes(c));
/** Same company + same title + compatible place = one job. The employer's own page wins. */
export function dedupe(jobs) {
  const by = new Map(), out = [];
  for (const j of jobs.sort((a, b) => (b.direct - a.direct) || (['able','sponsor'].includes(b.geo.cls) - ['able','sponsor'].includes(a.geo.cls)) || (b.description.length - a.description.length))) {
    const k = `${companyKey(j.company)}|${titleKey(j.title)}`, twin = (by.get(k) || []).find(x => overlap(x, j) || (x.geo.cls === j.geo.cls && ['regional', 'unclear', 'restricted'].includes(x.geo.cls)));
    if (twin) { if (!overlap(twin, j)) { twin.countries = [...new Set([...twin.countries, ...j.countries])]; twin.places = (twin.places || 1) + 1; } for (const s of j.sources) if (!twin.sources.some(t => t.id === s.id)) twin.sources.push(s); twin.salary ??= j.salary; if (j.posted && (!twin.posted || j.posted < twin.posted)) twin.posted = j.posted; continue; }
    by.set(k, [...(by.get(k) || []), j]); out.push(j);
  }
  return out;
}

const status = [], found = [], all = [];
const registers = await loadRegisters();
const sponsorsByKey = {};
const runSource = async src => {
  const t = Date.now(), last = prevSources[src.id] || {}, base = { id: src.id, name: src.name, home: src.home, kind: src.kind };
  const missing = (src.needs || []).filter(k => !process.env[k]);
  if (missing.length) return status.push({ ...base, state: 'off', note: `Needs a free key: ${missing.join(', ')}`, found: 0, kept: 0 });
  try {
    const raw = await src.run(cfg); found.push([src, raw]);
    status.push({ ...base, state: 'ok', found: raw.length, kept: 0, lastOk: now.toISOString(), ms: Date.now() - t, note: raw.note });
  } catch (e) {
    const fresh = last.lastOk && now - new Date(last.lastOk) < cfg.keepFailedSourceDays * 864e5;
    const old = fresh ? prev.jobs.filter(j => j.sources[0].id === src.id) : [];
    all.push(...old.map(({ firstSeen, ...j }) => ({ ...j, description: textOf(j.id) }))); status.push({ ...base, state: 'error', note: e.message, found: 0, kept: old.length, lastOk: last.lastOk || null });
  }
};
const active = SOURCES.filter(s => !only || only.includes(s.id));
// Job boards first: they reveal which companies have their own public job page.
await Promise.all(active.filter(s => !s.after).map(runSource)); await Promise.all(active.filter(s => s.after).map(runSource));
for (const [c, v] of Object.entries(cfg.companySponsors)) sponsorsByKey[companyKey(c)] = { ...sponsorsByKey[companyKey(c)], ...v };
for (const [src, raw] of found) { const kept = raw.map(r => normalise(r, src)).filter(Boolean); all.push(...kept); status.find(s => s.id === src.id).kept = kept.length; }
if (!status.some(s => s.state === 'ok')) { console.error('No source answered; keeping the previous data.', status); process.exit(1); }

const seen = new Map(prev.jobs.map(j => [j.id, j.firstSeen])), first = !prev.jobs.length;
const used = new Set();
const jobs = dedupe(all).map(j => { while (used.has(j.id)) j.id += 'x'; used.add(j.id); return { ...j, firstSeen: seen.get(j.id) || (first && j.posted ? j.posted : now.toISOString()) }; }).sort((a, b) => a.id < b.id ? -1 : 1);
const fresh = first ? 0 : jobs.filter(j => !seen.has(j.id)).length;
const open = jobs.filter(j => ['worldwide', 'international', 'local', 'sponsor', 'able'].includes(j.geo.cls)).length;
const history = [...read('status.json', { history: [] }).history || [], { at: now.toISOString(), total: jobs.length, fresh, open }].slice(-90);
// The list stays light; full texts are loaded only when a job is opened.
const shards = {}, dir = path.join(DATA, 'text'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
for (const j of jobs) if (j.description && !['regional', 'restricted'].includes(j.geo.cls)) (shards[j.id[0]] ||= {})[j.id] = j.description;
for (const [k, v] of Object.entries(shards)) fs.writeFileSync(path.join(dir, `${k}.json`), JSON.stringify(v));
fs.writeFileSync(path.join(DATA, 'jobs.json'), JSON.stringify({ updated: now.toISOString(), jobs: jobs.map(({ description, ...j }) => j) }, null, 0).replace(/\},\{"id"/g, '},\n{"id"'));
fs.writeFileSync(CACHE, JSON.stringify(cfg.cache, null, 1));
fs.writeFileSync(path.join(DATA, 'status.json'), JSON.stringify({ updated: now.toISOString(), sources: status.sort((a, b) => a.name.localeCompare(b.name)), registers: { uk: registers.GB.size, nl: registers.NL.size, notes: registers.notes }, history }, null, 1));
console.log(`${jobs.length} jobs, ${open} open to applicants from ${cfg.homeCountry} or with visa support, ${fresh} new`);
console.table(status.map(({ name, state, found, kept, note }) => ({ name, state, found, kept, note: (note || '').slice(0, 90) })));
