import { unlock, loadProfile, saveProfile, lock, state, save, restore, cvs, blank } from './store.js';
import { score, SKILL_NAMES, TOPIC_NAMES, ROLES, LEVELS, GEO, OPEN, CONFIRMED, REGIONS, LANGS } from './match.js';
import { letter, message, answers, whyFits, words, cvHtml, handover, salaryAnswer } from './write.js';

const $ = (s, r = document) => r.querySelector(s), app = $('#app');
const e = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const href = u => /^https?:\/\//i.test(u || '') ? e(u) : '#';
const cname = c => new Intl.DisplayNames(['en'], { type: 'region' }).of(c);
const ago = d => { if (!d) return 'Date unknown'; const n = Math.floor((Date.now() - new Date(d)) / 864e5); return n < 1 ? 'Today' : n === 1 ? 'Yesterday' : n < 31 ? `${n} days ago` : `${Math.round(n / 30)} months ago`.replace(/^1 months/, '1 month'); };
const day = d => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const plural = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`;
let P = loadProfile(), newer = false, J = [], S = null, byId = new Map(), files = [], loadError = '';

const STATUS = { review: 'Ready for review', approved: 'Approved, not sent yet', submitted: 'Sent', interview: 'Interview', test: 'Design test', offer: 'Offer', rejected: 'Rejected', withdrawn: 'Withdrawn', saved: 'Saved for later' };
const ORDER = ['review', 'approved', 'interview', 'test', 'offer', 'submitted', 'saved', 'rejected', 'withdrawn'];

/* ---------- data ---------- */
async function load() {
  try {
    const [a, b] = await Promise.all(['data/jobs.json', 'data/status.json'].map(u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })));
    J = a.jobs; S = b; rescore();
  } catch { loadError = 'The job list did not load. Check your connection, then reload the page.'; }
  try { const l = await (await fetch('data/profile.lock', { cache: 'no-cache' })).json(); newer = !!l.u && l.u > (P.updated || ''); } catch { /* checked again next time */ }
  files = await cvs.all();
}
function rescore() { for (const j of J) j.s = score(j, P); byId = new Map(J.map(j => [j.id, j])); }
const jobOf = id => byId.get(id) || state.apps[id]?.job;
const isOpen = id => byId.has(id);
const place = j => { const n = j.countries.length; if (j.geo.cls === 'worldwide') return 'Anywhere'; if (j.location && j.location.length < 46 && !/;.*;/.test(j.location)) return j.location.replace(/\s*;\s*/g, ', ').split(', ').filter((x, i, a) => x && a.indexOf(x) === i).join(', '); return n ? j.countries.slice(0, 2).map(cname).join(', ') + (n > 2 ? ` and ${n - 2} more` : '') : 'Place not stated'; };
const mode = j => ({ remote: 'Remote', hybrid: 'Hybrid', onsite: 'On site' }[j.workplace] || '');
const money = s => { if (!s) return ''; const f = n => n >= 10000 ? Math.round(n / 1000) + 'k' : n.toLocaleString('en'); return `${f(s.min)}${s.max !== s.min ? '–' + f(s.max) : ''} ${s.cur || ''}${{ year: ' a year', month: ' a month', hour: ' an hour' }[s.per] || ''}`; };
const srcName = id => S?.sources.find(x => x.id === id)?.name || id;
const dupe = j => Object.entries(state.apps).find(([id, a]) => id !== j.id && ['submitted', 'interview', 'test', 'offer', 'approved'].includes(a.status) && a.job.company.toLowerCase() === j.company.toLowerCase() && a.job.title.toLowerCase() === j.title.toLowerCase());

const F0 = { q: '', region: 'all', access: 'open', role: '', level: '', mode: '', source: '', age: '', min: 0, pay: false, game: false, sort: 'score' };
const F = () => (state.filters = { ...F0, ...state.filters });
function list() {
  const f = F(), q = f.q.toLowerCase().split(/\s+/).filter(Boolean), reg = REGIONS.find(r => r[0] === f.region)?.[2] || (j => j.countries.includes(f.region.slice(2)));
  return J.filter(j => !state.hidden[j.id] && reg(j) && (f.access === 'open' ? OPEN.includes(j.geo.cls) : f.access === 'sure' ? CONFIRMED.includes(j.geo.cls) : f.access === 'maybe' ? !['regional', 'restricted'].includes(j.geo.cls) : true)
    && (!f.role || j.category === f.role) && (!f.level || j.level === f.level) && (!f.mode || j.workplace === f.mode) && (!f.source || j.sources.some(s => s.id === f.source)) && (!f.age || (j.posted && Date.now() - new Date(j.posted) < f.age * 864e5))
    && j.s.total >= f.min && (!f.pay || j.salary) && (!f.game || j.game) && q.every(w => `${j.title} ${j.company} ${j.location} ${j.countries.map(cname).join(' ')}`.toLowerCase().includes(w)))
    .sort((a, b) => f.sort === 'new' ? (b.posted || '').localeCompare(a.posted || '') : (!!a.s.blocked - !!b.s.blocked) || b.s.total - a.s.total);
}

/* ---------- pieces ---------- */
const I = { today: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>', jobs: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>', applications: '<path d="m4 12 16-8-5 16-3-7z"/>', documents: '<path d="M6 3h8l4 4v14H6zM9 12h6M9 16h6"/>', profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>', sources: '<path d="M4 6h16M4 12h16M4 18h10"/>' };
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
/** The route from home to the job: solid = open, dashed = ask first, broken = closed. */
const route = j => { const g = GEO[j.geo.cls]; return `<span class="route ${g.tone}"><i aria-hidden="true"></i><span>${e(g.label)}</span></span>`; };
const btn = (act, label, id = '', cls = '') => `<button class="btn ${cls}" data-act="${act}" data-id="${e(id)}">${label}</button>`;
const link = (u, label, cls = '') => `<a class="${cls}" href="${href(u)}" target="_blank" rel="noopener">${label}</a>`;
const opt = (v, l, cur) => `<option value="${e(v)}"${String(v) === String(cur) ? ' selected' : ''}>${e(l)}</option>`;
const row = (j, cur) => `<li><a class="job ${j.id === cur ? 'on' : ''}" href="#job/${j.id}" ${j.id === cur ? 'aria-current="true"' : ''}><span class="pts" title="${e(j.s.verdict)}">${j.s.total}</span><span class="main"><strong>${e(j.title)}</strong><span>${e(j.company)}, ${e(place(j))}</span><span class="meta">${route(j)}${j.salary ? `<span>${e(money(j.salary))}</span>` : ''}<span>${ago(j.posted)}</span>${state.apps[j.id] ? `<span class="st">${STATUS[state.apps[j.id].status]}</span>` : ''}</span></span></a></li>`;
const empty = (t, more = '') => `<div class="empty"><p>${t}</p>${more}</div>`;

function questions() {
  const q = [];
  const need = new Map(); for (const [id, a] of Object.entries(state.apps)) if (['review', 'approved'].includes(a.status) && !a.salary) { const s = salaryAnswer(a.job, P); if (s.missing && s.country) need.set(s.country, true); }
  for (const c of new Set([...need.keys(), 'FR', 'AE', 'SA'])) if (!P.answers.salary[c]) q.push({ k: 'salary', c, t: `Which yearly salary should I ask for in ${cname(c)}?`, now: need.has(c) });
  if (/on request/i.test(P.answers.references)) q.push({ k: 'refs', t: 'Do you have two references who agreed to be contacted? Until then, forms say “Available on request”.' });
  return q.sort((a, b) => !!b.now - !!a.now);
}
const curOf = c => ({ AE: 'AED', SA: 'SAR', QA: 'QAR', GB: 'GBP', US: 'USD', CH: 'CHF', CA: 'CAD', PL: 'PLN', SE: 'SEK' }[c] || 'EUR');
const askBox = q => q.k === 'salary' ? `<form class="ask" data-form="salary" data-c="${q.c}"><label for="q${q.c}">${e(q.t)}</label><div class="inline"><input id="q${q.c}" name="v" inputmode="numeric" placeholder="Amount" required><select name="cur" aria-label="Currency">${['EUR', 'USD', 'GBP', 'AED', 'SAR', 'QAR', 'CHF', 'CAD', 'PLN', 'SEK'].map(x => opt(x, x, curOf(q.c))).join('')}</select><button class="btn">Save</button></div></form>` : `<form class="ask" data-form="refs"><label for="qr">${e(q.t)}</label><div class="inline"><input id="qr" name="v" placeholder="Name, role, company, email" required><button class="btn">Save</button></div></form>`;

/* ---------- pages ---------- */
const pages = {
  today() {
    const since = state.prevSeen || state.seenAt, best = J.filter(j => OPEN.includes(j.geo.cls) && !j.s.blocked && !state.apps[j.id] && !state.hidden[j.id]).sort((a, b) => b.s.total - a.s.total);
    const news = since ? best.filter(j => j.firstSeen > since) : [], A = Object.entries(state.apps), by = s => A.filter(([, a]) => a.status === s);
    const due = A.filter(([, a]) => a.follow && new Date(a.follow) <= new Date() && !['rejected', 'withdrawn', 'offer'].includes(a.status)), iv = A.filter(([, a]) => a.when && new Date(a.when) > Date.now() - 864e5).sort((a, b) => a[1].when.localeCompare(b[1].when));
    const wk = (S?.history || []).filter(h => Date.now() - new Date(h.at) < 7 * 864e5).reduce((n, h) => n + h.fresh, 0), bad = (S?.sources || []).filter(s => s.state === 'error'), auto = state.settings.mode === 'auto', q = questions();
    const todo = [by('review').length && `<li><a href="#applications">${plural(by('review').length, 'application')} waiting for your review</a></li>`, by('approved').length && `<li><a href="#applications">${plural(by('approved').length, 'approved application')} not sent yet</a></li>`, ...due.map(([id, a]) => `<li><a href="#apply/${id}">Follow up with ${e(a.job.company)}</a></li>`), ...iv.map(([id, a]) => `<li><a href="#apply/${id}">${STATUS[a.status] || 'Meeting'} with ${e(a.job.company)}, ${new Date(a.when).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</a></li>`), bad.length && `<li><a href="#sources">${plural(bad.length, 'job source')} did not answer</a></li>`].filter(Boolean);
    return `<div class="page"><header class="head"><div><h1>${best.length ? `${plural(best.length, 'job')} you can go for` : 'No open jobs right now'}</h1><p>They accept people from ${e(P.country)}, offer visa or relocation help, or the employer can sponsor. Last search: ${S ? `${ago(S.updated).toLowerCase()} at ${new Date(S.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'unknown'}.${wk ? ` ${plural(wk, 'new job')} in the last 7 days.` : ''}</p></div></header>
    ${todo.length ? `<section class="todo"><h2>Waiting for you</h2><ul>${todo.join('')}</ul></section>` : ''}
    <div class="cols"><section><h2>${news.length ? `New since your last visit` : 'Best matches'}</h2><ul class="list">${(news.length ? news : best).slice(0, 8).map(j => row(j)).join('') || empty('No match yet. The next search runs automatically.')}</ul><a class="btn" href="#jobs">See all jobs</a></section>
    <aside><section class="panel"><h2>${auto ? 'Apply without asking is on' : 'You approve every application'}</h2><p>${auto ? `Prepare up to ${state.settings.autoMax} jobs that score ${state.settings.autoMin} or more, then hand them to Claude in one message.` : 'Pick the best jobs in one go. Each one waits for your review before anything is sent.'}</p>${btn('batch', auto ? 'Prepare applications for Claude' : 'Prepare my top 5', '', 'pri')}<p><a href="#profile/mode">Change how applying works</a></p></section>
    <section class="panel"><h2>Questions for you</h2>${q.length ? q.slice(0, 3).map(askBox).join('') : '<p>Nothing is missing.</p>'}</section></aside></div></div>`;
  },
  jobs(id) {
    const f = F(), L = list(), cs = {}; for (const j of J) for (const c of j.countries.slice(0, 3)) cs[c] = (cs[c] || 0) + 1;
    const sel = id && jobOf(id), more = f.role || f.level || f.mode || f.source || f.age || f.min || f.pay || f.game;
    return `<div class="split ${sel ? 'has' : ''}"><section class="left"><h1 class="vh">Jobs</h1><form class="filters" data-form="filters">
      <input type="search" name="q" value="${e(f.q)}" placeholder="Title, company or city" aria-label="Search jobs">
      <div class="two"><label>Region<select name="region">${REGIONS.map(r => opt(r[0], r[1], f.region)).join('')}<optgroup label="One country">${Object.entries(cs).sort((a, b) => b[1] - a[1]).slice(0, 40).filter(([c]) => !['DE', 'FR'].includes(c)).map(([c]) => opt('c:' + c, cname(c), f.region)).join('')}</optgroup></select></label>
      <label>Work permit<select name="access">${[['open', 'Open to me'], ['sure', 'Confirmed only'], ['maybe', 'Include unclear'], ['all', 'Everything']].map(o => opt(...o, f.access)).join('')}</select></label></div>
      <details ${more ? 'open' : ''}><summary>More filters</summary><div class="two"><label>Role<select name="role">${opt('', 'Any role', f.role)}${Object.entries(ROLES).map(([k, v]) => opt(k, v, f.role)).join('')}</select></label><label>Level<select name="level">${opt('', 'Any level', f.level)}${Object.entries(LEVELS).map(([k, v]) => opt(k, v, f.level)).join('')}</select></label>
      <label>Work mode<select name="mode">${[['', 'Any'], ['remote', 'Remote'], ['hybrid', 'Hybrid'], ['onsite', 'On site']].map(o => opt(...o, f.mode)).join('')}</select></label><label>Posted<select name="age">${[['', 'Any time'], [3, 'Last 3 days'], [7, 'Last week'], [30, 'Last month']].map(o => opt(...o, f.age)).join('')}</select></label>
      <label>Minimum score<select name="min">${[0, 50, 60, 70, 80].map(n => opt(n, n || 'Any', f.min)).join('')}</select></label><label>Source<select name="source">${opt('', 'Any source', f.source)}${(S?.sources || []).filter(s => s.kept).map(s => opt(s.id, s.name, f.source)).join('')}</select></label></div>
      <label class="chk"><input type="checkbox" name="game" ${f.game ? 'checked' : ''}> Games industry only</label><label class="chk"><input type="checkbox" name="pay" ${f.pay ? 'checked' : ''}> Salary shown</label></details>
      <div class="count"><span id="count">${plural(L.length, 'job')}</span><label>Sort by <select name="sort">${opt('score', 'best match', f.sort)}${opt('new', 'newest', f.sort)}</select></label></div></form>
      <ul class="list" id="results">${results(L, id)}</ul></section>
      <section class="right" id="detail">${sel ? detail(sel) : `<div class="empty mid"><p>Pick a job to see why it fits, what the ad says about work permits, and how to apply.</p></div>`}</section></div>`;
  },
  job(id) { return jobOf(id) ? pages.jobs(id) : `<div class="page">${empty('This job is no longer listed. It was probably filled or closed.', '<a class="btn" href="#jobs">See open jobs</a>')}</div>`; },
  apply(id) {
    const a = state.apps[id]; if (!a) return pages.job(id);
    const j = a.job, s = j.s || score(j, P), w = words(a.letter), sal = salaryAnswer(j, P), ans = answers(j, P, a), d = dupe(j), done = ['submitted', 'interview', 'test', 'offer', 'rejected', 'withdrawn'].includes(a.status);
    return `<div class="page narrow"><p class="crumb"><a href="#applications">All applications</a></p><header class="head"><div><h1>${e(j.title)}</h1><p>${e(j.company)}, ${e(place(j))}, ${mode(j).toLowerCase()}. ${link(j.url, 'Open the ad')}</p></div><label class="stat">Status<select data-change="status" data-id="${id}">${ORDER.map(k => opt(k, STATUS[k], a.status)).join('')}</select></label></header>
    ${d ? `<p class="warn">You already applied to the same title at ${e(j.company)} on ${day(d[1].sent || d[1].at)}. Sending again could count against you.</p>` : ''}${!isOpen(id) && !done ? '<p class="warn">This job is no longer in the search results. Check that the ad is still open.</p>' : ''}
    ${a.status === 'approved' ? `<section class="panel sent"><h2>Did you send this application?</h2><p>Mark it as sent only after you see a confirmation on the page or at ${e(P.email)}.</p><div class="acts">${btn('sent', 'Yes, it was sent', id, 'pri')}${btn('openad', 'Open the application page', id)}${btn('give', 'Copy for Claude', id)}</div></section>` : ''}
    <section><h2>Why it fits</h2><ul class="plain">${whyFits(j, s, SKILL_NAMES, TOPIC_NAMES).map(x => `<li>${e(x)}</li>`).join('')}${s.notes.filter(n => n.bad).map(n => `<li class="bad">${e(n.t)}</li>`).join('')}</ul>${j.geo.says ? `<blockquote>${e(j.geo.says)}</blockquote>` : ''}</section>
    <section><h2>CV</h2><div class="inline"><select data-change="cv" data-id="${id}" aria-label="CV version">${opt('main', 'Main CV (from the portfolio)', a.cvId)}${files.map(f => opt(f.id, f.name, a.cvId)).join('')}${opt('tailored', 'Tailored CV for this job', a.cvId)}</select>${btn('cvopen', 'Open this CV', id)}</div><p class="hint">The tailored CV has the same facts, with the projects closest to this job first. In the print window, choose “Save as PDF”.</p></section>
    <section><div class="h"><h2>Cover letter</h2><span class="hint" id="wc">${w} words</span></div><textarea data-change="letter" data-id="${id}" rows="20" aria-label="Cover letter">${e(a.letter)}</textarea><div class="acts">${btn('copyletter', 'Copy letter', id)}${btn('improve', 'Improve with Claude', id)}${btn('reletter', 'Write it again', id)}</div></section>
    <section><h2>Message to a recruiter</h2><textarea data-change="msg" data-id="${id}" rows="8" aria-label="Message to a recruiter">${e(a.msg)}</textarea><div class="acts">${btn('copymsg', 'Copy message', id)}</div></section>
    <section><h2>Answers for the form</h2>${sal.missing && !a.salary ? `<p class="warn">Salary: you have not set one for ${sal.country ? e(cname(sal.country)) : 'this job'}. Enter it here for this application.</p>` : ''}<label class="field">Salary answer for this job<input data-change="salary" data-id="${id}" value="${e(a.salary || '')}" placeholder="${sal.missing ? 'For example 240,000 AED gross per year' : e(sal.text)}"></label>
      <dl class="ans">${ans.map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${v ? e(v) : '<em>Not set</em>'}</dd>${v ? `<button class="mini" data-act="copy" data-v="${e(v)}" aria-label="Copy ${e(k)}">Copy</button>` : ''}</div>`).join('')}</dl></section>
    <section><h2>Notes and dates</h2><div class="two"><label class="field">Interview or test<input type="datetime-local" data-change="when" data-id="${id}" value="${e(a.when || '')}"></label><label class="field">Remind me to follow up<input type="date" data-change="follow" data-id="${id}" value="${e(a.follow || '')}"></label></div><label class="field">Notes<textarea rows="4" data-change="notes" data-id="${id}">${e(a.notes || '')}</textarea></label>
      <ol class="log">${a.log.map(l => `<li><time>${day(l.at)}</time> ${e(l.t)}</li>`).join('')}</ol></section>
    ${a.status === 'review' || a.status === 'saved' ? `<div class="bar"><p>Nothing is sent until you approve.</p><div class="acts">${btn('reject', 'Not for me', id)}${btn('later', 'Save for later', id)}${btn('approve', 'Approve and apply', id, 'pri')}</div></div>` : ''}</div>`;
  },
  applications() {
    const A = Object.entries(state.apps), ap = A.filter(([, a]) => a.status === 'approved');
    return `<div class="page"><header class="head"><div><h1>Applications</h1><p>${A.length ? `${plural(A.filter(([, a]) => a.sent).length, 'application')} sent so far. Confirmations go to ${e(P.email)}.` : 'Jobs you prepare, approve and send appear here.'}</p></div>${ap.length ? btn('giveall', `Copy ${plural(ap.length, 'approved application')} for Claude`, '', 'pri') : ''}</header>
    ${A.length ? ORDER.map(k => { const g = A.filter(([, a]) => a.status === k).sort((a, b) => b[1].at.localeCompare(a[1].at)); return g.length ? `<section><h2>${STATUS[k]} (${g.length})</h2><ul class="apps">${g.map(([id, a]) => `<li><a href="#apply/${id}"><strong>${e(a.job.title)}</strong><span>${e(a.job.company)}, ${e(place(a.job))}</span></a><span class="when">${a.when && ['interview', 'test'].includes(k) ? new Date(a.when).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : a.sent ? `Sent ${day(a.sent)}` : `Prepared ${day(a.at)}`}${a.follow ? `, follow up ${day(a.follow)}` : ''}</span></li>`).join('')}</ul></section>` : ''; }).join('') : empty('No applications yet.', '<a class="btn pri" href="#jobs">Find a job</a>')}</div>`;
  },
  documents() {
    return `<div class="page narrow"><header class="head"><div><h1>CV and documents</h1><p>Upload a new CV here whenever it changes. Files stay in this browser and are not uploaded to GitHub.</p></div></header>
    <section><h2>Your CVs</h2><ul class="apps"><li><span><strong>Main CV</strong><span>The PDF on your portfolio</span></span><span class="acts">${link(P.cvUrl, 'Open', 'btn')}</span></li>${files.map(f => `<li><span><strong>${e(f.name)}</strong><span>Added ${day(f.at)}${P.defaultCv === f.id ? ', used by default' : ''}</span></span><span class="acts">${btn('cvview', 'Open', f.id)}${P.defaultCv === f.id ? '' : btn('cvdef', 'Use by default', f.id)}${btn('cvdel', 'Delete', f.id)}</span></li>`).join('')}</ul>
    <label class="btn pri up">Upload a CV<input type="file" id="cvfile" accept=".pdf,.docx" class="vh"></label>${P.defaultCv ? btn('cvdef', 'Use the main CV by default', '') : ''}</section>
    <section><h2>CV made from your profile</h2><p>This version is built from the information on your profile page. When you prepare a job, its tailored CV puts the closest projects first.</p>${btn('cvgen', 'Open it')}</section>
    <section><h2>Case studies</h2><ul class="apps">${P.projects.map(x => `<li><span><strong>${e(x.name)}</strong><span>${x.topics.map(t => TOPIC_NAMES[t]).join(', ')}</span></span>${link(x.url, 'Open', 'btn')}</li>`).join('')}</ul></section></div>`;
  },
  profile(sub) {
    const s = state.settings, T = (k, l, v, rows) => `<label class="field">${l}${rows ? `<textarea name="${k}" rows="${rows}">${e(v)}</textarea>` : `<input name="${k}" value="${e(v)}">`}</label>`;
    return `<div class="page narrow"><header class="head"><div><h1>Profile and settings</h1><p>Letters, CVs and scores use what is written here.</p></div>${btn('lock', 'Lock this site')}</header>
    <section id="mode"><h2>How applying works</h2><form data-form="mode"><label class="radio"><input type="radio" name="mode" value="ask" ${s.mode !== 'auto' ? 'checked' : ''}><span><strong>Ask me first</strong>Each application waits for your approval. Claude shows you the filled-in form before sending.</span></label>
      <label class="radio"><input type="radio" name="mode" value="auto" ${s.mode === 'auto' ? 'checked' : ''}><span><strong>Apply without asking</strong>You pick the limits below. The site prepares matching jobs and gives you one message for Claude. Sending that message is your approval for the jobs in it.</span></label>
      <div class="two"><label class="field">Minimum score<input type="number" name="autoMin" min="50" max="95" value="${s.autoMin}"></label><label class="field">Most jobs at once<input type="number" name="autoMax" min="1" max="15" value="${s.autoMax}"></label></div>
      <label class="chk"><input type="checkbox" name="autoAble" ${s.autoAble ? 'checked' : ''}> Include employers that can sponsor but do not say so in the ad</label><p class="hint">In both modes Claude still stops for passwords, CAPTCHAs, legal declarations and questions your profile does not answer.</p></form></section>
    <form data-form="profile"><section><h2>Contact</h2>${T('name', 'Name', P.name)}${T('email', 'Email for applications', P.email)}${T('phone', 'Phone', P.phone)}${T('portfolio', 'Portfolio', P.portfolio)}${T('linkedin', 'LinkedIn', P.linkedin)}${T('cvUrl', 'Link to the main CV', P.cvUrl)}</section>
    <section><h2>About you</h2>${T('title', 'Title', P.title)}${T('years', 'Years of experience', P.years)}${T('summary', 'Summary', P.summary, 6)}${T('tools', 'Tools', P.tools, 3)}<fieldset><legend>Skills used for matching</legend><div class="chips">${Object.entries(SKILL_NAMES).map(([k, v]) => `<label><input type="checkbox" name="sk" value="${k}" ${P.skills.includes(k) ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div></fieldset></section>
    <section><h2>Experience</h2><p class="hint">One achievement per line.</p>${P.experience.map((x, i) => `<div class="exp"><div class="two">${T(`x${i}role`, 'Role', x.role)}${T(`x${i}company`, 'Company', x.company)}${T(`x${i}period`, 'Period', x.period)}</div>${T(`x${i}points`, 'Achievements', x.points.map(o => o.t).join('\n'), 6)}</div>`).join('')}${btn('addexp', 'Add a job')}</section>
    <section><h2>Answers for forms</h2>${T('a_notice', 'Notice period', P.answers.notice)}${T('a_visa', 'Work permit', P.answers.visa, 2)}${T('a_relocation', 'Relocation', P.answers.relocation, 2)}${T('a_reason', 'Reason for leaving', P.answers.reason, 2)}${T('a_references', 'References', P.answers.references, 2)}${T('a_process', 'Design process', P.answers.process, 5)}${T('a_strongest', 'Strongest project', P.answers.strongest, 4)}
      ${T('t_now', 'Sentence about your current job, used in letters', P.templates.en.now, 3)}${T('t_remote', 'Availability line for remote jobs', P.templates.en.remote, 2)}${T('t_move', 'Availability line for jobs abroad ({place} becomes the country)', P.templates.en.move, 3)}
      <h3>Salary by country</h3><ul class="apps">${Object.entries(P.answers.salary).map(([c, v]) => `<li><span><strong>${e(cname(c))}</strong><span>${v.ask.toLocaleString('en')} ${v.cur} a year${v.min ? `, range ${v.min.toLocaleString('en')} to ${v.max.toLocaleString('en')}` : ''}</span></span><button type="button" class="btn" data-act="saldel" data-id="${c}">Remove</button></li>`).join('')}</ul></section>
      <div class="bar"><p>Changes are saved in this browser.</p><button class="btn pri">Save profile</button></div></form>
    <section class="ask"><form data-form="salary"><h3>Add a salary</h3><div class="inline"><select name="c" aria-label="Country">${['FR', 'AE', 'SA', 'QA', 'GB', 'NL', 'ES', 'PT', 'IE', 'CH', 'AT', 'BE', 'SE', 'DK', 'FI', 'PL', 'CY', 'RS', 'US', 'CA', 'DE'].map(c => opt(c, cname(c), 'FR')).join('')}</select><input name="v" inputmode="numeric" placeholder="Yearly amount" aria-label="Yearly amount" required><select name="cur" aria-label="Currency">${['EUR', 'USD', 'GBP', 'AED', 'SAR', 'QAR', 'CHF', 'CAD', 'PLN', 'SEK'].map(x => opt(x, x)).join('')}</select><button class="btn">Add</button></div></form></section>
    <section><h2>Backup and other devices</h2><p>Your applications and changes live in this browser only. To move them to another device, export here and import there. Uploaded CV files are not included.</p><div class="acts">${btn('export', 'Export')}<label class="btn">Import<input type="file" id="impfile" accept=".json" class="vh"></label></div></section></div>`;
  },
  sources() {
    const direct = [['LinkedIn, Germany', 'https://www.linkedin.com/jobs/search/?keywords=UX%20UI%20designer&location=Germany&f_TPR=r604800'], ['LinkedIn, France', 'https://www.linkedin.com/jobs/search/?keywords=UX%20UI%20designer&location=France&f_TPR=r604800'], ['LinkedIn, UAE', 'https://www.linkedin.com/jobs/search/?keywords=UX%20UI%20designer&location=United%20Arab%20Emirates&f_TPR=r604800'], ['LinkedIn, Saudi Arabia', 'https://www.linkedin.com/jobs/search/?keywords=UX%20UI%20designer&location=Saudi%20Arabia&f_TPR=r604800'], ['Hitmarker', 'https://hitmarker.net/jobs'], ['InGame Job', 'https://ingamejob.com/en/jobs'], ['Games Jobs Direct', 'https://www.gamesjobsdirect.com/'], ['GameJobs.co', 'https://gamejobs.co/'], ['Grackle HQ', 'https://gracklehq.com/jobs'], ['Behance', 'https://www.behance.net/joblist'], ['Wellfound', 'https://wellfound.com/jobs']];
    return `<div class="page narrow"><header class="head"><div><h1>Job sources</h1><p>The search runs twice a day on GitHub. ${S ? `Last run: ${day(S.updated)}, ${new Date(S.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.` : ''}</p></div>${link('https://github.com/mightyartz27-gif/job-radar/actions/workflows/radar.yml', 'Search now on GitHub', 'btn')}</header>
    <section><h2>Searched automatically</h2><ul class="apps src">${(S?.sources || []).map(s => `<li><span><strong>${link(s.home, e(s.name))}</strong><span>${s.state === 'ok' ? `${plural(s.kept, 'matching job')}${s.note ? `. ${e(s.note)}` : ''}` : s.state === 'off' ? e(s.note) : `Did not answer: ${e(s.note)}. ${s.kept ? 'Showing its last known jobs.' : ''}`}</span></span><span class="state ${s.state}">${{ ok: 'Working', error: 'Problem', off: 'Off' }[s.state]}</span></li>`).join('')}</ul><p class="hint">Each job links to its original ad. UX Jobs listings: Sourced by ${link('https://jobs.uxjobs.io/', 'UX Jobs')}. Work permit checks also use the ${link('https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers', 'UK')} and ${link('https://ind.nl/en/public-register-recognised-sponsors/public-register-work', 'Dutch')} public lists of licensed sponsors, matched by company name.</p></section>
    <section><h2>Search these yourself</h2><p>These sites do not allow or offer automatic searching, so open them directly.</p><ul class="links">${direct.map(([n, u]) => `<li>${link(u, n)}</li>`).join('')}</ul></section></div>`;
  }
};
const results = (L, id) => L.slice(0, 120).map(j => row(j, id)).join('') + (L.length > 120 ? `<li class="hint pad">Showing the first 120. Use the filters to narrow the list.</li>` : '') || `<li>${empty('No job matches these filters.', btn('reset', 'Clear filters'))}</li>`;
function detail(j) {
  const s = j.s || score(j, P), a = state.apps[j.id], d = dupe(j);
  return `<article><a class="back" href="#jobs">Back to jobs</a><header><h2>${e(j.title)}</h2><p>${e(j.company)}, ${e(place(j))}</p><p class="facts">${[mode(j), LEVELS[j.level], ROLES[j.category], j.type && e(j.type), money(j.salary), `Posted ${ago(j.posted).toLowerCase()}`].filter(Boolean).map(x => `<span>${x}</span>`).join('')}</p></header>
  <div class="acts">${a ? `<a class="btn pri" href="#apply/${j.id}">Open application</a>` : s.blocked ? btn('prepare', 'Prepare anyway', j.id) : btn('prepare', 'Prepare application', j.id, 'pri')}${link(j.url, 'Read the full ad', 'btn')}${a ? '' : btn('savejob', 'Save', j.id) + btn('hide', 'Not for me', j.id)}</div>
  ${d ? `<p class="warn">You already applied to the same title at ${e(j.company)}.</p>` : ''}
  <section class="permit ${GEO[j.geo.cls].tone}">${route(j)}<p>${e(j.geo.reason)}</p>${j.geo.says ? `<blockquote>${e(j.geo.says)}</blockquote>` : ''}</section>
  <section><h3>${s.verdict}, ${s.total} out of 100</h3>${s.blocked ? `<p class="bad">${e(s.blocked)}</p>` : ''}<dl class="bars">${s.parts.map(p => `<div><dt>${p.n}</dt><dd><i style="--w:${Math.round(p.v / p.max * 100)}%"></i><span>${p.v} of ${p.max}</span></dd></div>`).join('')}</dl></section>
  ${s.notes.length ? `<section><h3>Check first</h3><ul class="plain">${s.notes.map(n => `<li class="${n.bad ? 'bad' : ''}">${e(n.t)}</li>`).join('')}</ul></section>` : ''}
  ${j.hasText ? `<section><h3>Skills in the ad</h3><p><strong>You have:</strong> ${s.have.map(k => SKILL_NAMES[k]).join(', ') || 'none found'}</p>${s.miss.length ? `<p><strong>Not in your profile:</strong> ${s.miss.map(k => SKILL_NAMES[k]).join(', ')}</p>` : ''}${j.langs.length ? `<p><strong>Languages:</strong> ${j.langs.map(l => `${LANGS[l.lang]} (${l.level === 'plus' ? 'a plus' : 'required'})`).join(', ')}</p>` : ''}</section>` : ''}
  <section><h3>The ad</h3><div class="text" data-text="${j.id}">${j.hasText && !['regional', 'restricted'].includes(j.geo.cls) ? 'Loading' : `${link(j.url, 'Read it on the original page')}`}</div></section>
  <p class="hint">Found on ${j.sources.map(x => link(x.url, e(srcName(x.id)))).join(', ')}.</p></article>`;
}
async function fillText() {
  const n = $('[data-text]'); if (!n || n.textContent !== 'Loading') return; const id = n.dataset.text;
  try { const r = await (await fetch(`data/text/${id[0]}.json`)).json(); if (n.isConnected) n.textContent = r[id] || 'The text is only on the original page.'; } catch { n.textContent = 'The text did not load. Open the original ad instead.'; }
}

/* ---------- shell ---------- */
const NAV = [['today', 'Today'], ['jobs', 'Jobs'], ['applications', 'Applications'], ['documents', 'CV'], ['profile', 'Profile'], ['sources', 'Sources']];
function render() {
  const [v = 'today', id] = decodeURIComponent(location.hash.slice(1)).split('/'), page = pages[v] ? v : 'today', act = { job: 'jobs', apply: 'applications' }[page] || page;
  if (!P) return gate();
  const n = Object.values(state.apps).filter(a => a.status === 'review').length, keep = page === 'job' ? $('.left')?.scrollTop : 0;
  app.innerHTML = `<nav class="nav" aria-label="Main"><a class="logo" href="#today">Job Radar</a>${NAV.map(([k, l]) => `<a href="#${k}" class="${k === act ? 'on' : ''}" ${k === act ? 'aria-current="page"' : ''}>${icon(k)}<span>${l}</span>${k === 'applications' && n ? `<b aria-label="${n} waiting">${n}</b>` : ''}</a>`).join('')}</nav><main id="main">${loadError ? `<p class="warn top">${loadError}</p>` : ''}${newer && ['today', 'profile'].includes(page) ? `<p class="warn top">A newer version of your profile is ready. Loading it replaces profile changes made in this browser. ${btn('lock', 'Load it with the passcode')}</p>` : ''}${pages[page](id)}</main>`;
  document.title = `${{ job: jobOf(id)?.title, apply: state.apps[id]?.job.title }[page] || NAV.find(x => x[0] === act)[1]} | Job Radar`;
  if (keep && $('.left')) $('.left').scrollTop = keep; else if (page !== 'job') scrollTo(0, 0); else if (innerWidth < 960) scrollTo(0, 0);
  if (page === 'profile' && id) $(`#${CSS.escape(id)}`)?.scrollIntoView();
  fillText();
}
function gate(msg = '') {
  app.innerHTML = `<main class="gate"><form data-form="unlock"><h1>Job Radar</h1><p>This site is private. Enter the passcode to open it.</p><label class="field">Passcode<input name="pass" type="password" autocomplete="current-password" required autofocus></label><label class="chk"><input type="checkbox" name="stay" checked> Stay unlocked on this device</label>${msg ? `<p class="warn" role="alert">${msg}</p>` : ''}<button class="btn pri">Open</button></form></main>`;
}
const toast = t => { const n = $('#toast'); n.textContent = t; n.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => n.classList.remove('on'), 3200); };
async function copy(t, done = 'Copied') { try { await navigator.clipboard.writeText(t); toast(done); return true; } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); toast(ok ? done : 'Copying was blocked by the browser'); return ok; } }
const log = (a, t) => a.log.push({ at: new Date().toISOString(), t });
const commit = () => { if (!save()) toast('This browser is not saving data. Export a backup from Profile.'); };
function prepare(id, status = 'review') {
  if (state.apps[id] && state.apps[id].status !== 'saved') return state.apps[id]; const j = jobOf(id), { s, ...plain } = j, old = state.apps[id];
  const a = state.apps[id] = { notes: '', log: [], ...old, status, at: new Date().toISOString(), job: plain, letter: old?.letter || letter(j, P), msg: old?.msg || message(j, P), cvId: P.defaultCv && files.some(f => f.id === P.defaultCv) ? P.defaultCv : 'main' };
  setCv(a); log(a, status === 'saved' ? 'Saved for later' : 'Application prepared'); return a;
}
const setCv = a => a.cvName = a.cvId === 'tailored' ? 'Tailored CV for this job' : files.find(f => f.id === a.cvId)?.name || 'Main CV';
function setStatus(id, st) {
  const a = state.apps[id]; if (!a || a.status === st) return; a.status = st; log(a, `Status: ${STATUS[st]}`);
  if (st === 'submitted' && !a.sent) { a.sent = new Date().toISOString(); if (!a.follow) { const d = new Date(Date.now() + 7 * 864e5); a.follow = d.toISOString().slice(0, 10); } } commit();
}
function openHtml(html, print) { const w = open('', '_blank'); if (!w) return toast('Allow pop-ups for this site to open the CV'); w.opener = null; w.document.write(html); w.document.close(); if (print) setTimeout(() => w.print(), 400); }
const viewFile = async id => { const f = await cvs.get(id); if (f) open(URL.createObjectURL(f.blob), '_blank'); };

const acts = {
  prepare: id => { prepare(id); commit(); location.hash = `apply/${id}`; },
  savejob: id => { prepare(id, 'saved'); commit(); toast('Saved in Applications'); render(); },
  hide: id => { state.hidden[id] = 1; commit(); toast('Hidden from your lists'); location.hash = 'jobs'; },
  later: id => { setStatus(id, 'saved'); location.hash = 'applications'; }, reject: id => { state.hidden[id] = 1; setStatus(id, 'withdrawn'); location.hash = 'applications'; },
  approve: async id => { const a = state.apps[id], w = open('', '_blank'); await copy(a.letter, 'Letter copied. The application page is open in a new tab.'); setStatus(id, 'approved'); if (w) { w.opener = null; w.location = a.job.applyUrl || a.job.url; } render(); },
  sent: id => { setStatus(id, 'submitted'); toast('Marked as sent. Follow-up reminder set for 7 days.'); render(); },
  openad: id => open(state.apps[id].job.applyUrl || state.apps[id].job.url, '_blank', 'noopener'),
  give: id => copy(handover([{ job: state.apps[id].job, app: state.apps[id] }], P, false), 'Copied. Paste it to Claude in your project.'),
  giveall: () => { const L = Object.entries(state.apps).filter(([, a]) => a.status === 'approved'); copy(handover(L.map(([, a]) => ({ job: a.job, app: a })), P, state.settings.mode === 'auto'), `Copied ${plural(L.length, 'application')}. Paste it to Claude in your project.`); },
  batch: async () => {
    const st = state.settings, auto = st.mode === 'auto', ok = auto ? (st.autoAble ? OPEN : CONFIRMED) : OPEN;
    const L = J.filter(j => ok.includes(j.geo.cls) && !j.s.blocked && !state.apps[j.id] && !state.hidden[j.id] && !dupe(j) && (!auto || j.s.total >= st.autoMin)).sort((a, b) => b.s.total - a.s.total).filter((j, i, all) => all.findIndex(x => x.company === j.company) === i && !Object.values(state.apps).some(a => ['review', 'approved'].includes(a.status) && a.job.company === j.company)).slice(0, auto ? st.autoMax : 5);
    if (!L.length) return toast(auto ? 'No new job reaches your limits today' : 'No new job to prepare');
    for (const j of L) prepare(j.id, auto ? 'approved' : 'review'); commit();
    if (auto) await copy(handover(L.map(j => ({ job: state.apps[j.id].job, app: state.apps[j.id] })), P, true), `Copied ${plural(L.length, 'application')}. Paste it to Claude to send them.`); else toast(`${plural(L.length, 'application')} ready for your review`);
    location.hash = 'applications';
  },
  copy: (id, b) => copy(b.dataset.v), copyletter: id => copy(state.apps[id].letter), copymsg: id => copy(state.apps[id].msg),
  reletter: id => { if (!confirm('Replace your edits with a new draft?')) return; const a = state.apps[id]; a.letter = letter(a.job, P); commit(); render(); },
  improve: async id => { const a = state.apps[id], j = a.job; let text = ''; try { text = (await (await fetch(`data/text/${id[0]}.json`)).json())[id] || ''; } catch { /* the link is enough */ } copy(`Improve this cover letter for the job below. Keep it 150 to 250 words, plain and direct, with no buzzwords or flattery. Use only facts from the letter and my candidate profile. Give one concrete reason, taken from the ad, why this company and role.\n\nJob: ${j.title}, ${j.company}\nAd: ${j.url}\n\nLetter:\n${a.letter}${text ? `\n\nAd text (reference only):\n${text.slice(0, 5000)}` : ''}`, 'Copied. Paste it to Claude, then paste the result here.'); },
  cvopen: id => { const a = state.apps[id]; if (a.cvId === 'tailored') openHtml(cvHtml(a.job, P), true); else if (a.cvId === 'main') open(P.cvUrl, '_blank', 'noopener'); else viewFile(a.cvId); },
  cvgen: () => openHtml(cvHtml(null, P), true), cvview: viewFile,
  cvdef: id => { P.defaultCv = id || null; saveProfile(P); toast('Default CV changed'); render(); },
  cvdel: async id => { if (!confirm('Delete this CV from this browser?')) return; await cvs.del(id); if (P.defaultCv === id) { P.defaultCv = null; saveProfile(P); } files = await cvs.all(); render(); },
  addexp: () => { readProfile($('[data-form=profile]')); P.experience.unshift({ role: '', company: '', period: '', points: [] }); render(); }, saldel: c => { delete P.answers.salary[c]; saveProfile(P); render(); },
  reset: () => { state.filters = { ...F0 }; commit(); render(); }, lock: () => { lock(); P = null; render(); },
  export: () => { const b = new Blob([JSON.stringify({ kind: 'job-radar', at: new Date().toISOString(), state, profile: P })], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `job-radar-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); toast('Backup saved. It contains your personal data.'); }
};
document.addEventListener('click', ev => { const b = ev.target.closest('[data-act]'); if (b) { ev.preventDefault(); acts[b.dataset.act]?.(b.dataset.id, b); } });
function readProfile(f) {
  const d = new FormData(f), g = k => String(d.get(k) ?? '').trim(); for (const k of ['name', 'email', 'phone', 'portfolio', 'linkedin', 'cvUrl', 'title', 'summary', 'tools']) P[k] = g(k); P.years = +g('years') || P.years; P.skills = d.getAll('sk');
  for (const k of ['notice', 'visa', 'relocation', 'reason', 'references', 'process', 'strongest']) P.answers[k] = g('a_' + k);
  for (const k of ['now', 'remote', 'move']) P.templates.en[k] = g('t_' + k);
  P.experience = P.experience.map((x, i) => ({ ...x, role: g(`x${i}role`), company: g(`x${i}company`), period: g(`x${i}period`), points: g(`x${i}points`).split('\n').map(t => t.trim()).filter(Boolean).map(t => ({ p: x.points.find(o => o.t === t)?.p ?? P.projects.find(q => t.toLowerCase().includes(q.name.toLowerCase()))?.id ?? '', t })) })).filter(x => x.role || x.company);
}
document.addEventListener('submit', async ev => {
  const f = ev.target, k = f.dataset.form; if (!k) return; ev.preventDefault(); const d = new FormData(f);
  if (k === 'unlock') { const b = $('button', f); b.disabled = true; b.textContent = 'Opening'; try { P = await unlock(d.get('pass')); newer = false; saveProfile(P, !!d.get('stay')); await start(); } catch (x) { gate(x?.name === 'OperationError' ? 'That passcode is not right. Check the words and the dashes.' : 'The profile did not load. Check your connection and try again.'); } }
  if (k === 'salary') { const n = parseInt(String(d.get('v')).replace(/[^\d]/g, '')), c = f.dataset.c || d.get('c'); if (!n || n < 1000) return toast('Enter a yearly amount, for example 55000'); P.answers.salary[c] = { cur: d.get('cur'), ask: n }; saveProfile(P); toast(`Salary saved for ${cname(c)}`); render(); }
  if (k === 'refs') { P.answers.references = d.get('v'); saveProfile(P); toast('References saved'); render(); }
  if (k === 'profile') { readProfile(f); saveProfile(P); rescore(); toast('Profile saved'); render(); }
});
document.addEventListener('input', ev => {
  const t = ev.target, f = t.closest('[data-form]');
  if (f?.dataset.form === 'filters') { const x = F(); x[t.name] = t.type === 'checkbox' ? t.checked : ['min', 'age'].includes(t.name) ? +t.value || (t.name === 'min' ? 0 : '') : t.value; commit(); const L = list(); $('#results').innerHTML = results(L, location.hash.split('/')[1]); $('#count').textContent = plural(L.length, 'job'); return; }
  if (f?.dataset.form === 'mode') { const d = new FormData(f), s = state.settings; s.mode = d.get('mode'); s.autoMin = Math.min(95, Math.max(50, +d.get('autoMin') || 70)); s.autoMax = Math.min(15, Math.max(1, +d.get('autoMax') || 5)); s.autoAble = !!d.get('autoAble'); commit(); if (t.name === 'mode') toast(s.mode === 'auto' ? 'Apply without asking is on' : 'You approve every application'); return; }
  const k = t.dataset.change, a = state.apps[t.dataset.id]; if (!k || !a) return;
  if (k === 'status') { setStatus(t.dataset.id, t.value); render(); } else if (k === 'cv') { a.cvId = t.value; setCv(a); commit(); } else { a[k] = t.value; commit(); if (k === 'letter') $('#wc').textContent = `${words(t.value)} words`; }
});
document.addEventListener('change', async ev => {
  const file = ev.target.files?.[0]; if (!file) return;
  if (ev.target.id === 'cvfile') { if (file.size > 15e6) return toast('Choose a file under 15 MB'); await cvs.add({ id: 'cv' + Date.now(), name: file.name, at: new Date().toISOString(), blob: file }); files = await cvs.all(); P.defaultCv = files.at(-1).id; saveProfile(P); toast('CV added and used by default'); render(); }
  if (ev.target.id === 'impfile') { try { const o = JSON.parse(await file.text()); if (o.kind !== 'job-radar') throw 0; if (!confirm(`Replace what is in this browser with the backup from ${day(o.at)}?`)) return; restore({ ...blank(), ...o.state }); P = o.profile; saveProfile(P); rescore(); toast('Backup imported'); render(); } catch { toast('That file is not a Job Radar backup'); } }
});
addEventListener('hashchange', render);
async function start() { state.prevSeen = state.seenAt; await load(); state.seenAt = S?.updated || new Date().toISOString(); commit(); render(); }
if (P) start(); else gate();
