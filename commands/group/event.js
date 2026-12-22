import { getFooter } from '../../lib/menuHelper.js';
import { GROUP } from '../../lib/emojis.js';

// Try to load wolfbtns at import-time (same pattern as owner/mode.js).
// The library may not be installed in every deployment, so we catch the
// error and fall back to plain text.
let _wolfBtns = null;
try {
    _wolfBtns = await import('wolfbtns');
} catch {}

// .event — create a WhatsApp event (wolfsocket eventMessage).
// Group: admins/owner/sudo only (same gate as .addai). DM: open.
// Times are Africa/Nairobi (EAT, UTC+3, no DST).

function numberOf(jid) {
    return String(jid || '').split(':')[0].split('@')[0];
}

function isAdminParticipant(participant) {
    return participant?.admin === 'admin' || participant?.admin === 'superadmin';
}

const WEEKDAYS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };

// Build a Date for a wall-clock time in EAT.
function eatDate(year, month, day, hour, minute) {
    return new Date(Date.UTC(year, month - 1, day, hour - 3, minute));
}

function nowEatParts() {
    const now = new Date(Date.now() + 3 * 3600_000);
    return {
        year: now.getUTCFullYear(),
        month: now.getUTCMonth() + 1,
        day: now.getUTCDate(),
        weekday: now.getUTCDay(),
    };
}

// Parse a friendly date/time string. Returns Date or null.
// Supports: today/tomorrow [time], weekday [time], YYYY-MM-DD [time],
// DD/MM/YYYY [time], bare time (today, or tomorrow if already past).
// Time: 7pm, 7:30pm, 14:00, 2pm. Default time 12:00.
function parseWhen(text) {
    let s = ` ${String(text || '').trim().toLowerCase()} `;
    if (!s.trim()) return null;

    let hour = 12;
    let minute = 0;
    let hasTime = false;
    const timeMatch = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) || s.match(/\b(\d{1,2}):(\d{2})\b/);
    if (timeMatch) {
        hasTime = true;
        hour = parseInt(timeMatch[1], 10);
        minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
        const meridiem = timeMatch[3];
        if (meridiem === 'pm' && hour < 12) hour += 12;
        if (meridiem === 'am' && hour === 12) hour = 0;
        if (hour > 23 || minute > 59) return null;
        s = s.replace(timeMatch[0], ' ');
    }

    const today = nowEatParts();
    let { year, month, day } = today;
    let hasDate = false;

    const iso = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    const dmy = s.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
    if (iso) {
        hasDate = true;
        year = +iso[1]; month = +iso[2]; day = +iso[3];
        s = s.replace(iso[0], ' ');
    } else if (dmy) {
        hasDate = true;
        day = +dmy[1]; month = +dmy[2]; year = +dmy[3];
        s = s.replace(dmy[0], ' ');
    } else if (/\btomorrow\b/.test(s)) {
        hasDate = true;
        const d = new Date(Date.UTC(year, month - 1, day + 1));
        year = d.getUTCFullYear(); month = d.getUTCMonth() + 1; day = d.getUTCDate();
        s = s.replace(/\btomorrow\b/, ' ');
    } else if (/\btoday\b/.test(s)) {
        hasDate = true;
        s = s.replace(/\btoday\b/, ' ');
    } else {
        const wd = Object.keys(WEEKDAYS).find(w => new RegExp(`\\b${w}\\b`).test(s));
        if (wd) {
            hasDate = true;
            let add = (WEEKDAYS[wd] - today.weekday + 7) % 7;
            if (add === 0) add = 7; // next week if same weekday
            const d = new Date(Date.UTC(year, month - 1, day + add));
            year = d.getUTCFullYear(); month = d.getUTCMonth() + 1; day = d.getUTCDate();
            s = s.replace(new RegExp(`\\b${wd}\\b`), ' ');
        }
    }

    if (!hasDate && !hasTime) return null;
    // Leftover words mean this wasn't a clean date string.
    if (s.replace(/\b(at|on)\b/g, ' ').trim()) return null;

    let date = eatDate(year, month, day, hour, minute);
    if (!hasDate && date.getTime() <= Date.now()) {
        date = new Date(date.getTime() + 24 * 3600_000); // bare past time -> tomorrow
    }
    return date;
}

// Split "Name tomorrow 7pm" / "Name | tomorrow 7pm | desc" into parts.
function parseEventInput(raw) {
    const segments = raw.split('|').map(x => x.trim());
    let name = segments[0] || '';
    let whenText = segments[1] || '';
    const description = segments.slice(2).join(' | ').trim() || undefined;

    if (!whenText) {
        // Try trailing date/time words in the name segment.
        const words = name.split(/\s+/);
        for (let i = 1; i < words.length; i++) {
            const tail = words.slice(i).join(' ');
            if (parseWhen(tail)) {
                whenText = tail;
                name = words.slice(0, i).join(' ');
                break;
            }
        }
    }
    return { name: name.trim(), whenText, description };
}

function formatEat(date) {
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Nairobi',
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
        hour: 'numeric', minute: '2-digit', hour12: true,
    }).format(date);
}

const eventCommand = {
    name: 'event',
    aliases: ['events'],
    category: 'group',
    desc: 'Create a WhatsApp event. Group admins only in groups; open in DM.',
    usage: '.event <name> <when> | <description?>  e.g. .event Party tomorrow 7pm',
    groupOnly: false,
    adminOnly: false,

    async execute(sock, msg, args, PREFIX, extra) {
        const chatJid = msg.key.remoteJid;
        const reply = text => sock.sendMessage(chatJid, { text }, { quoted: msg });
        const prefix = PREFIX || extra?.prefix || '.';
        const raw = args.join(' ').trim();

        const footer = getFooter(msg.key.participant || chatJid);

        // Full usage — behind the How To Use button (.event howto).
        if (/^(howto|help)$/i.test(raw)) {
            await reply(
                `╭─⌈ ${GROUP.CALENDAR} *CREATE EVENT* ⌋\n│\n` +
                `├─⊷ *${prefix}event <name> <when>*\n│  └⊷ e.g. ${prefix}event Party tomorrow 7pm\n` +
                `├─⊷ *${prefix}event <name> <date> <time> | <description>*\n│  └⊷ e.g. ${prefix}event Meeting 2026-12-25 14:00 | Bring notes\n` +
                `├─⊷ *${prefix}event <name> | <when> | <description>*\n│  └⊷ e.g. ${prefix}event Game night | friday 8pm | At my place\n` +
                `│\n│  When: today/tomorrow/weekday, YYYY-MM-DD or DD/MM/YYYY,\n│  time like 7pm or 14:00 (EAT)\n│\n` +
                `╰⊷ ${footer}`
            );
            return;
        }

        if (!raw) {
            const text =
                `╭─⌈ ${GROUP.CALENDAR} *CREATE EVENT* ⌋\n│\n` +
                `├─⊷ *${prefix}event Party tomorrow 7pm*\n` +
                `├─⊷ How to use: *${prefix}event howto*\n│\n` +
                `╰⊷ ${footer}`;
            // Send exactly like owner/mode.js buttons (Briton confirmed
            // own-number taps work with that shape): wolfbtns
            // sendInteractiveMessage, quick_reply, NO quoted msg.
            // wolfsocket replyButtons + quoted rendered but Briton's own
            // tap produced no response (2026-12-22).
            let sent = false;
            if (_wolfBtns) {
                try {
                    await _wolfBtns.sendInteractiveMessage(sock, chatJid, {
                        text,
                        interactiveButtons: [{
                            name: 'quick_reply',
                            buttonParamsJson: JSON.stringify({
                                display_text: 'How To Use',
                                id: `${prefix}event howto`,
                            }),
                        }],
                    });
                    sent = true;
                } catch (e) {
                    console.log('[Event] Interactive buttons failed:', e?.message);
                }
            }
            if (!sent) {
                await reply(`${text}\n\nHow to use: *${prefix}event howto*`);
            }
            return;
        }

        // Group gate: admins/owner/sudo (same as .addai). DM: open.
        if (chatJid?.endsWith('@g.us')) {
            let metadata;
            try {
                metadata = await sock.groupMetadata(chatJid);
            } catch {
                await reply('Unable to fetch group information.');
                return;
            }
            const senderNumber = numberOf(msg.key.participant || chatJid);
            const participants = metadata.participants || [];
            const senderParticipant = participants.find(p =>
                numberOf(p.id) === senderNumber || numberOf(p.lid) === senderNumber || numberOf(p.jid) === senderNumber
            );
            const isOwner = extra?.isOwner?.() === true;
            const isSudo = extra?.isSudo?.() === true;
            if (!isAdminParticipant(senderParticipant) && !isOwner && !isSudo) {
                await reply('Only group admins can create events here.');
                return;
            }
        }

        const { name, whenText, description } = parseEventInput(raw);
        if (!name) {
            await reply(`❌ Give the event a name.\nExample: ${prefix}event Party tomorrow 7pm`);
            return;
        }
        const startDate = parseWhen(whenText);
        if (!startDate) {
            await reply(
                `❌ I couldn't read the date/time.\n` +
                `Try: ${prefix}event Party tomorrow 7pm\n` +
                `or: ${prefix}event Meeting 2026-12-25 14:00 | Bring notes`
            );
            return;
        }
        if (startDate.getTime() <= Date.now()) {
            await reply(`❌ That time is in the past (${formatEat(startDate)} EAT). Pick a future time.`);
            return;
        }

        try {
            await sock.sendMessage(chatJid, {
                event: {
                    name,
                    description,
                    startDate,
                    extraGuestsAllowed: true,
                },
            });
            // Event card only — no confirmation reply (Briton).
        } catch (error) {
            console.error('[EVENT]', error);
            await reply(`❌ Failed to create event: ${error?.message || error}`);
        }
    },
};

export default eventCommand;
