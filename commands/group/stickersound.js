import { downloadMediaMessage, normalizeMessageContent } from 'wolfsocket';
import { getFooter } from '../../lib/menuHelper.js';
import { setPendingStickerSound, prepareStickerSound, isWebP } from '../../lib/stickerSound.js';

// Try to load wolfbtns at import-time (same pattern as poll/event/mode).
let _wolfBtns = null;
try {
    _wolfBtns = await import('wolfbtns');
} catch {}

// .stickersound — sticker with sound (wolfsocket { sticker, sound }).
// Two-step either way round, stickers/audio carry no caption:
//   Reply to a sticker with .stickersound -> send audio within 60s
//   Reply to audio/voice note with .stickersound -> send a sticker
// Sound: Ogg Opus/M4A, max 1 MB / 30s; other audio is converted
// and trimmed automatically. Group + DM (not channels/status/bots).

function senderOf(sock, m) {
    return m.key.participant || (m.key.fromMe ? sock.user?.id : m.key.remoteJid);
}

export default {
    name: 'stickersound',
    description: 'Make a sticker with sound',
    category: 'group',
    aliases: ['ssound', 'soundsticker'],

    async execute(sock, m, args, PREFIX, extra) {
        const jid = m.key.remoteJid;
        const reply = (text) => sock.sendMessage(jid, { text }, { quoted: m });
        const prefix = PREFIX || extra?.prefix || '.';
        const raw = args.join(' ').trim();
        const footer = getFooter(m.key.participant || jid);

        if (/^(howto|help)$/i.test(raw)) {
            await reply(
                `╭─⌈ 🔊 *STICKER SOUND* ⌋\n│\n` +
                `├─⊷ *Reply to a sticker: ${prefix}stickersound*\n` +
                `│  └⊷ then send audio/voice note within 60 seconds\n` +
                `├─⊷ *Reply to audio: ${prefix}stickersound*\n` +
                `│  └⊷ then send a sticker within 60 seconds\n│\n` +
                `│  Sound max 30 seconds; long clips are trimmed,\n` +
                `│  other formats converted automatically.\n│\n` +
                `╰⊷ ${footer}`
            );
            return;
        }

        const ctx = m.message?.extendedTextMessage?.contextInfo;
        const quoted = ctx?.quotedMessage
            ? (normalizeMessageContent(ctx.quotedMessage) || ctx.quotedMessage)
            : null;
        const quotedSticker = quoted?.stickerMessage;
        const quotedAudio = quoted?.audioMessage;

        if (!quotedSticker && !quotedAudio) {
            const text =
                `╭─⌈ 🔊 *STICKER SOUND* ⌋\n│\n` +
                `├─⊷ Reply to a sticker or audio: *${prefix}stickersound*\n` +
                `├─⊷ How to use: *${prefix}stickersound howto*\n│\n` +
                `╰⊷ ${footer}`;
            let sent = false;
            if (_wolfBtns) {
                try {
                    await _wolfBtns.sendInteractiveMessage(sock, jid, {
                        text,
                        interactiveButtons: [{
                            name: 'quick_reply',
                            buttonParamsJson: JSON.stringify({
                                display_text: 'How To Use',
                                id: `${prefix}stickersound howto`,
                            }),
                        }],
                    });
                    sent = true;
                } catch (e) {
                    console.log('[StickerSound] Interactive buttons failed:', e?.message);
                }
            }
            if (!sent) await reply(`${text}\n\nHow to use: *${prefix}stickersound howto*`);
            return;
        }

        const quotedMsg = {
            key: {
                remoteJid: jid,
                id: ctx.stanzaId || m.key.id,
                participant: ctx.participant,
                fromMe: false,
            },
            message: ctx.quotedMessage,
        };

        try {
            const buffer = await downloadMediaMessage(quotedMsg, 'buffer', {}, {
                reuploadRequest: sock.updateMediaMessage,
            });
            if (!buffer?.length) throw new Error('Download was empty.');

            if (quotedSticker) {
                if (!isWebP(buffer)) throw new Error('That sticker is not WebP, sound cannot attach.');
                setPendingStickerSound(jid, senderOf(sock, m), {
                    need: 'audio',
                    stickerBuffer: buffer,
                    isAnimated: !!quotedSticker.isAnimated,
                });
                await reply('🔊 Now send the audio or voice note (within 60 seconds, max 30s sound).');
            } else {
                const audioBuffer = await prepareStickerSound(buffer, quotedAudio.seconds);
                setPendingStickerSound(jid, senderOf(sock, m), {
                    need: 'sticker',
                    audioBuffer,
                });
                await reply('🔊 Now send the sticker (within 60 seconds).');
            }
        } catch (e) {
            await reply(`🔊 ${e?.message || 'Sticker sound failed.'}`);
        }
    },
};
