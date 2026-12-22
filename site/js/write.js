/* Builds letters, messages, CVs and the hand-over text. Only facts from the profile are used. */
import { GEO, CONFIRMED, SKILL_NAMES } from './match.js';
const CN = c => new Intl.DisplayNames(['en'], { type: 'region' }).of(c), CNF = c => new Intl.DisplayNames(['fr'], { type: 'region' }).of(c);
const the = c => ({ AE: 'the UAE', GB: 'the UK', US: 'the US', NL: 'the Netherlands', PH: 'the Philippines', CZ: 'Czechia' }[c] || CN(c));
const cleanTitle = t => t.replace(/\s*[\(\[][^)\]]*\b(m|w|f|d|x|h|nb|gn|all genders|remote)\b[^)\]]*[\)\]]/gi, '').replace(/\s+[-–|]\s+(remote|hybrid).*$/i, '').trim();
export const mainPlace = j => j.countries.length && j.countries.length <= 3 ? j.countries[0] : null;
export const isFrench = j => j.lang === 'fr';

export function pickProjects(j, p, n = 2) {
  return p.projects.map((x, i) => ({ x, s: x.topics.reduce((a, t) => a + (j.topics.includes(t) ? 3 - Math.min(2, j.topics.indexOf(t)) * .8 : 0), 0) + (x.cats.includes(j.category) ? 1.2 : 0) - i * .05 })).sort((a, b) => b.s - a.s).slice(0, n).map(o => o.x);
}
const ART = ['game-ui', 'game-art', 'ui', 'visual', 'game-design'];
export function letter(j, p) {
  const fr = isFrench(j), L = fr ? 1 : 0, title = cleanTitle(j.title), c = mainPlace(j), t = p.templates[fr ? 'fr' : 'en'];
  const topic = j.topics.find(x => p.openers[x]) || 'default', arty = j.game || ART.includes(j.category), picks = pickProjects(j, p);
  const remote = j.workplace === 'remote' && ['worldwide', 'international', 'local'].includes(j.geo.cls);
  const fill = x => x.replace('{title}', title).replace('{company}', j.company).replace('{place}', c ? (fr ? ` (${CNF(c)})` : ` to ${the(c)}`) : '');
  // What the ad asks for, answered with facts from the profile.
  const asked = fr ? [] : j.skills.filter(k => p.skills.includes(k) && !['mobile', 'web', 'visual', 'handoff', 'ai-tools', 'game-ui', 'gamification'].includes(k)).slice(0, 3).map(k => ({ ia: 'information architecture', 'html-css': 'HTML and CSS', adobe: 'Adobe tools', figma: 'Figma', unity: 'Unity', blender: 'Blender' }[k] || SKILL_NAMES[k].toLowerCase()));
  const need = asked.length > 1 ? `Your ad asks for ${asked.slice(0, -1).join(', ')} and ${asked.at(-1)}. ` : '';
  const proofs = ['design-systems', 'research', 'ai-tools', 'handoff'].filter(k => j.skills.includes(k) && !(k === 'ai-tools' && topic === 'ai')); if (!proofs.length) proofs.push('handoff');
  const why = t.why ? (j.game ? t.whyGame : t.why) + ' ' : '', build = (n, art = true) => [fill(t.hello), `${fill(t.start)} ${why}${p.openers[topic][L]}`, t.now, picks.map(x => `${x[fr ? 'fr' : 'en']}\n${x.url}`).join('\n\n'),
    need + proofs.slice(0, n).map(k => p.proof[k][L].replace(/^You mention design systems\. /, need ? '' : '$&')).join(' ') + (arty && art && t.art ? ' ' + t.art : ''), fill(remote ? t.remote : t.move), t.end, `${p.name}\n${p.email}\n${p.phone}`].join('\n\n');
  return [build(2), build(1), build(2, false), build(1, false)].find(x => words(x) <= 250) || build(1, false);
}
export function message(j, p) {
  const [a] = pickProjects(j, p, 1), fr = isFrench(j), t = p.templates[fr ? 'fr' : 'en'];
  const ask = CONFIRMED.includes(j.geo.cls) && j.geo.cls !== 'sponsor' ? t.msgTalk : t.msgVisa;
  return `${t.msg.replace('{title}', cleanTitle(j.title)).replace('{company}', j.company)} ${a[fr ? 'fr' : 'en']}\n\n${t.msgMove} ${ask}\n\nPortfolio: ${p.portfolio}\n${p.name}`;
}
export const words = s => s.trim().split(/\s+/).filter(Boolean).length;
export function salaryAnswer(j, p) {
  const c = mainPlace(j) || (j.workplace === 'remote' ? 'REMOTE' : null), s = c && p.answers.salary[c]; if (!s) return { missing: true, country: c };
  const f = n => `${n.toLocaleString('en')} ${s.cur}`; return { text: `${f(s.ask)} gross per year`, range: s.min && s.max ? `${f(s.min)} to ${f(s.max)}` : null, country: c };
}
export function answers(j, p, extra = {}) {
  const s = salaryAnswer(j, p), a = p.answers;
  return [['Full name', p.name], ['Legal name (contracts only)', p.legalName], ['Email', p.email], ['Phone', p.phone], ['Portfolio', p.portfolio], ['LinkedIn', p.linkedin], ['Current location', `${p.city}, ${p.country}`],
    ['Salary expectation', extra.salary || (s.missing ? '' : s.text + (s.range ? ` (range: ${s.range})` : ''))], ['Notice period', a.notice], ['Work permit or visa', a.visa], ['Open to relocation?', a.relocation], ['Why are you leaving?', a.reason], ['References', a.references],
    ['Why do you want to join us?', a.why], ['English level', a.english], ['How did you hear about us?', a.found], ['Your design process', a.process], ['Your strongest project', a.strongest], ['How do you work with developers?', a.developers], ['How do you use AI?', a.ai]].filter(x => x[1] !== undefined);
}
export function whyFits(j, s, names, topics) {
  const out = [];
  if (s.have.length) out.push(`You have ${s.have.slice(0, 5).map(k => names[k]).join(', ')}${s.have.length > 5 ? ` and ${s.have.length - 5} more skills the ad mentions` : ''}.`);
  if (j.topics.length) out.push(`The work is about ${j.topics.slice(0, 2).map(t => topics[t]).join(' and ').toLowerCase().replace(/\bai\b/g, 'AI').replace('b2b', 'B2B')}.`);
  out.push(j.geo.reason); return out;
}

const e = s => String(s ?? '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
/** CV with the most relevant projects first. Same facts, different order. */
export function cvHtml(j, p) {
  const top = j ? pickProjects(j, p, 12).map(x => x.id) : p.projects.map(x => x.id), rank = o => { const i = top.indexOf(o.p); return o.p === '' ? 90 : i < 0 ? 50 : i; };
  const pts = x => (j ? [...x.points].sort((a, b) => rank(a) - rank(b)) : x.points).map(o => `<li>${e(o.t)}</li>`).join('');
  const hit = g => j ? j.skills.some(s => ({ research: /research/i, usability: /research/i, 'design-systems': /design systems/i, tokens: /design systems/i, 'game-ui': /game ui/i, gamification: /engagement/i, handoff: /collab/i, flows: /interaction/i, prototyping: /interaction/i, wireframes: /interaction/i, accessibility: /interaction/i }[s] || /^$/).test(g[0])) : false;
  const groups = [...p.skillGroups].sort((a, b) => hit(b) - hit(a)).slice(0, j && !j.game ? 6 : 7), sel = p.projects.filter(x => top.slice(0, 3).includes(x.id));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>CV ${e(p.name)}${j ? ' - ' + e(j.company) : ''}</title><style>
@page{size:A4;margin:14mm 15mm}*{box-sizing:border-box}body{font:10.6pt/1.42 "Helvetica Neue",Arial,sans-serif;color:#16242a;margin:0;max-width:180mm}h1{font-size:23pt;line-height:1.1;margin:0;letter-spacing:-.01em}h2{break-after:avoid;font-size:12pt;margin:13pt 0 5pt;padding-bottom:2pt;border-bottom:1px solid #b9c6ca}h3{font-size:10.8pt;margin:8pt 0 2pt;display:flex;justify-content:space-between;break-after:avoid}h3 span{font-weight:400;color:#4a5d64}p{margin:0 0 4pt}ul{margin:2pt 0 0;padding-left:13pt}li{margin-bottom:2pt;break-inside:avoid}.t{font-size:12.5pt;color:#33505a;margin:2pt 0 5pt}a{color:#16242a}.g{display:grid;grid-template-columns:47mm 1fr;gap:2pt 8pt}.g b{font-weight:600}@media screen{body{margin:24px auto;padding:0 16px}}</style>
<h1>${e(p.name)}</h1><p class="t">${e(p.title)}</p><p>${e(p.city)}, ${e(p.country)} | ${e(p.email)} | ${e(p.phone)}<br><a href="${e(p.portfolio)}">${e(p.portfolio.replace('https://', ''))}</a> | <a href="${e(p.linkedin)}">LinkedIn</a></p>
<h2>Profile</h2><p>${e(p.summary)}</p><h2>Experience</h2>${p.experience.map(x => `<h3>${e(x.role)}, ${e(x.company)}<span>${e(x.period)}</span></h3><ul>${pts(x)}</ul>`).join('')}
<h2>Selected case studies</h2><ul style="break-inside:avoid">${sel.map(x => `<li>${e(x.name)}: <a href="${e(x.url)}">${e(x.url.replace('https://', ''))}</a></li>`).join('')}</ul>
<h2>Skills</h2><div class="g">${groups.map(g => `<b>${e(g[0])}</b><span>${e(g[1])}</span>`).join('')}<b>Tools</b><span>${e(p.tools)}</span></div>
<h2>Education and languages</h2><div class="g">${p.education.map(x => `<b>${e(x[0])}</b><span>${e(x[1])}, ${e(x[2])}</span>`).join('')}<b>Languages</b><span>${p.languages.map(l => `${e(l.name)} (${e(l.level)})`).join(', ')}</span></div></html>`;
}

/** The message the person sends to Claude. Details stay on the queue page, not in the link. */
export function applyMessage(jobs, auto, queue) {
  const one = jobs.length === 1;
  return `Please apply to ${one ? 'this job' : `these ${jobs.length} jobs`} for me:
${jobs.map((j, i) => `${i + 1}. ${j.title}, ${j.company}`).join('\n')}

Open ${queue} in my Chrome, where the site is unlocked. That page has the links, my cover letters, my answers and my rules for these jobs.

Read each ad first and adapt the letter to what the job needs, using only my facts. ${auto ? `I approve sending ${one ? 'this application' : `these ${jobs.length} applications`} without asking me again.` : 'Fill in each form, show it to me, and send it only after I say yes.'}

On that page, press "Sent, confirmation seen" only when the employer's site confirmed it, and "Needs me" when you could not finish. Then tell me the result for each job.`;
}
