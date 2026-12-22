import { runCallMediaCommand } from '../../lib/wolfCallCommands.js';

// ?vidcall — set a clip once, then video-call numbers playing it.
// Named vidcall because ?videocall is the call-link command.
// Reply to video: ?vidcall set | ?vidcall 0712345678 | plain = help.
// Owner + sudo only.

export default {
    name: 'vidcall',
    aliases: ['videocallplay'],
    category: 'owner',
    desc: 'Video call and play set clip (owner/sudo). Reply to video: ?vidcall set',
    usage: '?vidcall set (reply to video) then ?vidcall <number>',

    async execute(sock, m, args, PREFIX, extra) {
        const prefix = PREFIX || extra?.prefix || '.';
        await runCallMediaCommand(sock, m, args, prefix, extra, {
            name: 'vidcall',
            title: 'VIDCALL',
            label: 'Vidcall',
            kind: 'video',
            ext: 'mp4',
            helpLines: p =>
                `├─⊷ *Reply to video: ${p}vidcall set*\n` +
                `│  └⊷ e.g. reply to a clip, sets it\n` +
                `├─⊷ *${p}vidcall 0712345678*\n` +
                `│  └⊷ Video-call number, play set clip\n` +
                `├─⊷ *${p}vidcall @user*\n` +
                `│  └⊷ Video-call them, play set clip\n` +
                `├─⊷ *Reply to their text: ${p}vidcall*\n` +
                `│  └⊷ Video-calls sender, play set clip\n` +
                `├─⊷ *${p}vidcall status* · *unset*\n` +
                `│  └⊷ Check / clear set clip\n`,
        });
    },
};
