import {
    loadWolfcall, isAllowed, sendHelp, quotedMedia, downloadToTemp,
    createCallStatus, endedText,
} from '../../lib/wolfCallCommands.js';

// ?answerplay — arm wolfcall answerAndPlay for the next incoming call.
// Reply to audio (voice) or video (video call). One call only, 5 min
// timeout. ?answerplay off cancels. Owner + sudo only.
// Note: if ?anticall decline is ON it may reject the call first.

let armed = null; // { handle, cleanup, chatJid }

export default {
    name: 'answerplay',
    aliases: ['answercall'],
    category: 'owner',
    desc: 'Answer next incoming call playing media (owner/sudo)',
    usage: '?answerplay (reply to audio/video) | ?answerplay off',

    async execute(sock, m, args, PREFIX, extra) {
        const jid = m.key.remoteJid;
        const reply = text => sock.sendMessage(jid, { text }, { quoted: m });
        const prefix = PREFIX || extra?.prefix || '.';
        const raw = args.join(' ').trim();

        const helpLines =
            `├─⊷ *Reply to audio/video: ${prefix}answerplay*\n` +
            `│  └⊷ Next call auto-answers playing it\n` +
            `├─⊷ *${prefix}answerplay off*\n` +
            `│  └⊷ Cancel (waits 5 min, one call)\n`;
        if (/^(howto|help)$/i.test(raw)) {
            await sendHelp(sock, m, 'ANSWERPLAY', helpLines);
            return;
        }
        if (!isAllowed(extra)) return reply('📞 Owner/sudo only.');

        if (/^off$/i.test(raw)) {
            if (!armed) return reply('📞 Answerplay is not armed.');
            armed.handle.cancel?.();
            armed.cleanup?.();
            armed = null;
            return reply('📞 Answerplay cancelled.');
        }

        const quotedVideo = quotedMedia(m, 'video');
        const quotedAudio = quotedVideo ? null : quotedMedia(m, 'audio');
        const quoted = quotedVideo || quotedAudio;
        if (!quoted) {
            await sendHelp(sock, m, 'ANSWERPLAY', helpLines);
            return;
        }

        try {
            if (armed) { armed.handle.cancel?.(); armed.cleanup?.(); armed = null; }
            const dl = await downloadToTemp(sock, quoted, quotedVideo ? 'mp4' : 'ogg');
            const { answerAndPlay } = await loadWolfcall();
            const handle = answerAndPlay(sock, {
                ...(quotedVideo ? { videoSource: dl.file } : { audioSource: dl.file }),
                timeoutMs: 5 * 60_000,
            });
            armed = { handle, cleanup: dl.cleanup, chatJid: jid };
            // One status message, edited: armed -> incoming -> connected -> ended.
            const status = createCallStatus(sock, m);
            let connectedAt = null;
            handle.on('incoming', inc => status.update(`📞 Answerplay: incoming call from ${inc?.callerPn || inc?.caller || 'unknown'}…`));
            handle.on('connected', () => { connectedAt = Date.now(); status.update('📞 Answerplay connected — playing.'); });
            handle.on('ended', reason => {
                status.update(endedText('Answerplay', reason, connectedAt));
                dl.cleanup();
                if (armed?.handle === handle) armed = null;
            });
            handle.on('error', err => {
                status.update(`📞 Answerplay failed: ${err?.message || err}`);
                dl.cleanup();
                if (armed?.handle === handle) armed = null;
            });
            await status.update('📞 Answerplay armed — next incoming call within 5 minutes auto-answers.');
        } catch (e) {
            await reply(`📞 Answerplay failed: ${e?.message || e}`);
        }
    },
};
