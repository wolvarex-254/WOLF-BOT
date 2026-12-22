import { downloadMediaMessage, normalizeMessageContent } from 'wolfsocket';
import { getFooter } from '../../lib/menuHelper.js';
import {
    startPackSession, getPackSession, endPackSession, addPackSticker,
    MAX_PACK_STICKERS,
} from '../../lib/stickerPack.js';

// .stickerpack — collect stickers into a pack, then send the pack.
//   .stickerpack start My Pack -> send stickers -> .stickerpack done
// Replying to a sticker with start adds that sticker first.
// Publisher is the bot name; cover is the first sticker.
// Limits (wolfsocket/WhatsApp): 1-60 stickers, each WebP max 1 MB.

function senderOf(sock, m) {
    return m.key.participant || (m.key.fromMe ? sock.user?.id : m.key.remoteJid);
}

export default {
    name: 'stickerpack',
    description: 'Make a sticker pack',
    category: 'group',
    aliases: ['spack', 'packsticker'],

    async execute(sock, m, args, PREFIX, extra) {
        const jid = m.key.remoteJid;
        const reply = (text) => sock.sendMessage(jid, { text }, { quoted: m });
        const prefix = PREFIX || extra?.prefix || '.';
        const raw = args.join(' ').trim();
        const footer = getFooter(m.key.participant || jid);
        const sender = senderOf(sock, m);
        const [sub, ...rest] = raw.split(/\s+/).filter(Boolean);
        const subLower = (sub || '').toLowerCase();

        const help = () => reply(
            `╭─⌈ 📦 *STICKER PACK* ⌋\n│\n` +
            `├─⊷ *${prefix}stickerpack start My Pack*\n` +
            `│  └⊷ then send stickers (max ${MAX_PACK_STICKERS})\n` +
            `├─⊷ *${prefix}stickerpack done*\n` +
            `│  └⊷ send the pack\n` +
            `├─⊷ *${prefix}stickerpack cancel*\n` +
            `│  └⊷ throw it away\n│\n` +
            `╰⊷ ${footer}`
        );

        if (!raw || subLower === 'howto' || subLower === 'help') return help();

        if (subLower === 'start') {
            const name = rest.join(' ').trim();
            if (!name) return reply(`📦 Give the pack a name: *${prefix}stickerpack start My Pack*`);
            const session = startPackSession(jid, sender, name.slice(0, 60));

            // Replying to a sticker adds it as the first one.
            const ctx = m.message?.extendedTextMessage?.contextInfo;
            const quoted = ctx?.quotedMessage
                ? (normalizeMessageContent(ctx.quotedMessage) || ctx.quotedMessage)
                : null;
            if (quoted?.stickerMessage) {
                try {
                    const buffer = await downloadMediaMessage({
                        key: { remoteJid: jid, id: ctx.stanzaId || m.key.id, participant: ctx.participant, fromMe: false },
                        message: ctx.quotedMessage,
                    }, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage });
                    const added = addPackSticker(jid, sender, buffer);
                    if (!added.ok && added.error !== 'no-session') await reply(`📦 ${added.error}`);
                } catch {}
            }

            const count = session.stickers.length;
            return reply(
                `📦 Pack *${session.name}* started${count ? ` (${count} sticker added)` : ''}.\n` +
                `Send stickers now, then *${prefix}stickerpack done* (5 min, max ${MAX_PACK_STICKERS}).`
            );
        }

        if (subLower === 'cancel' || subLower === 'stop') {
            const session = endPackSession(jid, sender);
            return reply(session
                ? `📦 Pack *${session.name}* cancelled (${session.stickers.length} stickers thrown away).`
                : `📦 No pack collecting. Start one: *${prefix}stickerpack start My Pack*`);
        }

        if (subLower === 'status') {
            const session = getPackSession(jid, sender);
            return reply(session
                ? `📦 *${session.name}*: ${session.stickers.length}/${MAX_PACK_STICKERS} stickers. *${prefix}stickerpack done* to send.`
                : `📦 No pack collecting. Start one: *${prefix}stickerpack start My Pack*`);
        }

        if (subLower === 'done' || subLower === 'send' || subLower === 'finish') {
            const session = getPackSession(jid, sender);
            if (!session) return reply(`📦 No pack collecting. Start one: *${prefix}stickerpack start My Pack*`);
            if (!session.stickers.length) {
                return reply('📦 No stickers yet. Send some stickers first, then done.');
            }
            endPackSession(jid, sender);
            try {
                await sock.sendStickerPack(jid, {
                    name: session.name,
                    publisher: sock.user?.name || 'WOLFBOT',
                    cover: session.stickers[0],
                    trayIcon: session.stickers[0],
                    stickers: session.stickers.map((data) => ({ data })),
                });
                console.log(`[StickerPack] sent "${session.name}" (${session.stickers.length}) in ${jid}`);
            } catch (e) {
                console.error('[StickerPack] failed:', e?.message);
                await reply(`📦 Pack failed: ${e?.message || 'unknown error'}`);
            }
            return;
        }

        return help();
    },
};
