import { fold } from './text.js';
// Titles that are never a match, whatever the description says.
const NEVER = /\b(engineer(ing)?|developer|programmer|entwickler(in)?|developpeur|recruiter|talent|architect|interior|industrial|mechanical|electrical|fashion|textile|jewel|floral|kitchen|hvac|cad|rtl|asic|chip|circuit|landscape|lighting|instructional|learning|curriculum|sound|audio|narrative|quest|level|combat|economy|motion|video|3d|vfx|animator|animation|tattoo|print|packaging|graphic|brand|marketing|merch|sales|account|nurse|teacher|store|warehouse|content designer|copy|writer|editor|protein|molecular|drug|process designer|training|organi[sz]ation(al)? design|experimental|analyst|scientist|manufacturing|hardware|service technician|producer|qa|tester)\b/;
const RULES = [
  ['ux-ui', 1, /\b(ux\s*[\/&+\-|]?\s*ui|ui\s*[\/&+\-|]?\s*ux)\b(?!.*\b(research|artist)\b)/],
  ['product', 1, /\b(digital product designer|product design(er)?|designer? produit|produktdesign(er)?(in)?)\b/],
  ['game-ui', .95, /\b(game (ui|ux|interface)|hud (artist|designer)|(ui|ux|ui\/ux|ux\/ui|interface)[^,]{0,14}\bartist|technical (ui|ux)|(ui|ux) technical designer)\b/],
  ['ux', 1, /\b(ux|user experience|experience utilisateur|nutzererlebnis)\b.*\b(design(er|erin)?|lead|concepteur|expert|manager)\b|\b(design(er)?|lead|concepteur(-trice)?)\b.*\b(ux|user experience)\b/],
  ['ui', .95, /\b(ui|user interface|interface)\b.*\b(design(er|erin)?|lead)\b|\bdesign(er)?\b.*\b(ui|interface)\b/],
  ['interaction', .95, /\binteraction design(er)?\b/],
  ['systems', .9, /\bdesign systems?\b.*\b(designer|lead|manager)\b|\bdesigner\b.*\bdesign systems?\b/],
  ['research', .45, /\b(ux|user|design|games user)\s*(experience\s*)?research(er)?\b/],
  ['web', .75, /\b(web|website|webflow|framer)\s*design(er|erin)?\b|\bwebdesigner(in)?\b/],
  ['visual', .7, /\b(visual|digital|mobile|app)\b.{0,12}\bdesign(er|erin)?\b|\bdigital experience designer\b/],
  ['technologist', .5, /\bcreative technologist\b/],
  ['game-design', .3, /\bgame design(er)?\b/],
  ['game-art', .62, /\b(2d|concept|character|props?|casual)\b.{0,22}\bartist\b|\bartiste? 2d\b|\billustrator\b|\bcharacter design(er)?\b/],
  ['service', .5, /\bservice design(er)?\b/]
];
const DIGITAL = /\b(figma|sketch|ux|ui|user experience|user interface|wireframe|prototyp|app|mobile|web|software|saas|platform|digital)\b/;
const PHYSICAL = /\b(solidworks|autocad|injection mou?lding|sheet metal|furniture|garment|apparel|cad software|fusion 360|bill of materials|tooling)\b/;

/** Returns {category, fit} or null when the job is not design work for screens. */
export function classifyRole(title, desc = '') {
  const t = fold(title).replace(/[‐-–]/g, '-');
  let hit = RULES.find(([, , re]) => re.test(t));
  if (!hit) {
    // A bare "Senior Designer" only counts if the description is clearly about interfaces.
    if (/\bdesigner\b/.test(t) && !NEVER.test(t) && (fold(desc).match(/\b(figma|ux|ui|wireframes?|user flows?|design systems?|usability)\b/g) || []).length >= 4) hit = ['ux-ui', .8];
    else return null;
  }
  const stripped = t.replace(/\bdesign systems?\b/g, '');
  const blocked = stripped.match(NEVER)?.[0];
  if (blocked) {
    const strong = ['ux-ui', 'game-ui', 'ux', 'ui'].includes(hit[0]);
    const soft = hit[0] === 'game-art' ? ['graphic', '3d'] : ['graphic', 'motion', 'brand', 'marketing', '3d', 'animation', 'learning', 'level', 'content designer', 'account', 'print', 'video', 'lighting', 'print', 'economy', 'combat', 'store', 'sales'];
    if (/\b(engineer(ing)?|developer|programmer|entwickler(in)?|developpeur|recruiter|talent|scientist|analyst|manager, software)\b/.test(stripped)) return null;
    if (!soft.includes(blocked)) return null;
    if (hit[0] === 'game-design' || hit[0] === 'visual' || hit[0] === 'web') return null;
    if (!strong && !['product', 'game-art'].includes(hit[0])) return null;
  }
  if (/\bproduct design manager|design manager|head of|director|vp\b/.test(t) && !/design/.test(t)) return null;
  const d = fold(desc);
  if (hit[0] === 'product' && d.length > 300 && (!DIGITAL.test(d) || (PHYSICAL.test(d) && !/\b(figma|ux|ui)\b/.test(d)))) return null;
  return { category: hit[0], fit: hit[1] };
}
export function seniority(title) {
  const t = fold(title);
  if (/\b(intern(ship)?|stage|stagiaire|praktik(um|ant(in)?)|working student|werkstudent(in)?|apprentice|alternan(t|ce)|graduate|trainee|pfe|ausbildung)\b/.test(t)) return 'intern';
  if (/\b(director|head|vp|vice president|chief|directeur|leiter(in)?)\b/.test(t)) return 'director';
  if (/\bmanager\b/.test(t)) return 'manager';
  if (/\b(principal|staff)\b/.test(t)) return 'principal';
  if (/\blead\b/.test(t)) return 'lead';
  if (/\b(mid(dle)?|medior|intermediate|intermediaire)\b/.test(t)) return 'mid';
  if (/\b(senior|sr|confirme|experienced|erfahren)\b/.test(t)) return 'senior';
  if (/\b(junior|jr|entry|associate|assistant)\b/.test(t)) return 'junior';
  return 'mid';
}
export function yearsRequired(desc) {
  const out = [];
  for (const m of fold(desc).matchAll(/(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to|a|bis)\s*(\d{1,2})\s*\+?\s*)?(?:years?|yrs|jahre|ans)\b([^.\n]{0,60})/g)) {
    const n = +m[1]; const before = fold(desc).slice(Math.max(0, m.index - 45), m.index).split(/[.!?\n]/).at(-1);
    if (n < 1 || n > 15 || /^\s*ago\b/.test(m[3])) continue;
    if (/\b(founded|for the last|over the past|over the last|for over|company|since|anniversary|history)\b/.test(before)) continue;
    if (/experience|erfahrung|designing|in (ux|ui|product|design|digital)|of (ux|ui|product|design|professional|relevant)/.test(m[3] + ' ' + before)) out.push(n);
  }
  return out.length ? Math.max(...out.slice(0, 3)) : null;
}
