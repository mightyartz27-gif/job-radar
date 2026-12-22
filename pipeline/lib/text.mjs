const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', bull: '•', euro: '€', pound: '£', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', uuml: 'ü', ouml: 'ö', auml: 'ä', Uuml: 'Ü', Ouml: 'Ö', Auml: 'Ä', szlig: 'ß', middot: '·', trade: '™', reg: '®', copy: '©' };
export const decode = s => String(s ?? '').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return ENT[e] ?? m;
});
/** HTML to readable plain text; list items become "• " lines. */
export function plain(html) {
  let s = String(html ?? '');
  if (/&lt;\/?(p|div|ul|li|h\d|br|strong|span)/i.test(s)) s = decode(s);
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<li[^>]*>\s*(<p[^>]*>)?/gi, '\n• ').replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|ul|ol|h\d|tr|section)>/gi, '\n').replace(/<h\d[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  return decode(decode(s)).replace(/[\u00a0\u200b\t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/•\s*\n+/g, '• ').replace(/\n{3,}/g, '\n\n').trim();
}
export const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const sentences = t => String(t ?? '').split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý"“(])|\n+/).map(s => s.replace(/^[•\-*]\s*/, '').trim()).filter(Boolean);
export const clip = (s, n = 220) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
export function hash(s) { let a = 5381, b = 52711; for (const c of s) { const k = c.codePointAt(0); a = (a * 33) ^ k; b = (b * 31) ^ k; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
export const companyKey = s => fold(s).replace(/\b(gmbh|ag|se|inc|ltd|llc|sa|sas|co|kg|bv|ab|oy|plc|limited|corp|group|studios?|entertainment|games)\b/g, '').replace(/[^a-z0-9]/g, '') || fold(s).replace(/[^a-z0-9]/g, '');
export const titleKey = s => fold(s).replace(/\((?:[^)]*\b(?:m|w|f|d|x|h|nb|gn|all genders|remote)\b[^)]*)\)/g, '').replace(/\b[mwfhdx](\s*[\/|]\s*[mwfhdxnb]+)+\b/g, '').replace(/\b(senior|sr)\b\.?/g, 'senior').replace(/[^a-z0-9]+/g, ' ').trim();
