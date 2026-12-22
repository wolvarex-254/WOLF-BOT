// Pending sticker-reaction state: ?stickerreact quoted on a target
// message, then the same user sends a sticker within 60s and it is
// applied as a sticker reaction to that target. Keyed chat:sender.
const pending = new Map();
const TTL_MS = 60_000;

export function stickerReactKey(chatJid, senderJid) {
    return `${chatJid}:${senderJid}`;
}

// opts: { bindEmoji, userKey } for ?sreact set <emoji> (store binding
// instead of reacting). targetKey.chatJid may differ from chatJid for
// DM search (sticker sent in DM, reaction lands in the group).
export function setPendingStickerReact(chatJid, senderJid, targetKey, opts = {}) {
    const key = stickerReactKey(chatJid, senderJid);
    const old = pending.get(key);
    if (old?.timer) clearTimeout(old.timer);
    const timer = setTimeout(() => pending.delete(key), TTL_MS);
    timer.unref?.();
    pending.set(key, { targetKey, ...opts, timer, at: Date.now() });
}

export function takePendingStickerReact(chatJid, senderJid) {
    const key = stickerReactKey(chatJid, senderJid);
    const entry = pending.get(key);
    if (!entry) return null;
    pending.delete(key);
    if (entry.timer) clearTimeout(entry.timer);
    if (Date.now() - entry.at > TTL_MS) return null;
    return entry;
}
