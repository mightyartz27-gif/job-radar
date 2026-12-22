import { fold } from './text.mjs';
const CUR = { '€': 'EUR', eur: 'EUR', euro: 'EUR', euros: 'EUR', '$': 'USD', usd: 'USD', '£': 'GBP', gbp: 'GBP', aed: 'AED', sar: 'SAR', chf: 'CHF', cad: 'CAD', 'ca$': 'CAD', 'c$': 'CAD', pln: 'PLN', sek: 'SEK', qar: 'QAR' };
const num = s => { let v = s.toLowerCase().replace(/\s|’|'/g, ''); const k = /k$/.test(v); v = v.replace(/k$/, ''); if (/[.,]\d{3}(\D|$)/.test(v)) v = v.replace(/[.,](?=\d{3}(\D|$))/g, ''); v = v.replace(',', '.'); return parseFloat(v) * (k ? 1000 : 1); };
export function makeSalary(min, max, currency, period = 'year') {
  min = +min || 0; max = +max || 0; if (!min && !max) return null; if (!min) min = max; if (!max) max = min;
  if (max < min) [min, max] = [max, min];
  if (period === 'year' && max < 1000) period = 'hour';
  return { min: Math.round(min), max: Math.round(max), cur: currency || null, per: period };
}
const C = '(?:CA\\$|C\\$|€|\\$|£|\\b(?:EUR|USD|GBP|AED|SAR|CHF|CAD|PLN|SEK|QAR|euros?)\\b)', N = '\\d{1,3}(?:[.,\\s’]\\d{3})+(?!\\d)|\\d{2,6}(?:[.,]\\d{1,2})?';
const RANGE = new RegExp(`(?<c1>${C})?\\s?(?<a>${N})\\s?(?<ka>[kK]\\b)?\\s?(?<c2>${C})?\\s*(?:-|–|—|\\bto\\b|\\bbis\\b|à|\\band\\b)\\s*(?<c3>${C})?\\s?(?<b>${N})\\s?(?<kb>[kK]\\b)?\\s?(?<c4>${C})?`, 'g');
/** Reads a pay range such as "€65,000 – €80,000" from an ad. Single numbers are ignored: too often they are not pay. */
export function salaryFromText(text) {
  const t = String(text || '');
  for (const m of t.matchAll(RANGE)) {
    const g = m.groups, cur = g.c1 || g.c2 || g.c3 || g.c4; if (!cur) continue;
    const lo = num(g.a + (g.ka || g.kb || '')), hi = num(g.b + (g.kb || ''));
    if (!(lo > 0 && hi >= lo && hi < lo * 4)) continue;
    const around = fold(t.slice(Math.max(0, m.index - 60), m.index + m[0].length + 50));
    if (/\b(million|bn|billion|funding|revenue|raised|users|budget|stipend|allowance|equity)\b/.test(around)) continue;
    let per = /\b(hour|hourly|hr|stunde|heure)\b/.test(around) ? 'hour' : /\b(month|monthly|monat|mois)\b/.test(around) ? 'month' : 'year';
    if (per === 'year' && hi < 12000) { if (lo >= 1000) per = 'month'; else continue; }
    return { ...makeSalary(lo, hi, CUR[fold(cur)] || CUR[cur], per), found: 'text' };
  }
  return null;
}
