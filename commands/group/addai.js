import { getFooter } from '../../lib/menuHelper.js';

const META_AI_BOT_JID = '867051314767696@bot';

function numberOf(jid) {
    return String(jid || '').split(':')[0].split('@')[0];
}

function isAdminParticipant(participant) {
    return participant?.admin === 'admin' || participant?.admin === 'superadmin';
}

const addaiCommand = {
    name: 'addai',
    aliases: ['addmeta', 'metaai'],
    category: 'group',
    desc: 'Add Meta AI to the group. Use .addai remove to remove it.',
    usage: '.addai | .addai remove',
    groupOnly: true,
    adminOnly: true,

    async execute(sock, msg, args, PREFIX, extra) {
        const chatJid = msg.key.remoteJid;
        const reply = text => sock.sendMessage(chatJid, { text }, { quoted: msg });
        const prefix = PREFIX || extra?.prefix || '.';
        const remove = String(args[0] || '').toLowerCase() === 'remove';

        if (!chatJid?.endsWith('@g.us')) {
            await reply('This command only works in groups.');
            return;
        }

        let metadata;
        try {
            metadata = await sock.groupMetadata(chatJid);
        } catch {
            await reply('Unable to fetch group information.');
            return;
        }

        const senderJid = msg.key.participant || chatJid;
        const senderNumber = numberOf(senderJid);
        const participants = metadata.participants || [];
        const senderParticipant = participants.find(p =>
            numberOf(p.id) === senderNumber || numberOf(p.lid) === senderNumber || numberOf(p.jid) === senderNumber
        );
        const isUserAdmin = isAdminParticipant(senderParticipant);
        const isOwner = extra?.isOwner?.() === true;
        const isSudo = extra?.isSudo?.() === true;
        if (!isUserAdmin && !isOwner && !isSudo) {
            await reply('Only group admins can add or remove Meta AI.');
            return;
        }

        const botNumbers = new Set([numberOf(sock.user?.id), numberOf(sock.user?.lid)].filter(Boolean));
        const botParticipant = participants.find(p =>
            botNumbers.has(numberOf(p.id)) || botNumbers.has(numberOf(p.lid)) || botNumbers.has(numberOf(p.jid))
        );
        if (!isAdminParticipant(botParticipant)) {
            await reply('I must be a group admin to add or remove Meta AI. Promote me first, then try again.');
            return;
        }

        try {
            let status;
            let added = false;
            let alreadyMember = false;
            let removed = false;

            if (remove) {
                if (typeof sock.removeMetaAIFromGroup === 'function') {
                    const result = await sock.removeMetaAIFromGroup(chatJid);
                    status = String(result?.status || '');
                    removed = result?.removed === true || status === '200';
                } else {
                    const result = await sock.groupParticipantsUpdate(chatJid, [META_AI_BOT_JID], 'remove');
                    status = String(result?.[0]?.status || '');
                    removed = status === '200' || status === '';
                }
            } else if (typeof sock.addMetaAIToGroup === 'function') {
                const result = await sock.addMetaAIToGroup(chatJid);
                status = String(result?.status || '');
                added = result?.added === true || status === '200';
                alreadyMember = result?.alreadyMember === true || status === '409';
            } else {
                const result = await sock.groupParticipantsUpdate(chatJid, [META_AI_BOT_JID], 'add');
                status = String(result?.[0]?.status || '');
                added = status === '200' || status === '';
                alreadyMember = status === '409';
            }

            const footer = getFooter(msg.key.participant || chatJid);
            if (!remove && alreadyMember) {
                await reply(`✅ Meta AI is already in this group.\n\n╰⊷ ${footer}`);
                return;
            }
            if (!remove && added) {
                await reply(`✅ Meta AI added to the group! Mention @Meta AI to chat with it.\n\n╰⊷ ${footer}`);
                return;
            }
            if (remove && removed) {
                await reply(`✅ Meta AI removed from the group.\n\n╰⊷ ${footer}`);
                return;
            }

            const reason = {
                '401': 'I am not a group admin',
                '403': 'privacy settings or group settings block it (check approve-members is off)',
                '408': 'the invite timed out or was not accepted',
                '409': remove ? 'Meta AI is not in this group' : 'Meta AI is already in this group',
                '500': 'WhatsApp server error, try again',
            }[status] || 'WhatsApp refused it';
            await reply(`❌ Could not ${remove ? 'remove' : 'add'} Meta AI: ${reason} (status ${status || 'unknown'}).\n\nUsage: ${prefix}addai | ${prefix}addai remove`);
        } catch (error) {
            console.error('[ADDAI]', error);
            await reply(`❌ Failed to ${remove ? 'remove' : 'add'} Meta AI: ${error?.message || error}`);
        }
    },
};

export default addaiCommand;
