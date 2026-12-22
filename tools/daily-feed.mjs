/* Used by Claude's daily task. Saves jobs that GitHub's servers cannot read themselves.
   node tools/daily-feed.mjs tanitjobs            reads TanitJobs' public list
   node tools/daily-feed.mjs linkedin found.json  adds jobs taken from LinkedIn alert emails
   found.json = [{ "title", "company", "location", "url", "workplace": "remote|hybrid|onsite|null", "posted": "YYYY-MM-DD" }] */
import fs from 'node:fs'; import { tanitJobs } from '../pipeline/sources.mjs';
const [kind, file] = process.argv.slice(2), dir = new URL('../pipeline/feeds/', import.meta.url), out = new URL(`${kind}.json`, dir);
fs.mkdirSync(dir, { recursive: true });
const old = (() => { try { return JSON.parse(fs.readFileSync(out)).jobs; } catch { return []; } })();
/** Only the public job page: tracking codes in alert links can identify the person. */
export const cleanLinkedIn = u => { const id = String(u).match(/^https:\/\/(?:[a-z]+\.)?linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[^/?#]*?-)?(\d{6,})(?:[/?#]|$)/)?.[1]; return id ? `https://www.linkedin.com/jobs/view/${id}/` : null; };
let jobs;
if (kind === 'tanitjobs') jobs = await tanitJobs();
else if (kind === 'linkedin') {
  const s = v => String(v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160), seen = new Map(old.map(j => [j.url, j])), today = new Date().toISOString().slice(0, 10); let bad = 0;
  for (const j of JSON.parse(fs.readFileSync(file))) {
    const url = cleanLinkedIn(j.url); if (!url || !s(j.title) || !s(j.company)) { bad++; continue; }
    if (!seen.has(url)) seen.set(url, { title: s(j.title), company: s(j.company), location: s(j.location), url, workplace: ['remote', 'hybrid', 'onsite'].includes(j.workplace) ? j.workplace : null, posted: /^\d{4}-\d\d-\d\d$/.test(j.posted) ? j.posted : today });
  }
  jobs = [...seen.values()].filter(j => Date.now() - new Date(j.posted) < 30 * 864e5); if (bad) console.log(`${bad} skipped: no LinkedIn job link, title or company`);
} else { console.error('Say tanitjobs or linkedin'); process.exit(1); }
const before = new Set(old.map(j => j.url)), fresh = jobs.filter(j => !before.has(j.url));
fs.writeFileSync(out, JSON.stringify({ updated: new Date().toISOString(), jobs }, null, 1) + '\n');
console.log(`${kind}: ${jobs.length} jobs, ${fresh.length} new`); for (const j of fresh) console.log(`- ${j.title}, ${j.company}, ${j.location}: ${j.url}`);
