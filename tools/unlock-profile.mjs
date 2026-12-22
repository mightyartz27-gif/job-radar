// Decrypts site/data/profile.lock into private/profile.json so it can be edited and locked again.
// Usage: PASSCODE="..." node tools/unlock-profile.mjs
import fs from 'node:fs'; import { webcrypto as c } from 'node:crypto';
const l = JSON.parse(fs.readFileSync('site/data/profile.lock')), b = s => Buffer.from(s, 'base64');
const base = await c.subtle.importKey('raw', new TextEncoder().encode((process.env.PASSCODE || '').trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt: b(l.salt), iterations: l.n, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
const text = new TextDecoder().decode(await c.subtle.decrypt({ name: 'AES-GCM', iv: b(l.iv) }, key, b(l.data)));
fs.mkdirSync('private', { recursive: true }); fs.writeFileSync('private/profile.json', JSON.stringify(JSON.parse(text), null, 1)); console.log('Unlocked');
