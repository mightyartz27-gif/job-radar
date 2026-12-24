import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { SOURCES, dropClosed } from './sources.mjs';
import { analyse } from '../site/lib/analyse.js';
import { loadRegisters, legalKey } from './registers.mjs';
import { fold, companyKey, titleKey } from '../site/lib/text.js';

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

const GAME = new RegExp(`(^|[^a-z0-9])(${cfg.gameCompanies.map(g => g.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})([^a-z0-9]|$)`);
const isGame = c => GAME.test(fold(c));
function normalise(raw, src) {
  if (!raw?.title || !raw.company || !/^https?:\/\//.test(raw.url || '')) return null;
  if (/referrals$/i.test(raw.company.trim())) return null; // boards kept for people an employee referred
  const age = raw.posted ? (now - new Date(raw.posted)) / 864e5 : null; if (age > (raw.direct ? cfg.maxAgeDaysCompanyBoard : cfg.maxAgeDays)) return null;
  const k = legalKey(raw.company), description = raw.description || '';
  const j = analyse(raw, { home: cfg.homeCountry, game: !!src.games || isGame(raw.company), licensed: { GB: registers.GB.get(k), NL: registers.NL.get(k) }, companySponsors: sponsorsByKey[companyKey(raw.company)] });
  if (!j || j.level === 'intern') return null;
  return { ...j, sources: [{ id: src.id, url: raw.url }], direct: !!raw.direct, description: description.length > cfg.descriptionLimit ? description.slice(0, cfg.descriptionLimit) + '…' : description };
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
const { open: stillOpen, gone } = await dropClosed(dedupe(all), cfg.cache.closed ||= {});
if (gone.length) console.log(`Left out, closed by the employer: ${gone.map(j => `${j.title} (${j.company})`).join('; ')}`);
const jobs = stillOpen.map(j => { while (used.has(j.id)) j.id += 'x'; used.add(j.id); return { ...j, firstSeen: seen.get(j.id) || (first && j.posted ? j.posted : now.toISOString()) }; }).sort((a, b) => a.id < b.id ? -1 : 1);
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
