import { downloadMediaMessage, normalizeMessageContent } from 'wolfsocket';
import { getFooter } from './menuHelper.js';
import FFMPEG from './ffmpegPath.js';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

// Shared helpers for ?callplay / ?vidcall / ?answerplay (wolfcall).
// Calls are sensitive: owner + sudo only, checked here (ownerOnly flag
// would exclude sudo). wolfcall is loaded lazily so the bot still boots
// where it / node-datachannel is not installed yet.

let _wolfcall = null;
export async function loadWolfcall() {
    if (!_wolfcall) _wolfcall = await import('wolfcall');
    return _wolfcall;
}

export function isAllowed(extra) {
    return extra?.isOwner?.() === true || extra?.isSudo?.() === true;
}

// Help in song/autoviewstatus style: usage lines + short desc, footer,
// no button. Same text for no-args and the howto arg.
export async function sendHelp(sock, m, title, lines) {
    const jid = m.key.remoteJid;
    const footer = getFooter(m.key.participant || jid);
    const icon = title === 'VIDCALL' ? '📹' : '📞';
    const text =
        `╭─⌈ ${icon} *${title}* ⌋\n│\n` +
        lines +
        `│\n╰⊷ ${footer}`;
    await sock.sendMessage(jid, { text }, { quoted: m });
}

export function quotedMedia(m, kind) {
    const ctx = m.message?.extendedTextMessage?.contextInfo;
    if (!ctx?.quotedMessage) return null;
    const quoted = normalizeMessageContent(ctx.quotedMessage) || ctx.quotedMessage;
    const media = kind === 'video' ? quoted?.videoMessage : quoted?.audioMessage;
    if (!media) return null;
    return {
        media,
        ctx,
        msg: {
            key: {
                remoteJid: m.key.remoteJid,
                id: ctx.stanzaId || m.key.id,
                participant: ctx.participant,
                fromMe: false,
            },
            message: ctx.quotedMessage,
        },
    };
}

// Download quoted media to a temp file (wolfcall wants path/URL/stream).
// Caller deletes via cleanup().
export async function downloadToTemp(sock, quoted, ext) {
    const buffer = await downloadMediaMessage(quoted.msg, 'buffer', {}, {
        reuploadRequest: sock.updateMediaMessage,
    });
    if (!buffer?.length) throw new Error('Download was empty.');
    const file = path.join(os.tmpdir(), `wolfcall-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`);
    fs.writeFileSync(file, buffer);
    return { file, cleanup: () => fs.promises.unlink(file).catch(() => {}) };
}

// Target: @mention > phone number arg > sender (group) / DM partner.
export function resolveTarget(sock, m, args) {
    const ctx = m.message?.extendedTextMessage?.contextInfo;
    const mentioned = ctx?.mentionedJid?.[0];
    if (mentioned) return { target: mentioned, rest: args };
    const numIdx = args.findIndex(a => /^\+?[\d][\d\s().-]{6,}$/.test(a) && a.replace(/\D/g, '').length >= 9);
    if (numIdx >= 0) {
        return { target: args[numIdx], rest: args.filter((_, i) => i !== numIdx) };
    }
    if (m.key.remoteJid?.endsWith('@g.us')) {
        return { target: m.key.participant || sock.user?.id, rest: args };
    }
    return { target: m.key.remoteJid, rest: args };
}

// The bot socket logger is ultra-silent, and wolfcall forwards every
// engine log + call-handling error through sock.logger — so a relay/ICE
// or decrypt failure inside the engine was invisible (ringing -> ended,
// no reason). Bridge call-related logger lines to console once per sock.
const _bridgedSocks = new WeakSet();
export function bridgeCallLogger(sock) {
    if (!sock?.logger || _bridgedSocks.has(sock)) return;
    _bridgedSocks.add(sock);
    for (const level of ['error', 'warn', 'info', 'debug']) {
        const original = sock.logger[level]?.bind(sock.logger);
        if (!original) continue;
        sock.logger[level] = (...args) => {
            try {
                const text = args.map(a => {
                    if (typeof a === 'string') return a;
                    if (a?.err) return `${a.err?.message || a.err}`;
                    try { return JSON.stringify(a); } catch { return String(a); }
                }).join(' ');
                if (/call|voip|relay|ice|engine|media/i.test(text)) {
                    console.log(`[WolfCall:${level}] ${text.slice(0, 500)}`);
                }
            } catch {}
            return original(...args);
        };
    }
}

// One status message per call, edited in place: ringing -> connected ->
// ended. Edits queue serially so a fast connect can't race the ringing
// send. If an edit fails (old message, edit window), fall back to a
// fresh message so the user still sees the final state.
export function createCallStatus(sock, m) {
    const jid = m.key.remoteJid;
    let key = null;
    let chain = Promise.resolve();
    const update = text => {
        chain = chain.then(async () => {
            if (!key) {
                const sent = await sock.sendMessage(jid, { text }, { quoted: m });
                key = sent?.key || null;
                return;
            }
            try {
                await sock.sendMessage(jid, { text, edit: key });
            } catch {
                const sent = await sock.sendMessage(jid, { text }, { quoted: m }).catch(() => null);
                if (sent?.key) key = sent.key;
            }
        }).catch(() => {});
        return chain;
    };
    return { update };
}

function fmtDuration(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
}

// Engine endReason is an object ({by:'peer'|'media'|'local'|...}), not a
// string. Map to clean user text — never raw JSON / [object Object].
export function endedText(label, reason, connectedAt) {
    const by = typeof reason === 'string' ? reason : reason?.by;
    const dur = connectedAt ? ` · ${fmtDuration(Date.now() - connectedAt)}` : '';
    if (!connectedAt && by === 'peer') return `📞 ${label} ended — no answer.`;
    if (by === 'media') return `📞 ${label} ended — playback finished${dur}.`;
    if (by === 'timeout') return `📞 ${label} ended — timed out${dur}.`;
    return `📞 ${label} ended${dur}.`;
}

export function watchCall(sock, m, call, label, cleanup) {
    bridgeCallLogger(sock);
    const status = createCallStatus(sock, m);
    let connectedAt = null;
    let stateHooked = false;
    const hookState = () => {
        if (stateHooked || !call.call?.on) return;
        stateHooked = true;
        call.call.on('stateChange', (o, n) => console.log(`[CallPlay] ${label} state ${o?.status} -> ${n?.status}`));
    };
    call.on('ringing', () => { hookState(); console.log(`[CallPlay] ${label} ringing`); status.update(`📞 ${label} ringing…`); });
    call.on('connected', () => {
        connectedAt = Date.now();
        console.log(`[CallPlay] ${label} connected`);
        // wolfcall starts the player right after emitting connected
        setTimeout(() => {
            console.log(`[CallPlay] ${label} player present:`, !!call.player);
            call.player?.on?.('error', e => console.log(`[CallPlay] ${label} player error:`, e?.message || e));
            call.player?.on?.('stateChange', (o, n) => console.log(`[CallPlay] ${label} player ${o?.status} -> ${n?.status}`));
        }, 500);
        status.update(`📞 ${label} connected — playing.`);
    });
    call.on('ended', reason => {
        hookState();
        const reasonText = reason ? (typeof reason === 'string' ? reason : JSON.stringify(reason)) : '';
        console.log(`[CallPlay] ${label} ended ${reasonText}`);
        status.update(endedText(label, reason, connectedAt));
        cleanup?.();
    });
    call.on('error', err => { console.log(`[CallPlay] ${label} error:`, err?.message || err); status.update(`📞 ${label} failed: ${err?.message || err}`); cleanup?.(); });
}

// --- Set-media storage (?callplay set / ?vidcall set) ---
// Media file on disk under data/callmedia/ (songs/clips too big for
// base64 in config DB); metadata in config DB, key callplay_media:
// { userKey: { audio: {file|url, bytes, ext, setAt}, video: {...} } }
import db from './database.js';
import { fileURLToPath } from 'url';

const MEDIA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'callmedia');
const MEDIA_KEY = 'callplay_media';

export function callUserKey(msg) {
    if (msg?.key?.fromMe) return 'bot-self';
    const sender = msg?.key?.participant || msg?.key?.remoteJid || '';
    return String(sender).split('@')[0].split(':')[0];
}

function loadMediaMeta() {
    const stored = db.getConfigSync(MEDIA_KEY, null);
    return (stored && typeof stored === 'object') ? stored : {};
}

export function getCallMedia(userKey, kind) {
    const entry = loadMediaMeta()?.[userKey]?.[kind];
    if (!entry) return null;
    if (entry.url) return entry;
    if (entry.file && fs.existsSync(entry.file)) return entry;
    return null;
}

// Normalize set audio to WAV s16le 16kHz mono at set-time: validates the
// download actually decodes (mp3 bytes named .ogg etc.) and hands wolfcall
// exactly its call format, so no decode surprise mid-call.
export function normalizeAudio(buffer) {
    return new Promise((resolve, reject) => {
        const ff = spawn(FFMPEG, ['-hide_banner','-loglevel','error','-i','pipe:0','-f','wav','-acodec','pcm_s16le','-ar','16000','-ac','1','pipe:1'], { stdio: ['pipe','pipe','pipe'] });
        const out = []; let err = '';
        ff.stdout.on('data', c => out.push(c));
        ff.stderr.on('data', c => err += c);
        ff.once('error', reject);
        ff.once('close', code => {
            const buf = Buffer.concat(out);
            if (code === 0 && buf.length > 44) resolve(buf);
            else reject(new Error('Audio could not be decoded' + (err ? ': ' + err.trim().split(String.fromCharCode(10)).pop() : '')));
        });
        ff.stdin.on('error', () => {});
        ff.stdin.end(buffer);
    });
}

export function setCallMediaFile(userKey, kind, buffer, ext) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const safeKey = userKey.replace(/[^\w-]/g, '_');
    const file = path.join(MEDIA_DIR, `${safeKey}-${kind}.${ext}`);
    fs.writeFileSync(file, buffer);
    const data = loadMediaMeta();
    if (!data[userKey]) data[userKey] = {};
    data[userKey][kind] = { file, bytes: buffer.length, ext, setAt: Date.now() };
    db.setConfigSync(MEDIA_KEY, data);
    return data[userKey][kind];
}

export function setCallMediaUrl(userKey, kind, url) {
    const data = loadMediaMeta();
    if (!data[userKey]) data[userKey] = {};
    data[userKey][kind] = { url, setAt: Date.now() };
    db.setConfigSync(MEDIA_KEY, data);
    return data[userKey][kind];
}

export function clearCallMedia(userKey, kind) {
    const data = loadMediaMeta();
    const entry = data?.[userKey]?.[kind];
    if (!entry) return false;
    if (entry.file) fs.promises.unlink(entry.file).catch(() => {});
    delete data[userKey][kind];
    db.setConfigSync(MEDIA_KEY, data);
    return true;
}

export async function downloadQuotedBuffer(sock, quoted) {
    const buffer = await downloadMediaMessage(quoted.msg, 'buffer', {}, {
        reuploadRequest: sock.updateMediaMessage,
    });
    if (!buffer?.length) throw new Error('Download was empty.');
    return buffer;
}

// contextInfo rides on whichever message type carries the command text
// (extendedText normally; captions too) — search all of them so reply /
// mention detection works regardless.
export function messageContext(m) {
    for (const part of Object.values(m.message || {})) {
        if (part?.contextInfo) return part.contextInfo;
    }
    return null;
}

// Sender of the quoted message, or null when not replying. In DM the
// participant is often absent — the chat partner is the sender. Alt
// fields carry the phone JID when participant is a LID.
export function quotedSender(m) {
    const ctx = messageContext(m);
    if (!ctx?.quotedMessage) return null;
    const sender = ctx.participantAlt || ctx.participant
        || (!m.key.remoteJid?.endsWith('@g.us') ? (m.key.remoteJidAlt || m.key.remoteJid) : null);
    return sender || null;
}

// LID -> phone JID for calling when a mapping is known (cache, bot
// resolver, signal repository). Falls back to the LID itself, which
// wolfcall also accepts as a target.
export async function resolveCallableJid(sock, target) {
    if (typeof target !== 'string' || !target.endsWith('@lid')) return target;
    const raw = target.split('@')[0].split(':')[0];
    const toPnJid = v => {
        if (typeof v !== 'string' || v.includes('@lid')) return null;
        const digits = v.split('@')[0].split(':')[0].replace(/\D/g, '');
        return /^\d{7,15}$/.test(digits) ? `${digits}@s.whatsapp.net` : null;
    };
    let pn = toPnJid(globalThis.lidPhoneCache?.get(raw)) || toPnJid(globalThis.lidPhoneCache?.get(target));
    if (!pn) { try { pn = toPnJid(await globalThis.resolvePhoneFromLidAsync?.(target)); } catch {} }
    if (!pn) {
        for (const lid of new Set([target, `${raw}@lid`, `${raw}:0@lid`])) {
            try { pn = toPnJid(await sock?.signalRepository?.lidMapping?.getPNForLID?.(lid)); } catch {}
            if (pn) break;
        }
    }
    return pn || target;
}

// Explicit target: @mention or phone number arg. Mention token is
// dropped from rest so it can't be mistaken for a number/URL later.
// If mentionedJid is missing (some clients), an @<digits> arg still
// parses as the number.
export function resolveExplicitTarget(m, args) {
    const mentioned = messageContext(m)?.mentionedJid?.[0];
    if (mentioned) return { target: mentioned, rest: args.filter(a => !a.startsWith('@')) };
    const numIdx = args.findIndex(a => /^@?\+?[\d][\d\s().-]{6,}$/.test(a) && a.replace(/\D/g, '').length >= 9);
    if (numIdx >= 0) return { target: args[numIdx].replace(/^@/, ''), rest: args.filter((_, i) => i !== numIdx) };
    return { target: null, rest: args };
}

function fmtBytes(n) {
    if (!n) return '';
    return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
}

// Shared set/call flow for callplay (audio) + vidcall (video).
export async function runCallMediaCommand(sock, m, args, prefix, extra, cfg) {
    const jid = m.key.remoteJid;
    const reply = text => sock.sendMessage(jid, { text }, { quoted: m });
    const raw = args.join(' ').trim();
    const first = (args[0] || '').toLowerCase();
    const icon = cfg.kind === 'video' ? '📹' : '📞';
    const mediaWord = cfg.kind === 'video' ? 'video' : 'audio';

    // Plain command = help, unless replying to someone — then it calls
    // the quoted sender with the set media.
    if (/^(howto|help)$/i.test(raw) || (!raw && !quotedSender(m))) {
        await sendHelp(sock, m, cfg.title, cfg.helpLines(prefix));
        return;
    }
    if (!isAllowed(extra)) return reply(`${icon} Owner/sudo only.`);
    const userKey = callUserKey(m);

    if (first === 'set') {
        const url = args.find(a => /^https?:\/\//i.test(a));
        if (url) {
            setCallMediaUrl(userKey, cfg.kind, url);
            return reply(`${icon} ${cfg.label} ${mediaWord} set from link. Call with ${prefix}${cfg.name} <number>`);
        }
        const quoted = quotedMedia(m, cfg.kind);
        if (!quoted) return reply(`${icon} Reply to ${mediaWord === 'audio' ? 'an audio/voice note' : 'a video'} with ${prefix}${cfg.name} set`);
        try {
            let buffer = await downloadQuotedBuffer(sock, quoted);
            let ext = cfg.ext;
            if (cfg.kind === 'audio') { buffer = await normalizeAudio(buffer); ext = 'wav'; }
            const entry = setCallMediaFile(userKey, cfg.kind, buffer, ext);
            return reply(`${icon} ${cfg.label} ${mediaWord} set (${fmtBytes(entry.bytes)}). Call with ${prefix}${cfg.name} <number>`);
        } catch (e) {
            return reply(`${icon} Set failed: ${e?.message || e}`);
        }
    }
    if (first === 'unset' || first === 'clear') {
        const done = clearCallMedia(userKey, cfg.kind);
        return reply(done ? `${icon} ${cfg.label} ${mediaWord} cleared.` : `${icon} No ${mediaWord} set.`);
    }
    if (first === 'status') {
        const entry = getCallMedia(userKey, cfg.kind);
        if (!entry) return reply(`${icon} No ${mediaWord} set. Reply to ${mediaWord} with ${prefix}${cfg.name} set`);
        const when = entry.setAt ? new Date(entry.setAt).toLocaleString('en-GB', { timeZone: 'Africa/Nairobi' }) : '';
        const what = entry.url ? 'link' : fmtBytes(entry.bytes);
        return reply(`${icon} ${cfg.label} ${mediaWord} set (${what}${when ? `, ${when}` : ''}).`);
    }

    // @mention / number wins; otherwise replying calls the quoted sender.
    const explicit = resolveExplicitTarget(m, args);
    const rest = explicit.rest;
    const target = explicit.target || quotedSender(m);
    const directUrl = rest.find(a => /^https?:\/\//i.test(a));
    if (!target) {
        await sendHelp(sock, m, cfg.title, cfg.helpLines(prefix));
        return;
    }
    let source = directUrl;
    if (!source) {
        const entry = getCallMedia(userKey, cfg.kind);
        if (!entry) return reply(`${icon} No ${mediaWord} set yet. Reply to ${mediaWord} with ${prefix}${cfg.name} set first.`);
        source = entry.url || entry.file;
    }
    try {
        const callTarget = await resolveCallableJid(sock, target);
        console.log(`[CallPlay] ${cfg.label} -> ${callTarget} source=${source} ffmpeg=${FFMPEG}`);
        const wolfcall = await loadWolfcall();
        bridgeCallLogger(sock);
        wolfcall.getCallManager(sock).on('error', err => console.log(`[WolfCall] manager error: ${err?.message || err}`));
        // durationMs matches the rig-proven test-call.mjs invocation.
        const call = cfg.kind === 'video'
            ? wolfcall.initiateVideoCall(sock, callTarget, { videoSource: source, durationMs: 240_000 })
            : wolfcall.initiateCall(sock, callTarget, { audioSource: source, durationMs: 240_000 });
        watchCall(sock, m, call, cfg.label, null);
    } catch (e) {
        await reply(`${icon} ${cfg.label} failed: ${e?.message || e}`);
    }
}
