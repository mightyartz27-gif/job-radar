import { decode, fold } from '../site/lib/text.js';
import { get } from './sources.mjs';
const GENERIC = /\b(limited|ltd|plc|llp|uk|u k|gmbh|inc|llc|bv|b v|nv|n v|holdings?|group|international|europe|emea|bank|technolog(y|ies)|software|labs?|services?|operations?|netherlands|nederland|the|co|company|global|london|amsterdam|trading as|t a)\b/g;
export const legalKey = s => fold(decode(s)).replace(/[^a-z0-9]+/g, ' ').replace(GENERIC, ' ').replace(/\s+/g, '');
/** Official public lists of employers allowed to sponsor work visas: key -> registered name. */
export async function loadRegisters() {
  const out = { GB: new Map(), NL: new Map() }, notes = [];
  await Promise.all([(async () => {
    const page = await get('https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers', { json: false });
    const csv = await get(page.match(/https:\/\/assets[^"]+\.csv/)[0], { json: false });
    for (const l of csv.split('\n')) { if (!/Skilled Worker/.test(l)) continue; const name = (l.match(/^"((?:[^"]|"")*)"|^([^,]*)/) || []).slice(1).find(Boolean)?.replace(/""/g, '"').trim(); if (!name) continue; for (const n of name.split(/\bt\/a\b|\btrading as\b/i)) { const k = legalKey(n); if (k.length > 3 && !out.GB.has(k)) out.GB.set(k, name); } }
  })().catch(e => notes.push(`UK list: ${e.message}`)), (async () => {
    const h = await get('https://ind.nl/en/public-register-recognised-sponsors/public-register-work', { json: false });
    for (const m of h.matchAll(/<th[^>]*scope="row"[^>]*>([\s\S]*?)<\/th>/g)) { const name = decode(m[1].replace(/<[^>]+>/g, '')).trim(), k = legalKey(name); if (k.length > 3 && !out.NL.has(k)) out.NL.set(k, name); }
    if (!out.NL.size) throw new Error('no names found');
  })().catch(e => notes.push(`Dutch list: ${e.message}`))]);
  return { ...out, notes };
}
