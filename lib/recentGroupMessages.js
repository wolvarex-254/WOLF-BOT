// Lightweight ring buffer of recent group text messages, for DM
// sticker-react search: ?sreact <group words> | <target text words>
// finds the most recent matching message without posting in the group.
const MAX = 500;
const buffer = [];

export function recordRecentGroupMessage(msg, text) {
    try {
        const jid = msg?.key?.remoteJid;
        if (!jid?.endsWith('@g.us') || !msg?.key?.id || !text) return;
        buffer.push({
            jid,
            key: {
                remoteJid: jid,
                id: msg.key.id,
                fromMe: !!msg.key.fromMe,
                ...(msg.key.participant ? { participant: msg.key.participant } : {}),
            },
            text: String(text).slice(0, 300),
            sender: msg.key.participant || jid,
            pushName: msg.pushName || '',
            ts: msg.messageTimestamp ? Number(msg.messageTimestamp) * 1000 : Date.now(),
        });
        if (buffer.length > MAX) buffer.splice(0, buffer.length - MAX);
    } catch {}
}

// Most recent message in one of groupJids whose text contains needle.
export function searchRecentGroupMessage(groupJids, needle) {
    const n = String(needle || '').toLowerCase().trim();
    if (!n || !groupJids?.length) return null;
    const set = new Set(groupJids);
    for (let i = buffer.length - 1; i >= 0; i--) {
        const e = buffer[i];
        if (set.has(e.jid) && e.text.toLowerCase().includes(n)) return e;
    }
    return null;
}
