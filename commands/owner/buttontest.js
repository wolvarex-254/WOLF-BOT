import { generateWAMessageFromContent } from 'wolfsocket';

// ?buttontest — Casper exact A/D/E variants, DO NOT CHANGE FIELDS.
// Context: buttons clickable in DM + by other group members, NOT fromMe
// in group (Briton, normal WhatsApp Messenger). Casper (WhatsApp Business,
// different bot number) all worked. This sends the exact shapes from the
// bot number so Briton can tap fromMe in the group and see which, if any,
// arrive. Tap replies are wired in index.js (buttontest_* ids, any shape).

const bizNode = () => ({
    tag: 'biz',
    attrs: {},
    content: [{
        tag: 'interactive',
        attrs: { type: 'native_flow', v: '1' },
        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
    }],
});

const quickReply = (display_text, id) => ({
    name: 'quick_reply',
    buttonParamsJson: JSON.stringify({ display_text, id }),
});

const variants = [
    {
        label: 'A',
        quoted: true,
        content: {
            interactiveMessage: {
                body: { text: 'Button test A' },
                footer: { text: 'XCASPER SPACE' },
                nativeFlowMessage: {
                    buttons: [
                        quickReply('✅ Yes tap works', 'buttontest_a_yes'),
                        quickReply('❌ No', 'buttontest_a_no'),
                        {
                            name: 'cta_url',
                            buttonParamsJson: JSON.stringify({
                                display_text: '🌐 Open XCASPER',
                                url: 'https://xcasper.tech',
                                merchant_url: 'https://xcasper.tech',
                            }),
                        },
                    ],
                    messageParamsJson: '',
                },
            },
        },
    },
    {
        label: 'D',
        quoted: true,
        content: {
            interactiveMessage: {
                body: { text: 'Button test D' },
                footer: { text: 'XCASPER SPACE' },
                nativeFlowMessage: {
                    buttons: [
                        quickReply('✅ Yes tap works', 'buttontest_d_yes'),
                        quickReply('❌ No', 'buttontest_d_no'),
                    ],
                    messageVersion: 1,
                },
            },
        },
    },
    {
        label: 'E',
        quoted: false,
        content: {
            interactiveMessage: {
                header: { title: '', subtitle: '', hasMediaAttachment: false },
                body: { text: 'Button test E' },
                footer: { text: 'XCASPER SPACE' },
                nativeFlowMessage: {
                    buttons: [
                        quickReply('✅ Yes tap works', 'buttontest_e_yes'),
                        quickReply('❌ No', 'buttontest_e_no'),
                    ],
                    messageParamsJson: '',
                },
            },
        },
    },
];

export default {
    name: 'buttontest',
    aliases: [],
    category: 'owner',
    desc: 'Send Casper exact button test variants A, D, E',
    ownerOnly: true,

    async execute(sock, msg) {
        const chatJid = msg.key.remoteJid;
        if (!chatJid) return;

        for (const variant of variants) {
            try {
                const waMsg = generateWAMessageFromContent(chatJid, variant.content, {
                    userJid: sock.user?.id,
                    ...(variant.quoted ? { quoted: msg } : {}),
                });
                await sock.relayMessage(chatJid, waMsg.message, {
                    messageId: waMsg.key.id,
                    additionalNodes: [bizNode()],
                });
                console.log(`[ButtonTest] variant ${variant.label} sent to ${chatJid}`);
            } catch (e) {
                console.error(`[ButtonTest] variant ${variant.label} failed:`, e?.message || e);
                await sock.sendMessage(chatJid, {
                    text: `❌ Button test ${variant.label} failed to send: ${e?.message || e}`,
                }, { quoted: msg });
            }
            await new Promise(r => setTimeout(r, 800));
        }
    },
};
