import { fold, sentences, clip } from './text.js';
const STOP = {
  en: /\b(the|and|you|with|for|our|will|are|your|of|to)\b/g, de: /\b(und|die|der|wir|mit|fur|du|ein|eine|deine|das|bei|ist|zu)\b/g,
  fr: /\b(les|des|vous|nous|et|pour|une|dans|avec|votre|est|du|la)\b/g, es: /\b(los|las|para|con|una|que|en|tu|del|por|y)\b/g,
  it: /\b(gli|della|per|con|una|che|di|il|nel|sono|e)\b/g, nl: /\b(het|een|van|voor|jij|wij|met|je|en|ons|zijn)\b/g,
  sv: /\b(och|att|som|det|ar|vi|dig|pa|av|inom|till|med|ett|dina|hos)\b/g, da: /\b(og|at|til|vi|af|som|dig|pa|med|er|vores|hos|ikke)\b/g,
  pl: /\b(oraz|sie|do|na|jest|dla|w|z|i|nie|pracy)\b/g, pt: /\b(voce|para|com|uma|que|dos|em|nao|os|as|do)\b/g
};
export function detectLang(text) {
  const t = fold(text).slice(0, 5000); if (t.length < 200) return null;
  if ((t.match(/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/g) || []).length > t.length * .15) return 'asian';
  let best = null, n = 0;
  for (const [k, re] of Object.entries(STOP)) { const c = (t.match(re) || []).length; if (c > n) { n = c; best = k; } }
  return best;
}
const NAMES = { de: 'german|deutsch(kenntnisse|e|en|er)?', fr: 'french|francais(e)?|franzosisch', es: 'spanish|espanol|spanisch', it: 'italian(o)?', nl: 'dutch|nederlands(e)?', pl: 'polish|polski', pt: 'portuguese', tr: 'turkish', ja: 'japanese', ko: 'korean', zh: 'mandarin|chinese', ar: 'arabic', sv: 'swedish', da: 'danish', fi: 'finnish', ru: 'russian', he: 'hebrew', no: 'norwegian', cs: 'czech' };
const LEVEL = /\b(fluen(t|cy)|native|proficien(t|cy)|c1|c2|b2|business[- ]level|professional (working )?(proficiency|level)|excellent|verhandlungssicher|fliess?end|sehr gute|gute|muttersprach\w*|courant(e)?|bilingue|required|mandatory|must|speak(s|ing)?|written and (spoken|verbal)|wort und schrift|strong)\b/;
const PLUS = /\b(plus|bonus|nice[- ]to[- ]have|advantage|advantageous|preferred|ideally|beneficial|not (required|necessary|needed|mandatory)|von vorteil|un atout|desirable|or another|other languages?|optional|basic)\b/;
/** Languages the ad asks for, other than English, with the sentence that says so. */
export function languageNeeds(desc) {
  const found = {};
  for (const s of sentences(desc)) {
    if (s.length > 420) continue;
    const f = fold(s);
    for (const [k, re] of Object.entries(NAMES)) {
      if (!new RegExp(`\\b(${re})\\b`).test(f)) continue;
      const level = PLUS.test(f) || /english\s+or\b|\bor english/.test(f) ? 'plus' : LEVEL.test(f) ? 'required' : null;
      if (level && (!found[k] || (found[k].level === 'plus' && level === 'required'))) found[k] = { lang: k, level, says: clip(s, 180) };
    }
  }
  return Object.values(found);
}
