// Sticker pack collecting sessions.
// ?stickerpack start <name> -> user sends stickers (collected here)
// -> ?stickerpack done sends the pack via wolfsocket sendStickerPack.
// wolfsocket limits: 1-60 stickers, each WebP at most 1 MB,
// publisher required, cover/tray icon required (first sticker used).
import { createHash } from 'crypto';
import { isWebP } from './stickerSound.js';

export const MAX_PACK_STICKERS = 60;
export const MAX_PACK_STICKER_BYTES = 1024 * 1024;
const TTL_MS = 5 * 60_000;

const sessions = new Map();
const keyOf = (chatJid, senderJid) => `${chatJid}:${senderJid}`;

export function startPackSession(chatJid, senderJid, name) {
    const key = keyOf(chatJid, senderJid);
    const old = sessions.get(key);
    if (old?.timer) clearTimeout(old.timer);
    const session = { name, stickers: [], hashes: new Set(), at: Date.now(), timer: null };
    session.timer = setTimeout(() => sessions.delete(key), TTL_MS);
    session.timer.unref?.();
    sessions.set(key, session);
    return session;
}

export function getPackSession(chatJid, senderJid) {
    return sessions.get(keyOf(chatJid, senderJid)) || null;
}

export function endPackSession(chatJid, senderJid) {
    const key = keyOf(chatJid, senderJid);
    const session = sessions.get(key) || null;
    if (session?.timer) clearTimeout(session.timer);
    sessions.delete(key);
    return session;
}

// Returns { ok, count } or { ok:false, error }.
export function addPackSticker(chatJid, senderJid, buffer) {
    const session = getPackSession(chatJid, senderJid);
    if (!session) return { ok: false, error: 'no-session' };
    if (!isWebP(buffer)) return { ok: false, error: 'That sticker is not WebP, skipped.' };
    if (buffer.length > MAX_PACK_STICKER_BYTES) {
        return { ok: false, error: 'That sticker is over 1 MB, skipped.' };
    }
    if (session.stickers.length >= MAX_PACK_STICKERS) {
        return { ok: false, error: `Pack is full (${MAX_PACK_STICKERS} max). Send done to finish.` };
    }
    const hash = createHash('sha256').update(buffer).digest('hex');
    if (session.hashes.has(hash)) return { ok: false, error: 'Duplicate sticker, skipped.' };
    session.hashes.add(hash);
    session.stickers.push(buffer);
    // Refresh the 5-minute window on every sticker added.
    clearTimeout(session.timer);
    session.timer = setTimeout(() => sessions.delete(keyOf(chatJid, senderJid)), TTL_MS);
    session.timer.unref?.();
    return { ok: true, count: session.stickers.length };
}
