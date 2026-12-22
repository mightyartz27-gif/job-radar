// Encrypts private/profile.json into site/data/profile.lock using a passcode.
// Usage: PASSCODE="..." node tools/lock-profile.mjs
import fs from 'node:fs'; import { webcrypto as c } from 'node:crypto';
const pass = process.env.PASSCODE; if (!pass || pass.length < 20) { console.error('Set PASSCODE to at least 20 characters.'); process.exit(1); }
const N = 600000, salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
const base = await c.subtle.importKey('raw', new TextEncoder().encode(pass.trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: N, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const profile = JSON.parse(fs.readFileSync(process.argv[2] || 'private/profile.json', 'utf8')); profile.updated = new Date().toISOString();
const text = JSON.stringify(profile);
const data = new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
const b = x => Buffer.from(x).toString('base64');
fs.writeFileSync('site/data/profile.lock', JSON.stringify({ u: profile.updated, n: N, salt: b(salt), iv: b(iv), data: b(data) }));
console.log('Locked', data.length, 'bytes');
