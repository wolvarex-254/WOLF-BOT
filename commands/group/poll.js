import { getFooter } from '../../lib/menuHelper.js';
import { GROUP } from '../../lib/emojis.js';

// Try to load wolfbtns at import-time (same pattern as owner/mode.js
// and group/event.js). Falls back to plain text if unavailable.
let _wolfBtns = null;
try {
    _wolfBtns = await import('wolfbtns');
} catch {}

// .poll — create a WhatsApp poll (wolfsocket pollCreationMessage).
// Basic syntax unchanged: .poll Question | Option1 | Option2 [| multi]
// Extra trailing flag segments (any order, after the options):
//   multi          allow multiple choices
//   30m | 1h | 2d  timed poll, closes after that long (also: time 1h)
//   hide           hide voter names in results
//   addoption      let participants add their own options
//   quiz:<option>  quiz poll; <option> is the correct answer
//                  (exact option text, or its 1-based number: quiz:2)

const DURATION_RE = /^(?:time\s+|ends\s+)?(\d+)\s*(m|min|mins|h|hr|hrs|d|day|days)$/i;

function parseDurationSeconds(text) {
    const match = String(text || '').trim().match(DURATION_RE);
    if (!match) return null;
    const amount = parseInt(match[1], 10);
    if (!amount || amount <= 0) return null;
    const unit = match[2].toLowerCase();
    if (unit.startsWith('m')) return amount * 60;
    if (unit.startsWith('h')) return amount * 3600;
    return amount * 86400;
}

export default {
    name: 'poll',
    description: 'Create a poll in a WhatsApp group',
    category: 'group',
    aliases: ['createpoll', 'vote'],

    async execute(sock, m, args, PREFIX, extra) {
        const jid = m.key.remoteJid;
        const reply = (text) => sock.sendMessage(jid, { text }, { quoted: m });
        const prefix = PREFIX || extra?.prefix || '.';
        const raw = args.join(' ').trim();
        const footer = getFooter(m.key.participant || jid);

        // Full usage — behind the How To Use button (.poll howto).
        if (/^(howto|help)$/i.test(raw)) {
            await reply(
                `╭─⌈ ${GROUP.POLL} *CREATE POLL* ⌋\n│\n` +
                `├─⊷ *${prefix}poll Question | Option1 | Option2*\n` +
                `│  └⊷ e.g. ${prefix}poll Best pet? | Cat | Dog | Fish\n` +
                `├─⊷ *Add flags at the end, separated with |*\n` +
                `│  └⊷ *multi* — allow multiple choices\n` +
                `│  └⊷ *30m* / *1h* / *2d* — poll closes after that long\n` +
                `│  └⊷ *hide* — hide voter names\n` +
                `│  └⊷ *addoption* — members can add options\n` +
                `│  └⊷ *quiz:Cat* — quiz, Cat is the correct answer\n` +
                `│       (or by number: *quiz:2*)\n│\n` +
                `├─⊷ *Examples:*\n` +
                `│  └⊷ ${prefix}poll Best food? | Pizza | Pasta | Burger | multi\n` +
                `│  └⊷ ${prefix}poll Match winner? | Home | Away | 1h | hide\n` +
                `│  └⊷ ${prefix}poll Capital of Kenya? | Nairobi | Mombasa | quiz:Nairobi\n` +
                `│  └⊷ ${prefix}poll Lunch? | Rice | Ugali | addoption\n│\n` +
                `│  2 – 12 options, must be unique. Groups only.\n│\n` +
                `╰⊷ ${footer}`
            );
            return;
        }

        if (!raw) {
            const text =
                `╭─⌈ ${GROUP.POLL} *CREATE POLL* ⌋\n│\n` +
                `├─⊷ *${prefix}poll Best pet? | Cat | Dog*\n` +
                `├─⊷ How to use: *${prefix}poll howto*\n│\n` +
                `╰⊷ ${footer}`;
            // Same button shape as event/mode: wolfbtns
            // sendInteractiveMessage, quick_reply, NO quoted msg.
            // Own-number group tap is dead on normal WhatsApp Messenger
            // (others tap fine), so the howto line stays as fallback.
            let sent = false;
            if (_wolfBtns) {
                try {
                    await _wolfBtns.sendInteractiveMessage(sock, jid, {
                        text,
                        interactiveButtons: [{
                            name: 'quick_reply',
                            buttonParamsJson: JSON.stringify({
                                display_text: 'How To Use',
                                id: `${prefix}poll howto`,
                            }),
                        }],
                    });
                    sent = true;
                } catch (e) {
                    console.log('[Poll] Interactive buttons failed:', e?.message);
                }
            }
            if (!sent) {
                await reply(`${text}\n\nHow to use: *${prefix}poll howto*`);
            }
            return;
        }

        if (!jid.endsWith('@g.us')) {
            return reply(`${GROUP.ERROR} Polls can only be created in groups.`);
        }

        const parts = raw.split('|').map(s => s.trim()).filter(Boolean);

        // Peel trailing flag segments (multi / duration / hide /
        // addoption / quiz:<answer>) off the end, in any order.
        let multiChoice = false;
        let durationSeconds = null;
        let hideParticipantName = false;
        let allowAddOption = false;
        let quizAnswer = null;

        while (parts.length > 1) {
            const last = parts[parts.length - 1];
            const lower = last.toLowerCase();
            const duration = parseDurationSeconds(last);
            if (lower === 'multi') {
                multiChoice = true;
            } else if (lower === 'hide' || lower === 'hidevoters') {
                hideParticipantName = true;
            } else if (lower === 'addoption' || lower === 'add' || lower === 'allowadd') {
                allowAddOption = true;
            } else if (/^quiz\s*[:=]/i.test(last)) {
                quizAnswer = last.replace(/^quiz\s*[:=]\s*/i, '').trim();
                if (!quizAnswer) {
                    return reply(`${GROUP.ERROR} Quiz needs the correct answer, e.g. *quiz:Cat* or *quiz:1*.`);
                }
            } else if (duration !== null) {
                durationSeconds = duration;
            } else {
                break;
            }
            parts.pop();
        }

        if (parts.length < 3) {
            return reply(
                `${GROUP.ERROR} You need a question and at least 2 options.\n` +
                `Example: ${prefix}poll Best pet? | Cat | Dog\n` +
                `How to use: *${prefix}poll howto*`
            );
        }

        const question = parts[0];
        const options = parts.slice(1);

        if (options.length > 12) {
            return reply(`${GROUP.ERROR} Maximum 12 options allowed. You provided *${options.length}*.`);
        }

        const lowerOptions = options.map(o => o.toLowerCase());
        if (new Set(lowerOptions).size !== options.length) {
            return reply(`${GROUP.ERROR} Poll options must be unique. Please remove duplicate entries.`);
        }

        // Resolve quiz correct answer: exact option text
        // (case-insensitive) or 1-based option number.
        let correctAnswer;
        if (quizAnswer !== null) {
            if (/^\d+$/.test(quizAnswer)) {
                const index = parseInt(quizAnswer, 10) - 1;
                if (index < 0 || index >= options.length) {
                    return reply(`${GROUP.ERROR} Quiz answer number must be between 1 and ${options.length}.`);
                }
                correctAnswer = options[index];
            } else {
                correctAnswer = options.find(o => o.toLowerCase() === quizAnswer.toLowerCase());
                if (!correctAnswer) {
                    return reply(`${GROUP.ERROR} Quiz correct answer *${quizAnswer}* is not one of the options.`);
                }
            }
        }

        try {
            await sock.sendMessage(jid, {
                poll: {
                    name: question,
                    values: options,
                    selectableCount: correctAnswer ? 1 : (multiChoice ? 0 : 1),
                    // wolfsocket: pollType 1 = quiz; endTime is unix
                    // SECONDS (proto is ms, library converts).
                    ...(correctAnswer ? { pollType: 1, correctAnswer } : {}),
                    ...(durationSeconds ? { endTime: Math.floor(Date.now() / 1000) + durationSeconds } : {}),
                    ...(hideParticipantName ? { hideParticipantName: true } : {}),
                    ...(allowAddOption ? { allowAddOption: true } : {}),
                },
            });
            // Poll only — no confirmation reply.
        } catch (err) {
            console.error('[POLL] Error:', err.message);
            return reply(`${GROUP.ERROR} Failed to create poll.\n_${err.message || 'Unknown error'}_`);
        }
    },
};
