import { runCallMediaCommand } from '../../lib/wolfCallCommands.js';

// ?callplay — set audio once, then call numbers playing it.
// Reply to audio: ?callplay set | ?callplay 0712345678 | plain = help.
// Owner + sudo only.

export default {
    name: 'callplay',
    aliases: ['songcall'],
    category: 'owner',
    desc: 'Call and play set audio (owner/sudo). Reply to audio: ?callplay set',
    usage: '?callplay set (reply to audio) then ?callplay <number>',

    async execute(sock, m, args, PREFIX, extra) {
        const prefix = PREFIX || extra?.prefix || '.';
        await runCallMediaCommand(sock, m, args, prefix, extra, {
            name: 'callplay',
            title: 'CALLPLAY',
            label: 'Callplay',
            kind: 'audio',
            ext: 'ogg',
            helpLines: p =>
                `├─⊷ *Reply to audio: ${p}callplay set*\n` +
                `│  └⊷ e.g. reply to a song, sets it\n` +
                `├─⊷ *${p}callplay 0712345678*\n` +
                `│  └⊷ Call number, play set audio\n` +
                `├─⊷ *${p}callplay @user*\n` +
                `│  └⊷ Call them, play set audio\n` +
                `├─⊷ *Reply to their text: ${p}callplay*\n` +
                `│  └⊷ Calls sender, play set audio\n` +
                `├─⊷ *${p}callplay status* · *unset*\n` +
                `│  └⊷ Check / clear set audio\n`,
        });
    },
};
