// Emoji -> sticker bindings for stealth sticker reactions.
// ?sreact set 😂 + sticker stores the sticker (base64 webp, small)
// per user in the bot config DB (same pattern as badwords/buttonMode).
// When that user emoji-reacts 😂 to a message, index.js applies the
// bound sticker as a sticker reaction on the same message.
import db from './database.js';

const DB_KEY = 'sticker_react_bindings';
let _cache = null;
let _cacheTime = 0;
const CACHE_TTL = 30 * 1000;

function load() {
    const now = Date.now();
    if (_cache !== null && (now - _cacheTime) < CACHE_TTL) return _cache;
    const stored = db.getConfigSync(DB_KEY, null);
    _cache = (stored && typeof stored === 'object') ? stored : {};
    _cacheTime = now;
    return _cache;
}

function save(data) {
    db.setConfigSync(DB_KEY, data);
    _cache = data;
    _cacheTime = Date.now();
}

// Stable per-user key. fromMe is always the bot account itself, so it
// gets one key regardless of phone/LID form (set in DM, react in group
// may carry different participant forms). Others key by user part.
export function stickerReactUserKey(sock, msg) {
    if (msg?.key?.fromMe) return 'bot-self';
    const sender = msg?.key?.participant || msg?.key?.remoteJid || '';
    return String(sender).split('@')[0].split(':')[0];
}

export function setStickerBinding(userKey, emoji, buffer, isAnimated) {
    const data = load();
    if (!data[userKey]) data[userKey] = {};
    data[userKey][emoji] = {
        sticker: Buffer.from(buffer).toString('base64'),
        isAnimated: !!isAnimated,
    };
    save(data);
}

export function getStickerBinding(userKey, emoji) {
    const entry = load()?.[userKey]?.[emoji];
    if (!entry?.sticker) return null;
    return { buffer: Buffer.from(entry.sticker, 'base64'), isAnimated: !!entry.isAnimated };
}

export function listStickerBindings(userKey) {
    return Object.keys(load()?.[userKey] || {});
}

export function unsetStickerBinding(userKey, emoji) {
    const data = load();
    if (!data[userKey]?.[emoji]) return false;
    delete data[userKey][emoji];
    save(data);
    return true;
}
