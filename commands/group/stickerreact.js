import { getFooter } from '../../lib/menuHelper.js';
import { GROUP } from '../../lib/emojis.js';
import { setPendingStickerReact } from '../../lib/stickerReactPending.js';
import { stickerReactUserKey, listStickerBindings, unsetStickerBinding, setStickerBinding } from '../../lib/stickerReactBindings.js';
import { downloadMediaMessage, normalizeMessageContent } from 'wolfsocket';
import { searchRecentGroupMessage } from '../../lib/recentGroupMessages.js';

// Try to load wolfbtns at import-time (same pattern as poll/event/mode).
let _wolfBtns = null;
try {
    _wolfBtns = await import('wolfbtns');
} catch {}

// .stickerreact — react to a message with a sticker
// (wolfsocket sendStickerReaction, STICKER_ANNOTATION association).
// Stickers carry no caption, so it is two steps:
//   1. Reply to the target message with .stickerreact
//   2. Send any sticker within 60 seconds — it lands as the reaction
// Works in groups and DM, open to everyone (like a normal reaction).

function senderOf(sock, m) {
    return m.key.participant || (m.key.fromMe ? sock.user?.id : m.key.remoteJid);
}

export default {
    name: 'stickerreact',
    description: 'React to a message with a sticker',
    category: 'group',
    aliases: ['sreact', 'stickerreaction'],

    async execute(sock, m, args, PREFIX, extra) {
        const jid = m.key.remoteJid;
        const reply = (text) => sock.sendMessage(jid, { text }, { quoted: m });
        const prefix = PREFIX || extra?.prefix || '.';
        const raw = args.join(' ').trim();
        const footer = getFooter(m.key.participant || jid);

        // Full usage — behind the How To Use button (.stickerreact howto).
        if (/^(howto|help)$/i.test(raw)) {
            await reply(
                `╭─⌈ 🎭 *STICKER REACT* ⌋\n│\n` +
                `├─⊷ *Reply to a message with ${prefix}stickerreact*\n` +
                `│  └⊷ then send any sticker within 60 seconds\n│\n` +
                `├─⊷ *${prefix}sreact set 😂* then send a sticker\n` +
                `│  └⊷ or reply to a sticker with it to bind instantly\n` +
                `│  └⊷ reacting 😂 auto-applies that sticker\n` +
                `├─⊷ *${prefix}sreact list* · *${prefix}sreact unset 😂*\n│\n` +
                `├─⊷ DM stealth: *${prefix}sreact <group> | <text>*\n` +
                `│  └⊷ finds recent group message, send sticker in DM\n│\n` +
                `╰⊷ ${footer}`
            );
            return;
        }

        const userKey = stickerReactUserKey(sock, m);
        const sub = raw.match(/^(set|unset)\s+(\S+)$/i);
        if (sub) {
            const emoji = sub[2];
            if (sub[1].toLowerCase() === 'unset') {
                await reply(unsetStickerBinding(userKey, emoji)
                    ? `🎭 Removed ${emoji} sticker binding.`
                    : `🎭 No sticker bound to ${emoji}.`);
                return;
            }
            // Replying to a sticker binds it immediately, no prompt.
            const setCtx = m.message?.extendedTextMessage?.contextInfo;
            const quoted = setCtx?.quotedMessage
                ? (normalizeMessageContent(setCtx.quotedMessage) || setCtx.quotedMessage)
                : null;
            if (quoted?.stickerMessage) {
                try {
                    const buffer = await downloadMediaMessage({
                        key: {
                            remoteJid: jid,
                            id: setCtx.stanzaId || m.key.id,
                            participant: setCtx.participant,
                            fromMe: false,
                        },
                        message: setCtx.quotedMessage,
                    }, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage });
                    if (!buffer?.length) throw new Error('empty download');
                    setStickerBinding(userKey, emoji, buffer, !!quoted.stickerMessage.isAnimated);
                    await reply(`🎭 Bound ${emoji} to that sticker. React ${emoji} to any message and it auto-applies.`);
                } catch (e) {
                    await reply(`🎭 Could not download that sticker (${e?.message || 'error'}). Send it after ${prefix}sreact set ${emoji} instead.`);
                }
                return;
            }
            setPendingStickerReact(jid, senderOf(sock, m), null, { bindEmoji: emoji, userKey });
            await reply(`🎭 Send the sticker for ${emoji} (within 60 seconds). Reacting ${emoji} will auto-apply it.`);
            return;
        }
        if (/^list$/i.test(raw)) {
            const bound = listStickerBindings(userKey);
            await reply(bound.length
                ? `🎭 Bound emojis: ${bound.join(' ')}`
                : `🎭 No bindings yet. ${prefix}sreact set 😂 then send a sticker.`);
            return;
        }

        // DM stealth search: ?sreact <group name words> | <target text>
        if (raw.includes('|') && !jid.endsWith('@g.us')) {
            const [groupWords, ...rest] = raw.split('|');
            const needle = rest.join('|').trim();
            const gw = groupWords.trim().toLowerCase();
            if (!gw || !needle) {
                await reply(`🎭 Usage: *${prefix}sreact <group> | <text>*`);
                return;
            }
            let groups = {};
            try { groups = await sock.groupFetchAllParticipating(); } catch {}
            const matched = Object.entries(groups)
                .filter(([, meta]) => (meta?.subject || '').toLowerCase().includes(gw));
            if (!matched.length) {
                await reply(`🎭 No group matching "${groupWords.trim()}".`);
                return;
            }
            const found = searchRecentGroupMessage(matched.map(([g]) => g), needle);
            if (!found) {
                await reply('🎭 No recent message matching that text. It may be older than the bot cache.');
                return;
            }
            const subject = groups[found.jid]?.subject || 'group';
            setPendingStickerReact(jid, senderOf(sock, m), found.key);
            await reply(
                `🎭 Found in *${subject}* from ${found.pushName || found.sender.split('@')[0]}:\n` +
                `"${found.text.slice(0, 120)}"\nSend the sticker within 60 seconds (ignore to cancel).`
            );
            return;
        }

        const content = m.message?.extendedTextMessage || m.message?.conversation
            ? m.message?.extendedTextMessage
            : null;
        const ctx = content?.contextInfo;

        if (!ctx?.stanzaId) {
            const text =
                `╭─⌈ 🎭 *STICKER REACT* ⌋\n│\n` +
                `├─⊷ Reply to a message: *${prefix}stickerreact*\n` +
                `├─⊷ How to use: *${prefix}stickerreact howto*\n│\n` +
                `╰⊷ ${footer}`;
            // wolfbtns quick_reply, NO quoted (poll/event pattern).
            // Own-number group tap is dead on normal Messenger,
            // so the howto line stays as fallback.
            let sent = false;
            if (_wolfBtns) {
                try {
                    await _wolfBtns.sendInteractiveMessage(sock, jid, {
                        text,
                        interactiveButtons: [{
                            name: 'quick_reply',
                            buttonParamsJson: JSON.stringify({
                                display_text: 'How To Use',
                                id: `${prefix}stickerreact howto`,
                            }),
                        }],
                    });
                    sent = true;
                } catch (e) {
                    console.log('[StickerReact] Interactive buttons failed:', e?.message);
                }
            }
            if (!sent) await reply(`${text}\n\nHow to use: *${prefix}stickerreact howto*`);
            return;
        }

        // fromMe must reflect the target's author: quoting the bot's/Briton's
        // own message with fromMe:false gives a parent key no phone can match.
        const userPart = (j) => String(j || '').split('@')[0].split(':')[0];
        const ownIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map(userPart);
        const targetFromMe = !!ctx.participant && ownIds.includes(userPart(ctx.participant));
        const targetKey = {
            remoteJid: jid,
            id: ctx.stanzaId,
            fromMe: targetFromMe,
            ...(ctx.participant ? { participant: ctx.participant } : {}),
        };
        setPendingStickerReact(jid, senderOf(sock, m), targetKey);
        await reply('🎭 Now send the sticker (within 60 seconds).');
    },
};
