import fs from 'node:fs';
import { plain, decode } from '../site/lib/text.js';
import { makeSalary } from '../site/lib/salary.js';
import { classifyRole } from '../site/lib/roles.js';
import { readSignals, parsePlace } from '../site/lib/geo.js';

const UA = 'job-radar (+https://github.com/mightyartz27-gif/job-radar; personal job search)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function get(url, { json = true, tries = 3, ...opt } = {}) {
  for (let i = 1; ; i++) {
    let res, err;
    try { res = await fetch(url, { ...opt, headers: { 'user-agent': UA, accept: json ? 'application/json' : '*/*', ...opt.headers }, signal: AbortSignal.timeout(30000) }); } catch (e) { err = e; }
    if (res?.ok) return json ? res.json() : res.text();
    const status = res?.status, wait = Math.min(+(res?.headers.get('retry-after')) || i * 3, 30);
    if (i >= tries || (status && status < 500 && status !== 429)) throw new Error(status ? `HTTP ${status}` : (err?.cause?.code || err?.name || 'network error'));
    await sleep(wait * 1000);
  }
}
const iso = d => { if (!d) return null; const t = typeof d === 'number' ? new Date(d < 1e12 ? d * 1000 : d) : new Date(d); return isNaN(t) ? null : t.toISOString(); };
const place = (remote, text = '') => remote === true ? 'remote' : /\bhybrid\b/i.test(text) ? 'hybrid' : /\bremote\b/i.test(text) ? 'remote' : null;
const xml = (item, tag) => { const m = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)); return m ? decode(m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).trim() : ''; };
const items = x => x.split(/<item>/).slice(1);
const wanted = (t, d) => !!classifyRole(t, d);
const title = s => decode(String(s || '')).replace(/\s+/g, ' ').trim();

async function pool(list, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } })); return out; }
const nice = s => s.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/** "Product designer confirmé(e) (H/F) – UX/UI, Figma / Tunis" -> "Product designer confirmé(e)" */
export const shortTitle = t => title(t).replace(/\s+[–—|]\s.*$/, '').replace(/\s+\/\s+[^/]*$/, '').replace(/\s*\((?:h\/f|f\/h|m\/f|f\/m)[^)]*\)/ig, '').trim();
const TN_MODE = m => /t[ée]l[ée]travail|remote/i.test(m) && !/hybride|sur site/i.test(m) ? 'remote' : /hybride/i.test(m) ? 'hybrid' : 'onsite';
export async function tunisian(list, base) {
  const found = list.filter(j => wanted(shortTitle(j.t)) && !/\b(formateur|formatrice|enseignant)/i.test(j.t));
  return pool(found, 2, async j => {
    let text = ''; try { if (j.md?.startsWith(base)) text = await get(j.md, { json: false }); await sleep(400); } catch { /* the title and place are still useful */ }
    const years = text.match(/\*\*Expérience\s*:?\*\*\s*:?\s*(.*)/)?.[1], body = plain(text.split(/^## Description\s*$/m)[1] || '');
    return { title: shortTitle(j.t), company: j.company, url: j.url, workplace: TN_MODE(j.mode), location: `${j.city}, Tunisie`.replace(/, Tunisie, Tunisie$/, ', Tunisie'), type: j.type, posted: iso(j.posted), description: body && years && /\d/.test(years) ? `${body}\n\nExpérience : ${years.match(/\d+/)[0]} ans d'expérience` : body };
  });
}
/** pipeline/feeds/<id>.json = { updated, jobs: [{ title, company, url, location, workplace, posted, description }] } */
export function readFeed(id, now = Date.now()) {
  let f; try { f = JSON.parse(fs.readFileSync(new URL(`./feeds/${id}.json`, import.meta.url))); } catch { return Object.assign([], { note: 'Nothing received yet' }); }
  const days = (now - new Date(f.updated)) / 864e5; if (!(days < 8)) throw new Error(`the daily task last sent jobs on ${String(f.updated).slice(0, 10)}`);
  return Object.assign(f.jobs.map(j => ({ workplace: null, description: '', ...j })), { note: `Read by the daily task on ${f.updated.slice(0, 10)}` });
}
/** The public list on tanitjobs.com/llms-full.txt -> raw jobs. */
export async function tanitJobs() {
  const x = await get('https://www.tanitjobs.com/llms-full.txt', { json: false });
  const list = x.split('\n').filter(l => /^- .* \| https:\/\/www\.tanitjobs\.com\/job\//.test(l)).map(l => { const [t, company, city, type, posted, url, md, mode = ''] = l.slice(2).split(' | ').map(v => v.trim()); return { t, company, city, type, posted, url, md, mode }; });
  if (list.length < 50) throw new Error('the list of ads has a new format');
  return tunisian(list, 'https://www.tanitjobs.com/offres-md/');
}
/** Jobgether lists a place together with every region above it: "Europe, EMEA, Spain" means Spain. */
export function jobgetherPlace(l = '') {
  if (/\banywhere\b/i.test(l)) return 'Worldwide';
  const parts = l.split(/,\s*/), countries = parts.filter(p => parsePlace(p).countries.length); if (countries.length) return countries.join(', ');
  const regions = parts.filter(p => !/^emea$/i.test(p)); return (regions.length ? regions : parts).join(', ');
}

/** The first JobPosting block on a page, or null. */
function jobPosting(page) {
  for (const [, t] of page.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) { try { const d = JSON.parse(t.replace(/[\u0000-\u001f]+/g, ' ')); if (d['@type'] === 'JobPosting') return d; } catch { /* not readable, the feed's own text is used */ } }
  return null;
}
/** Full text of an ad page, when the site gives it as job data. */
async function fullText(url) { try { return plain(jobPosting(await get(url, { json: false }))?.description || ''); } catch { return ''; } }
const noGender = t => title(t).replace(/\s*\((?:[a-z*]+\s*[\/|]\s*)+[a-z*]+\)/ig, '').trim();
/** AFJV feed: "Studio recrute un(e) Titre. Poste basé à Rennes (35)" */
export function afjvItem(i) {
  const t = title(xml(i, 'title')), text = title(xml(i, 'description')), cats = [...i.matchAll(/<category>(.*?)<\/category>/g)].map(m => decode(m[1])), m = text.match(/^(.*?) recrute\b[\s\S]*?(?:Postes? bas[ée]e?s? (?:à|en|au|aux) (.*?)\.?)?$/);
  const country = cats.find(c => c !== 'France' && parsePlace(c).countries.length) || 'France', city = (m?.[2] || '').replace(/\s*\(\d+\w?\)/, '');
  return m && !cats.includes('Stage') && !cats.includes('Alternance') && { title: t.replace(/\s*\(?\bH\/F(?:\/N?[BX])?\b\)?/i, '').trim(), company: m[1], url: xml(i, 'link'), workplace: /t[ée]l[ée]travail|remote/i.test(`${t} ${text}`) ? 'remote' : null, location: [city, country].filter(Boolean).join(', '), type: cats.find(c => /^(CDI|CDD|Freelance)$/.test(c)), posted: iso(xml(i, 'pubDate')), description: text };
}
/** UI Peeps shows each role as a card: studio, date, title with the studio's own link, place, short text. */
export function uiPeepsCards(page) {
  return page.split(/<time datetime="/).slice(1).map((c, n, all) => {
    const before = (n ? all[n - 1] : page.split(/<time datetime="/)[0]).match(/white-space:nowrap">([^<]+)<\/span><span[^>]*>$/), h = c.match(/<h3[^>]*><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/h3>/); if (!before || !h) return null;
    const rest = c.slice(c.indexOf('</h3>') + 5).split(/<button|Apply</)[0], bits = [...rest.matchAll(/>([^<>]+)</g)].map(m => title(m[1])).filter(Boolean), place = bits[0] || '', tags = bits.slice(1);
    const mode = tags.find(b => /^(remote|hybrid|on-site|remote \/ hybrid)$/i.test(b)) || '';
    return { title: title(h[2]), company: title(before[1]).split(' / ').at(-1), url: decode(h[1]), location: /remote worldwide|^worldwide/i.test(place) ? 'Worldwide' : place, workplace: /^remote/i.test(mode) ? 'remote' : /hybrid/i.test(mode) ? 'hybrid' : /on-site/i.test(mode) ? 'onsite' : null, posted: iso(c.slice(0, 10)), description: tags.filter(b => b.length > 30).join('\n') };
  }).filter(Boolean);
}
/** EnglishJobs in its text format, made for programs. Dates have no year: the most recent one is meant. */
export function englishJobs(md, host, country, now = new Date()) {
  return [...md.matchAll(/^\[### ([^\n]+?)\]\((\/clickout\/(\w+)[^)\s]*)\)\s*\n+((?:\* .*\n)+)([\s\S]*?)(?=^report problem|(?![\s\S]))/gm)].map(([, t, link, id, list, text]) => {
    const [company, city, date = ''] = list.trim().split('\n').map(l => l.slice(2).trim()), name = title(t.replace(/\*/g, '')), clean = title(text.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\*/g, ''));
    let d = new Date(`${date} ${now.getUTCFullYear()} UTC`); if (d - now > 2 * 864e5) d = new Date(`${date} ${now.getUTCFullYear() - 1} UTC`);
    // The signed link changes every day, so the ad's address is a search that finds it again.
    return { id, title: name, company, url: `https://${host}/jobs/${encodeURIComponent(`${noGender(name)} ${company}`.replace(/[\/?#%]/g, ' '))}`, applyUrl: `https://${host}${link}`, workplace: /^\* remote work/m.test(list) ? 'remote' : null, location: parsePlace(city).countries.length ? city : `${city}, ${country}`, posted: isNaN(d) ? null : d.toISOString(), description: clean };
  });
}

/** Workday page of an ad -> the address of its data, or null when the link is not a Workday ad. */
export function workdayAd(url = '') {
  const m = url.match(/^https:\/\/([^./]+)\.([^/]+\.myworkdayjobs\.com|myworkdayjobs\.com)\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/?#]+)(\/job\/[^?#]+)/);
  return m && `https://${m[1]}.${m[2]}/wday/cxs/${m[1]}/${m[3]}${m[4].replace(/\/apply(\/.*)?$/, '')}`;
}
/** Only Workday's own "this ad is gone" answer counts. A block or a network problem never hides a job. */
export const adIsGone = (status, body = '') => status === 404 || (status === 403 && /"errorCode"\s*:\s*"S22"/.test(body));
/** Boards keep Workday ads for weeks after the employer closed them: leave those out. Slow on purpose, Workday allows few requests.
 *  known = { address: day found closed }, kept between searches. Only jobs open to Aziz are checked, oldest first. */
export async function dropClosed(jobs, known = {}, { wait = 4000, now = new Date() } = {}) {
  const link = j => workdayAd(j.applyUrl || '') || workdayAd(j.url), day = now.toISOString().slice(0, 10), answers = {};
  const count = k => { answers[k] = (answers[k] || 0) + 1; };
  const all = new Set(jobs.map(link).filter(Boolean)); for (const u of Object.keys(known)) if (!all.has(u)) delete known[u];
  const list = jobs.filter(j => link(j) && !known[link(j)] && !['regional', 'restricted'].includes(j.geo?.cls)).sort((a, b) => String(a.posted || '').localeCompare(String(b.posted || '')));
  let busy = 0;
  for (const j of list) {
    if (busy >= 3) { count('not checked'); continue; }
    try {
      const r = await fetch(link(j), { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) }), body = r.ok ? '' : await r.text();
      if (r.status === 429) { busy++; count('too many requests'); await sleep(wait * 8); continue; }
      count(r.ok ? 'open' : adIsGone(r.status, body) ? 'closed' : `answer ${r.status}`); if (adIsGone(r.status, body)) known[link(j)] = day;
    } catch { count('no answer'); /* not sure, so the job stays */ }
    await sleep(wait);
  }
  console.log('Workday ads checked:', answers);
  return { open: jobs.filter(j => !known[link(j)]), gone: jobs.filter(j => known[link(j)]) };
}

/* Every source returns plain job objects. A thrown error only affects that source. */
export const SOURCES = [
  { id: 'himalayas', name: 'Himalayas', home: 'https://himalayas.app', kind: 'board', async run(cfg) {
    const seen = new Map();
    for (const q of cfg.himalayasQueries) for (const extra of ['&worldwide=true', `&country=${cfg.homeCountry}`, '&country=DE', '&country=FR', '&country=AE', '']) {
      const d = await get(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&sort=recent${extra}`);
      for (const j of d.jobs || []) if (!j.expiryDate || j.expiryDate * 1000 > Date.now()) seen.set(j.guid, j);
      await sleep(350);
    }
    return [...seen.values()].map(j => ({ title: title(j.title), company: j.companyName, url: j.applicationLink, workplace: 'remote', location: (j.locationRestrictions || []).length ? '' : 'Worldwide', allowedCountries: j.locationRestrictions || [], salary: makeSalary(j.minSalary, j.maxSalary, j.currency, { annual: 'year', hourly: 'hour', monthly: 'month' }[j.salaryPeriod] || 'year'), type: j.employmentType, posted: iso(j.pubDate), description: plain(j.description) }));
  } },
  { id: 'remotive', name: 'Remotive', home: 'https://remotive.com', kind: 'board', async run() {
    const d = await get('https://remotive.com/api/remote-jobs?category=design');
    return d.jobs.map(j => ({ title: title(j.title), company: j.company_name, url: j.url, workplace: 'remote', location: j.candidate_required_location, type: j.job_type?.replace('_', ' '), posted: iso(j.publication_date + 'Z'), description: plain(j.description), payText: j.salary }));
  } },
  { id: 'remoteok', name: 'Remote OK', home: 'https://remoteok.com', kind: 'board', async run() {
    const seen = new Map();
    for (const u of ['https://remoteok.com/api', 'https://remoteok.com/api?tag=design', 'https://remoteok.com/api?tag=ux']) { for (const j of await get(u)) if (j.id) seen.set(j.id, j); await sleep(1500); }
    return [...seen.values()].map(j => ({ title: title(j.position), company: decode(j.company), url: j.url, workplace: 'remote', location: j.location, salary: makeSalary(j.salary_min, j.salary_max, 'USD'), posted: iso(j.date), description: plain(j.description) }));
  } },
  { id: 'jobicy', name: 'Jobicy', home: 'https://jobicy.com', kind: 'board', async run() {
    const d = await get('https://jobicy.com/api/jobs?count=100&industry=design-multimedia');
    return d.jobs.map(j => ({ title: title(j.jobTitle), company: decode(j.companyName), url: j.url, workplace: 'remote', location: j.jobGeo === 'Anywhere' ? 'Worldwide' : j.jobGeo, type: [].concat(j.jobType)[0], salary: makeSalary(j.salaryMin ?? j.annualSalaryMin, j.salaryMax ?? j.annualSalaryMax, j.salaryCurrency, { hourly: 'hour', monthly: 'month' }[j.salaryPeriod] || 'year'), posted: iso(j.pubDate), description: plain(j.jobDescription) }));
  } },
  { id: 'wwr', name: 'We Work Remotely', home: 'https://weworkremotely.com', kind: 'board', async run() {
    const x = await get('https://weworkremotely.com/categories/remote-design-jobs.rss', { json: false });
    return items(x).map(i => { const [company, ...t] = xml(i, 'title').split(': '); const region = xml(i, 'region'), country = xml(i, 'country').replace(/[^\p{L}, ]/gu, ''), text = plain(xml(i, 'description')), hq = text.match(/^Headquarters:\s*(.*)$/m)?.[1] || ''; return { title: title(t.join(': ')), company, url: xml(i, 'link'), workplace: 'remote', location: /\bremote\b/i.test(hq) && !/anywhere|world|global/i.test(hq) ? hq : /anywhere in the world/i.test(region) ? 'Worldwide' : [region, country].filter(Boolean).join(', '), type: xml(i, 'type'), posted: iso(xml(i, 'pubDate')), description: text }; });
  } },
  { id: 'arbeitnow', name: 'Arbeitnow', home: 'https://www.arbeitnow.com', kind: 'board', async run() {
    const sites = [['www.arbeitnow.com', 'Germany', 12]], failed = []; // the UK, Dutch and French sites refuse GitHub's servers
    const all = await Promise.all(sites.map(async ([host, country, pages]) => {
      const out = [];
      try {
        for (let p = 1; p <= pages; p++) {
          const d = await get(`https://${host}/api/job-board-api?page=${p}`); if (!d.data?.length) break;
          for (const j of d.data) if (wanted(j.title)) out.push({ title: title(j.title), company: decode(j.company_name), url: j.url, workplace: j.remote ? 'remote' : null, location: parsePlace(j.location).countries.length ? j.location : `${j.location || ''}, ${country}`.replace(/^, /, ''), type: j.job_types?.[0], posted: iso(j.created_at), description: plain(j.description) });
          if (!d.links?.next) break; await sleep(700);
        }
      } catch (e) { failed.push(`${country} (${e.message})`); }
      return out;
    }));
    if (failed.length === sites.length) throw new Error(`no site answered: ${failed[0]}`);
    return Object.assign(all.flat(), { note: failed.length ? `Missing: ${failed.join(', ')}` : undefined });
  } },
  { id: 'workingnomads', name: 'Working Nomads', home: 'https://www.workingnomads.com', kind: 'board', async run() {
    const d = await get('https://www.workingnomads.com/api/exposed_jobs/');
    return d.map(j => ({ title: title(j.title), company: j.company_name, url: j.url, workplace: 'remote', location: /^(anywhere|worldwide)$/i.test(j.location) ? 'Worldwide' : j.location, posted: iso(j.pub_date), description: plain(j.description) }));
  } },
  { id: 'uxjobs', name: 'UX Jobs', home: 'https://jobs.uxjobs.io', kind: 'board', async run(cfg) {
    const seen = new Map();
    for (const f of ['latest', 'remote', 'senior-remote']) for (const j of (await get(`https://jobs.uxjobs.io/api/export/partner/${f}.json`)).jobs) seen.set(j.url.split('?')[0], j);
    const rpc = async (name, args) => {
      const t = await get('https://mcp.uxjobs.io/mcp', { json: false, method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
      const r = JSON.parse(t.includes('data:') ? t.split('data:').at(-1) : t).result; return r.structuredContent || JSON.parse(r.content[0].text);
    };
    for (const a of [...cfg.uxJobsCountries.map(country => ({ country })), { remote_from: 'Anywhere' }, { query: 'game' }, { query: 'visa sponsorship' }]) { for (const j of (await rpc('search_jobs', { limit: 50, posted_within_days: 45, ...a })).results || []) seen.set(j.url.split('?')[0], j); await sleep(300); }
    // Ask for the employer's own apply link once per listing; later runs reuse the answer.
    const todo = [...seen.keys()].filter(u => !cfg.cache.apply[u]).slice(0, 400);
    await pool(todo, 4, async u => { try { const r = await rpc('get_job', { id: seen.get(u).id }); cfg.cache.apply[u] = { apply: r.apply_url || null, note: readSignals((r.description_excerpt || '').split(/\n\n.* is hiring /)[0]) }; } catch { /* tried again next run */ } });
    for (const u of Object.keys(cfg.cache.apply)) if (!seen.has(u)) delete cfg.cache.apply[u];
    for (const [u, { apply }] of Object.entries(cfg.cache.apply)) {
      const b = boardOf(apply); if (!b) continue;
      const list = cfg.boards[b[0]] ||= []; if (!list.some(x => x.toLowerCase() === b[1].toLowerCase())) { list.push(b[1]); (cfg.cache.boards[b[0]] ||= []).push(b[1]); cfg.names[b[1]] ??= seen.get(u).company; }
      cfg.cache.names[b[1]] ??= seen.get(u).company;
    }
    return [...seen.entries()].map(([url, j]) => ({ title: title(j.title), company: j.company, url, applyUrl: cfg.cache.apply[url]?.apply, signals: cfg.cache.apply[url]?.note, workplace: j.workplace || (j.remote ? 'remote' : null), location: j.remote_from?.includes('Anywhere') || /^anywhere$/i.test(j.location) ? 'Worldwide' : [j.location, j.country_name || (j.country && new Intl.DisplayNames(['en'], { type: 'region' }).of(j.country))].filter(Boolean).join(', '), type: j.employment_type, payText: j.salary, posted: iso(j.posted_at), description: '' }));
  } },
  { id: 'dribbble', name: 'Dribbble', home: 'https://dribbble.com/jobs', kind: 'board', async run() {
    const x = await get('https://dribbble.com/jobs.rss', { json: false });
    return items(x).map(i => { const m = xml(i, 'title').match(/^(.*?) is hiring for a position of (.*) in (.*)$/); return m && { title: title(m[2]), company: m[1], url: xml(i, 'link').split('?')[0], workplace: /remote|anywhere/i.test(m[3]) ? 'remote' : null, location: m[3], posted: iso(xml(i, 'pubDate')), description: '' }; }).filter(Boolean);
  } },
  { id: 'remotegamejobs', name: 'Remote Game Jobs', home: 'https://remotegamejobs.com', kind: 'board', games: true, async run() {
    const x = await get('https://remotegamejobs.com/feed.rss', { json: false });
    return items(x).map(i => { const m = xml(i, 'title').match(/^(.*?) is hiring (?:an? )?(.*?)(?: \(Remote Job\))?$/); return m && { title: title(m[2]), company: m[1], url: xml(i, 'link'), workplace: 'remote', location: 'Remote', posted: iso(xml(i, 'pubDate')), description: plain(xml(i, 'description')) }; }).filter(Boolean);
  } },
  { id: 'workwithindies', name: 'Work With Indies', home: 'https://www.workwithindies.com', kind: 'board', games: true, async run() {
    const x = await get('https://workwithindies.com/careers/rss.xml', { json: false });
    return items(x).map(i => { const m = xml(i, 'title').match(/^(.*?) is hiring (?:an? )?(.*?) to work from (.*)$/); return m && { title: title(m[2]), company: m[1], url: xml(i, 'link'), workplace: /anywhere|remote/i.test(m[3]) ? 'remote' : null, location: /^anywhere$/i.test(m[3]) ? 'Worldwide' : m[3], posted: iso(xml(i, 'pubDate')), description: plain(xml(i, 'description')) }; }).filter(Boolean);
  } },
  { id: 'uipeeps', name: 'UI Peeps (game UI)', home: 'https://uipeeps.com/jobs', kind: 'board', games: true, async run() {
    const list = uiPeepsCards(await get('https://uipeeps.com/jobs', { json: false })); if (!list.length) throw new Error('the page has a new format');
    return Object.assign(list, { note: 'The newest roles shown on its first page' });
  } },
  { id: 'thehive', name: 'The Hive (games)', home: 'https://thehive.games/jobs', kind: 'board', games: true, async run() {
    const seen = new Map();
    for (const r of ['ux-designer', 'ui-designer']) { for (const m of (await get(`https://thehive.games/role/${r}`, { json: false })).matchAll(/<h2><a href="(\/job\/[^"]+)">([\s\S]*?)<\/a><\/h2>/g)) seen.set(m[1], title(m[2])); await sleep(1100); }
    if (!seen.size) throw new Error('the page has a new format');
    const out = [];
    for (const [path, name] of seen) {
      if (!wanted(name, '')) continue;
      let d; try { d = jobPosting(await get(`https://thehive.games${path}`, { json: false })); } catch { /* one closed ad does not stop the rest */ } await sleep(1100); if (!d) continue;
      const a = [].concat(d.jobLocation || [])[0]?.address || {}, remote = d.jobLocationType === 'TELECOMMUTE';
      out.push({ title: name, company: title(d.hiringOrganization?.name), url: `https://thehive.games${path}`, workplace: remote ? 'remote' : null, location: [a.addressLocality, a.addressCountry?.name || a.addressCountry].filter(Boolean).join(', '), posted: iso(d.datePosted), description: plain(d.description || '') });
    }
    return out;
  } },
  { id: 'afjv', name: 'AFJV (games, France)', home: 'https://emploi.afjv.com', kind: 'board', games: true, async run() {
    const list = items(await get('https://emploi.afjv.com/rss.xml', { json: false })).map(afjvItem).filter(j => j && wanted(j.title, j.description) && classifyRole(j.title, j.description).category !== 'game-design'); // it lists many pure game design jobs
    for (const j of list) { const text = await fullText(j.url); if (text) j.description = text; await sleep(1100); }
    return list;
  } },
  { id: 'berlinstartup', name: 'Berlin Startup Jobs', home: 'https://berlinstartupjobs.com/design-ux/', kind: 'board', async run() {
    const list = items(await get('https://berlinstartupjobs.com/design-ux/feed/', { json: false })).map(i => { const [t, company] = title(xml(i, 'title')).split(' // '); return company && { title: t, company, url: xml(i, 'link'), workplace: null, location: 'Berlin, Germany', posted: iso(xml(i, 'pubDate')), description: plain(xml(i, 'description')) }; }).filter(Boolean);
    for (const j of list) { const text = await fullText(j.url); if (text) j.description = text; await sleep(1100); }
    return list;
  } },
  { id: 'germantech', name: 'GermanTechJobs', home: 'https://germantechjobs.de', kind: 'board', async run() {
    return items(await get('https://germantechjobs.de/rss', { json: false })).map(i => { const m = title(xml(i, 'title')).match(/^(.*) @ (.*?)(?: \[(.*)\])?$/); if (!m) return null; const description = plain(xml(i, 'description')); return wanted(m[1], description) && { title: m[1], company: m[2], url: xml(i, 'link').split('?')[0], workplace: place(null, m[1]), location: 'Germany', payText: m[3], posted: iso(xml(i, 'pubDate')), description }; }).filter(Boolean);
  } },
  { id: 'englishjobs', name: 'EnglishJobs (Germany, France)', home: 'https://englishjobs.de', kind: 'board', async run() {
    const seen = new Map(); let pages = 0;
    for (const [host, country] of [['englishjobs.de', 'Germany'], ['englishjobs.fr', 'France']]) for (const q of ['ux designer', 'product designer', 'ui designer', 'game ui']) {
      const md = await get(`https://${host}/jobs/${encodeURIComponent(q)}?format=markdown`, { json: false }); pages++;
      for (const { id, ...j } of englishJobs(md, host, country)) if (wanted(j.title, j.description)) seen.set(id, j);
      await sleep(1500);
    }
    if (!pages) throw new Error('no page answered');
    return [...seen.values()];
  } },
  // Keejob publishes a full list of open ads (one line each) plus a text version of every ad, made for automatic reading.
  // TanitJobs has the same but refuses GitHub's servers, and LinkedIn only sends jobs by email. Claude's daily task
  // reads both and saves what it finds in pipeline/feeds; these two sources only read those files.
  { id: 'tanitjobs', name: 'TanitJobs (Tunisia)', home: 'https://www.tanitjobs.com', kind: 'board', async run() { return readFeed('tanitjobs'); } },
  { id: 'linkedin', name: 'LinkedIn alerts', home: 'https://www.linkedin.com/jobs/', kind: 'board', async run() { return readFeed('linkedin'); } },
  { id: 'keejob', name: 'Keejob (Tunisia)', home: 'https://www.keejob.com', kind: 'board', async run() {
    const x = await get('https://www.keejob.com/llms-full.txt', { json: false });
    const list = [...x.matchAll(/^- \[(.+?)\]\((https:\/\/www\.keejob\.com\/offres-emploi\/[^)]+)\.md\): (.*)$/gm)].map(([, t, base, rest]) => { const [company, city, type, mode = '', date = ''] = rest.replace(/\\/g, '').split(' · '); return { t, company, city, type, mode, posted: date.replace(/\D*(\d{4}-\d\d-\d\d).*/, '$1'), url: base + '/', md: base + '.md' }; });
    if (list.length < 50) throw new Error('the list of ads has a new format');
    return tunisian(list, 'https://www.keejob.com/offres-emploi/');
  } },
  { id: 'jobgether', name: 'Jobgether', home: 'https://jobgether.com', kind: 'board', async run(cfg) {
    const seen = new Map();
    for (const keyword of cfg.jobgetherQueries) for (const where of ['tunisia', 'anywhere']) {
      const d = await get(`https://jobgether.com/astroapi/ai/jobs.json?${new URLSearchParams({ keyword, locations: where, limit: 25, sort: 'date', postedWithin: 60 })}`);
      for (const j of d.jobs || []) seen.set(j.id, j);
      await sleep(1500);
    }
    return [...seen.values()].map(j => { const m = (j.salaryRange || '').match(/^(\d+)-(\d+) ([A-Z]{3})$/); return { title: title(j.title), company: j.company, url: j.url, workplace: 'remote', location: jobgetherPlace(j.location), type: j.contractType, salary: m ? makeSalary(+m[1], +m[2], m[3]) : null, posted: iso(j.postedAt), description: '' }; });
  } },
  { id: 'jobtech', name: 'Platsbanken (Sweden)', home: 'https://arbetsformedlingen.se/platsbanken/', kind: 'board', async run() {
    const seen = new Map();
    for (const q of ['ux designer', 'ui designer', 'product designer', 'interaktionsdesigner']) { for (const j of (await get(`https://jobsearch.api.jobtechdev.se/search?q=${encodeURIComponent(q)}&limit=60&sort=pubdate-desc`)).hits) seen.set(j.id, j); await sleep(400); }
    return [...seen.values()].filter(j => !j.removed && wanted(j.headline, j.description?.text)).map(j => ({ title: title(j.headline), company: j.employer?.name, url: j.webpage_url, applyUrl: j.application_details?.url, workplace: place(null, `${j.headline} ${j.workplace_model?.label || ''}`), location: [j.workplace_address?.municipality, 'Sweden'].filter(Boolean).join(', '), type: j.working_hours_type?.label, posted: iso(j.publication_date), description: plain(j.description?.text) }));
  } },
  { id: 'rwfa', name: 'Real Work From Anywhere', home: 'https://www.realworkfromanywhere.com', kind: 'board', async run() {
    const x = await get('https://www.realworkfromanywhere.com/rss.xml', { json: false });
    return items(x).map(i => { const company = xml(i, 'author'), t = xml(i, 'title'); return { title: title(t.endsWith(` at ${company}`) ? t.slice(0, -company.length - 4) : t), company, url: xml(i, 'link'), workplace: 'remote', location: 'Worldwide', posted: iso(xml(i, 'pubDate')), description: plain(xml(i, 'description')) }; });
  } },
  { id: 'remote1st', name: 'Remote1st (Europe)', home: 'https://www.remote1stjobs.com', kind: 'board', async run() {
    const x = await get('https://www.remote1stjobs.com/jobs.rss', { json: false });
    return items(x).map(i => ({ title: title(xml(i, 'title')), company: xml(i, 'author'), url: xml(i, 'link'), workplace: 'remote', location: xml(i, 'location'), payText: xml(i, 'salary'), posted: iso(xml(i, 'pubDate')), description: plain(xml(i, 'description')).replace(/View this job and apply on Remote1st\s*$/, '') }));
  } },
  { id: 'adzuna', name: 'Adzuna', home: 'https://www.adzuna.com', kind: 'board', needs: ['ADZUNA_APP_ID', 'ADZUNA_APP_KEY'], async run(cfg) {
    const out = [];
    for (const c of cfg.adzunaCountries) for (const what of ['ux designer', 'product designer']) {
      const d = await get(`https://api.adzuna.com/v1/api/jobs/${c}/search/1?app_id=${process.env.ADZUNA_APP_ID}&app_key=${process.env.ADZUNA_APP_KEY}&results_per_page=50&max_days_old=30&what=${encodeURIComponent(what)}`);
      for (const j of d.results || []) out.push({ title: title(plain(j.title)), company: j.company?.display_name, url: j.redirect_url, workplace: place(null, j.title + ' ' + j.description), location: `${j.location?.display_name}, ${c.toUpperCase() === 'GB' ? 'UK' : { de: 'Germany', fr: 'France', nl: 'Netherlands' }[c]}`, salary: j.salary_is_predicted === '1' ? null : makeSalary(j.salary_min, j.salary_max, c === 'gb' ? 'GBP' : 'EUR'), posted: iso(j.created), description: plain(j.description) });
      await sleep(1000);
    }
    return out;
  } },
  ...['greenhouse', 'lever', 'ashby', 'teamtailor', 'personio', 'recruitee', 'smartrecruiters', 'workable'].map(ats => ({ id: ats, kind: 'company', after: 'uxjobs', name: { greenhouse: 'Greenhouse company pages', lever: 'Lever company pages', ashby: 'Ashby company pages', teamtailor: 'Teamtailor company pages', personio: 'Personio company pages', recruitee: 'Recruitee company pages', smartrecruiters: 'SmartRecruiters company pages', workable: 'Workable company pages' }[ats], home: { greenhouse: 'https://www.greenhouse.com', lever: 'https://www.lever.co', ashby: 'https://www.ashbyhq.com', teamtailor: 'https://www.teamtailor.com', personio: 'https://www.personio.com', recruitee: 'https://recruitee.com', smartrecruiters: 'https://www.smartrecruiters.com', workable: 'https://www.workable.com' }[ats], async run(cfg) {
    const failed = [], list = cfg.boards[ats] || []; if (!list.length) return Object.assign([], { note: 'No companies found yet' });
    const res = await pool(list, ats === 'workable' ? 1 : 5, async slug => { try { if (ats === 'workable') await sleep(1500); return (await ATS[ats](slug, t => evidence(cfg, cfg.names[slug] || cfg.cache.names[slug] || nice(slug), t))).map(j => ({ company: cfg.names[slug] || cfg.cache.names[slug] || nice(slug), direct: true, ...j })); } catch (e) { failed.push(`${cfg.names[slug] || cfg.cache.names[slug] || nice(slug)} (${e.message})`); return []; } });
    if (failed.length === list.length) throw new Error(`no company page answered: ${failed[0]}`);
    return Object.assign(res.flat(), { note: failed.length ? `${list.length - failed.length} of ${list.length} companies answered. Missing: ${failed.slice(0, 4).join(', ')}` : `${list.length} companies` });
  } }))
];

const ATS = {
  async greenhouse(slug, ad) {
    const { jobs } = await get(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`);
    return jobs.map(d => { const loc = d.location?.name || '', description = plain(d.content); ad({ title: d.title, location: loc, description }); return wanted(d.title, description) && { ...(d.company_name && d.company_name.length < 40 ? { company: title(d.company_name) } : {}), title: title(d.title), url: d.absolute_url, location: loc, workplace: place(null, loc), posted: iso(d.first_published || d.updated_at), description }; }).filter(Boolean);
  },
  async teamtailor(host, ad) {
    const x = await get(`https://${host.includes('.') ? host : host + '.teamtailor.com'}/jobs.rss`, { json: false }), name = title(xml(x.split('<item>')[0], 'title'));
    return items(x).map(i => {
      const t = title(xml(i, 'title')), description = plain(xml(i, 'description')), status = xml(i, 'remoteStatus');
      const spots = i.split('<tt:location>').slice(1).map(l => ({ name: xml(l, 'tt:name'), city: xml(l, 'tt:city'), country: xml(l, 'tt:country') }));
      const anywhere = status === 'fully' && spots.some(l => /anywhere|worldwide/i.test(l.name)), location = anywhere ? 'Worldwide' : [...new Set(spots.map(l => [l.city || l.name, l.country].filter(Boolean).join(', ')))].join('; ');
      ad({ title: t, location, description });
      return wanted(t, description) && { ...(name ? { company: name } : {}), title: t, url: xml(i, 'link'), location, workplace: { fully: 'remote', hybrid: 'hybrid', none: 'onsite' }[status] || null, posted: iso(xml(i, 'pubDate')), description };
    }).filter(Boolean);
  },
  async personio(host, ad) {
    const x = await get(`https://${host}/xml?language=en`, { json: false });
    return x.split(/<position>/).slice(1).map(p => {
      const description = [...p.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/g)].map(m => `${xml(m[1], 'name')}\n${plain(xml(m[1], 'value'))}`).join('\n\n');
      const offices = [...new Set([...p.matchAll(/<office>([\s\S]*?)<\/office>/g)].map(m => decode(m[1])))].join('; '), t = title(xml(p, 'name'));
      ad({ title: t, location: offices, description });
      return wanted(t, description) && { title: t, url: `https://${host}/job/${xml(p, 'id')}`, location: offices, workplace: place(null, offices), type: xml(p, 'schedule'), posted: iso(xml(p, 'createdAt')), description };
    }).filter(Boolean);
  },
  async recruitee(host, ad) {
    return (await get(`https://${host.includes('.') ? host : host + '.recruitee.com'}/api/offers/`)).offers.map(j => { const description = plain(`${j.description}\n${j.requirements}`), location = j.location || [j.city, j.country].filter(Boolean).join(', '); ad({ title: j.title, location, description }); return wanted(j.title, description) && { title: title(j.title), url: j.careers_url, applyUrl: j.careers_apply_url, location: [location, j.country].filter(Boolean).join(', '), workplace: j.remote ? 'remote' : j.hybrid ? 'hybrid' : null, posted: iso(j.published_at || j.created_at), description }; }).filter(Boolean);
  },
  async lever(slug, ad) {
    const all = await get(`https://api.lever.co/v0/postings/${slug}?mode=json`).catch(() => get(`https://api.eu.lever.co/v0/postings/${slug}?mode=json`));
    for (const j of all) ad({ title: j.text, location: j.categories?.location, description: `${j.descriptionPlain}\n${j.additionalPlain || ''}` });
    return all.filter(j => wanted(j.text, j.descriptionPlain)).map(j => ({ title: title(j.text), url: j.hostedUrl, location: [...new Set([...(j.categories?.allLocations || []), j.categories?.location].filter(Boolean))].join('; ') + (j.country ? `, ${new Intl.DisplayNames(['en'], { type: 'region' }).of(j.country)}` : ''), workplace: { remote: 'remote', hybrid: 'hybrid', onsite: 'onsite', 'on-site': 'onsite' }[j.workplaceType] || null, type: j.categories?.commitment, salary: j.salaryRange ? makeSalary(j.salaryRange.min, j.salaryRange.max, j.salaryRange.currency, /hour/.test(j.salaryRange.interval) ? 'hour' : /month/.test(j.salaryRange.interval) ? 'month' : 'year') : null, posted: iso(j.createdAt), description: [j.descriptionPlain, ...(j.lists || []).map(l => `${l.text}\n${plain(l.content)}`), j.additionalPlain].filter(Boolean).join('\n\n') }));
  },
  async ashby(slug, ad) {
    const { jobs } = await get(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`);
    for (const j of jobs) ad({ title: j.title, location: j.location, description: j.descriptionPlain });
    return jobs.filter(j => j.isListed && wanted(j.title, j.descriptionPlain)).map(j => ({ title: title(j.title), url: j.jobUrl, applyUrl: j.applyUrl, location: [j.location, ...(j.secondaryLocations || []).map(l => l.location), j.address?.postalAddress?.addressCountry].filter(Boolean).join('; '), workplace: { Remote: 'remote', Hybrid: 'hybrid', OnSite: 'onsite' }[j.workplaceType] || (j.isRemote ? 'remote' : null), type: j.employmentType?.replace(/([a-z])([A-Z])/g, '$1 $2'), payText: j.compensation?.scrapeableCompensationSalarySummary || j.compensation?.compensationTierSummary, posted: iso(j.publishedAt), description: plain(j.descriptionHtml) }));
  },
  async smartrecruiters(slug) {
    const all = [];
    for (let o = 0; o < 1000; o += 100) { const d = await get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=${o}`); all.push(...d.content); if (o + 100 >= d.totalFound) break; }
    return pool(all.filter(j => wanted(j.name)), 3, async j => { const d = await get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings/${j.id}`); const s = d.jobAd?.sections || {}; return { title: title(d.name), url: d.postingUrl || `https://jobs.smartrecruiters.com/${slug}/${j.id}`, applyUrl: d.applyUrl, location: j.location?.fullLocation || '', workplace: j.location?.remote ? 'remote' : j.location?.hybrid ? 'hybrid' : 'onsite', type: d.typeOfEmployment?.label, posted: iso(d.releasedDate), description: ['companyDescription', 'jobDescription', 'qualifications', 'additionalInformation'].map(k => s[k]?.text && `${s[k].title || ''}\n${plain(s[k].text)}`).filter(Boolean).join('\n\n') }; });
  },
  async workable(slug) {
    const d = await get(`https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`);
    return d.jobs.filter(j => wanted(j.title, plain(j.description))).map(j => ({ ...(d.name ? { company: d.name } : {}), title: title(j.title), url: j.url, applyUrl: j.application_url, location: [j.city, j.state, j.country].filter(Boolean).join(', '), workplace: j.telecommuting ? 'remote' : null, type: j.employment_type, posted: iso(j.published_on), description: plain(j.description) }));
  }
};

/** Remembers, per company and country, an ad in which the company says it helps with visas. */
function evidence(cfg, company, ad) {
  if (!/visa|sponsor|work permit/i.test(ad.description || '')) return;
  const sig = readSignals(ad.description); if (!sig.sponsor?.ok) return;
  for (const c of parsePlace(ad.location).countries) (cfg.companySponsors[company] ||= {})[c] ??= { says: sig.sponsor.says, title: title(ad.title) };
}
/** Employer apply link -> [system, company id] when that system has a public jobs feed. */
export function boardOf(url) {
  let u; try { u = new URL(url); } catch { return null; }
  const h = u.hostname, first = decodeURIComponent(u.pathname.split('/')[1] || '');
  if (/^(job-)?boards(\.eu)?\.greenhouse\.io$/.test(h) && first && first !== 'embed') return ['greenhouse', first];
  if (/^jobs(\.eu)?\.lever\.co$/.test(h) && first) return ['lever', first];
  if (h === 'jobs.ashbyhq.com' && first) return ['ashby', first];
  if (h === 'jobs.smartrecruiters.com' && first) return ['smartrecruiters', first];
  if (h === 'apply.workable.com' && first && first !== 'j') return ['workable', first];
  if (/\.jobs\.personio\.(com|de)$/.test(h)) return ['personio', h];
  if (/\.recruitee\.com$/.test(h)) return ['recruitee', h];
  if (/\.teamtailor\.com$/.test(h)) return ['teamtailor', h];
  return null;
}
