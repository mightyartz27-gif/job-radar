// Workday refuses GitHub's servers, so this check runs elsewhere: node tools/check-closed.mjs, then commit pipeline/cache.json.
import fs from 'node:fs';
import { dropClosed } from '../pipeline/sources.mjs';
const file = new URL('../pipeline/cache.json', import.meta.url), cache = JSON.parse(fs.readFileSync(file));
const { jobs } = JSON.parse(fs.readFileSync(new URL('../site/data/jobs.json', import.meta.url)));
const { gone } = await dropClosed(jobs, cache.closed ||= {}, { wait: 1500 });
fs.writeFileSync(file, JSON.stringify(cache, null, 1));
console.log(gone.length ? `Closed: ${gone.map(j => `${j.title} (${j.company})`).join('; ')}` : 'No closed ad found');
