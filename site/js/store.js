/* Everything personal lives here: the unlocked profile, applications and uploaded CVs stay in this browser. */
const K = { state: 'jr.state', profile: 'jr.profile' };
const safe = (fn, d = null) => { try { return fn(); } catch { return d; } };
const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export async function unlock(pass) {
  const l = await (await fetch('data/profile.lock', { cache: 'no-cache' })).json();
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.trim().toLowerCase().replace(/\s+/g, '-')), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: un64(l.salt), iterations: l.n, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(l.iv) }, key, un64(l.data))));
}
export const loadProfile = () => safe(() => JSON.parse(localStorage.getItem(K.profile) || sessionStorage.getItem(K.profile)));
export function saveProfile(p, stay = !!safe(() => localStorage.getItem(K.profile))) { safe(() => (stay ? localStorage : sessionStorage).setItem(K.profile, JSON.stringify(p))); }
export function lock() { safe(() => { localStorage.removeItem(K.profile); sessionStorage.removeItem(K.profile); }); }

const fresh = () => ({ apps: {}, hidden: {}, seenAt: null, settings: { mode: 'ask', autoMin: 70, autoMax: 5, autoAble: false }, filters: {} });
export const state = Object.assign(fresh(), safe(() => JSON.parse(localStorage.getItem(K.state)), {}) || {});
export const save = () => safe(() => { localStorage.setItem(K.state, JSON.stringify(state)); return true; }, false);
export function restore(o) { for (const k of Object.keys(state)) delete state[k]; Object.assign(state, fresh(), o); save(); }
export const blank = fresh;
/** Another tab saved something: take it over, so that this tab never writes old statuses back. */
export const onOtherTab = fn => addEventListener('storage', ev => { if (ev.key !== K.state || !ev.newValue) return; const o = safe(() => JSON.parse(ev.newValue)); if (!o) return; for (const k of Object.keys(state)) delete state[k]; Object.assign(state, fresh(), o); fn(); });

const db = () => new Promise((ok, no) => { const r = indexedDB.open('jr-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('cv', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const r = fn(d.transaction('cv', mode).objectStore('cv')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
export const cvs = { all: () => tx('readonly', s => s.getAll()).catch(() => []), add: f => tx('readwrite', s => s.put(f)), del: id => tx('readwrite', s => s.delete(id)), get: id => tx('readonly', s => s.get(id)) };
