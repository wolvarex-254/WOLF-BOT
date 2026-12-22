// Sticker-with-sound pending state + audio preparation.
// ?stickersound quoting a sticker -> send audio within 60s, or
// quoting audio -> send a sticker. wolfsocket sendMessage
// { sticker, sound } requires real WebP + Ogg Opus/M4A sound,
// at most 1 MB and 30 seconds (enforced again library-side).
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';
import FFMPEG from './ffmpegPath.js';

const execAsync = promisify(execFile);
const pending = new Map();
const TTL_MS = 60_000;
export const MAX_SOUND_BYTES = 1_000_000;
export const MAX_SOUND_SECONDS = 30;

const keyOf = (chatJid, senderJid) => `${chatJid}:${senderJid}`;

// entry: { need: 'audio'|'sticker', stickerBuffer?, isAnimated?, audioBuffer? }
export function setPendingStickerSound(chatJid, senderJid, entry) {
    const key = keyOf(chatJid, senderJid);
    const old = pending.get(key);
    if (old?.timer) clearTimeout(old.timer);
    const timer = setTimeout(() => pending.delete(key), TTL_MS);
    timer.unref?.();
    pending.set(key, { ...entry, timer, at: Date.now() });
}

// Only consumes when the incoming media matches what is needed,
// so an unrelated sticker/audio does not eat the pending flow.
export function takePendingStickerSound(chatJid, senderJid, need) {
    const key = keyOf(chatJid, senderJid);
    const entry = pending.get(key);
    if (!entry || entry.need !== need) return null;
    pending.delete(key);
    if (entry.timer) clearTimeout(entry.timer);
    if (Date.now() - entry.at > TTL_MS) return null;
    return entry;
}

export function isWebP(buffer) {
    return buffer?.length > 12
        && buffer.toString('ascii', 0, 4) === 'RIFF'
        && buffer.toString('ascii', 8, 12) === 'WEBP';
}

function isOggOpus(buffer) {
    return buffer?.length > 36
        && buffer.toString('ascii', 0, 4) === 'OggS'
        && buffer.includes(Buffer.from('OpusHead'));
}

function isM4a(buffer) {
    return buffer?.length > 12 && buffer.toString('ascii', 4, 8) === 'ftyp';
}

// Returns a sound buffer wolfsocket accepts: compliant Ogg Opus/M4A
// passes through; anything else (mp3, long voice note, oversize) is
// converted to Ogg Opus, trimmed to 30s, via ffmpeg.
export async function prepareStickerSound(buffer, seconds) {
    if (!buffer?.length) throw new Error('Audio download was empty.');
    const compliant = (isOggOpus(buffer) || isM4a(buffer))
        && buffer.length <= MAX_SOUND_BYTES
        && seconds > 0 && seconds <= MAX_SOUND_SECONDS;
    if (compliant) return buffer;

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wolf-stickersound-'));
    const inPath = path.join(dir, 'in');
    const outPath = path.join(dir, 'out.ogg');
    try {
        fs.writeFileSync(inPath, buffer);
        await execAsync(FFMPEG, [
            '-y', '-i', inPath,
            '-t', String(MAX_SOUND_SECONDS),
            '-vn', '-c:a', 'libopus', '-b:a', '48k', '-ac', '1', '-ar', '48000',
            '-f', 'ogg', outPath,
        ], { timeout: 60_000, windowsHide: true });
        const out = fs.readFileSync(outPath);
        if (!out.length) throw new Error('Audio conversion produced nothing.');
        if (out.length > MAX_SOUND_BYTES) {
            throw new Error('Sound is still over 1 MB after conversion. Use a shorter clip.');
        }
        return out;
    } catch (e) {
        if (/over 1 MB|empty/.test(e?.message || '')) throw e;
        throw new Error('Could not convert that audio. Send a voice note or audio file up to 30 seconds.');
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}
