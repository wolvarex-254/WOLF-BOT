


















import os from "os";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execFile as _execFileCb } from "child_process";
import { promisify } from "util";
const _execFileAsync = promisify(_execFileCb);
import FFMPEG from '../../lib/ffmpegPath.js';
import { getCurrentMenuStyle } from "./menustyle.js";
import { setLastMenu, getAllFieldsStatus } from "../menus/menuToggles.js";
import { getBotName as _getBotName } from '../../lib/botname.js';
import { getPlatformInfo } from '../../lib/platformDetect.js';
import { getOwnerName as _menuGetOwnerName, getFooter, getBotMode } from '../../lib/menuHelper.js';
import { getTimezoneFromPhone } from '../../lib/phoneTimezone.js';
import { REPO_URL } from '../../lib/repoConfig.js';
import { getBoxStyleCommands } from './commandList.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_MENU_IMAGE_URL = "https://i.ibb.co/Gvkt4q9d/Chat-GPT-Image-Feb-21-2026-12-47-33-AM.png";

let _cachedMenuImage = null;
let _cachedMenuImageTime = 0;
let _cachedMenuGif = null;
let _cachedMenuGifMp4 = null;
let _menuGifConversionPromise = null;
const CACHE_TTL = 10 * 60 * 1000;

async function getMenuMedia() {
  const now = Date.now();
  // Custom images (set by .smi) live in data/ so they survive bot updates.
  // Fall back to the git-tracked default in commands/menus/media/.
  const customGif = path.join(process.cwd(), 'data', 'wolfbot_menu_custom.gif');
  const customImg = path.join(process.cwd(), 'data', 'wolfbot_menu_custom.jpg');
  const gifPath1 = path.join(__dirname, "media", "wolfbot.gif");
  const gifPath2 = path.join(__dirname, "../media/wolfbot.gif");
  const imgPath1 = path.join(__dirname, "media", "wolfbot.jpg");
  const imgPath2 = path.join(__dirname, "../media/wolfbot.jpg");

  const gifPath = fs.existsSync(customGif) ? customGif : fs.existsSync(gifPath1) ? gifPath1 : fs.existsSync(gifPath2) ? gifPath2 : null;
  const imgPath = fs.existsSync(customImg) ? customImg : fs.existsSync(imgPath1) ? imgPath1 : fs.existsSync(imgPath2) ? imgPath2 : null;

  if (gifPath) {
    if (!_cachedMenuGif || (now - _cachedMenuImageTime > CACHE_TTL)) {
      try {
        _cachedMenuGif = fs.readFileSync(gifPath);
        _cachedMenuGifMp4 = null;
        _cachedMenuImageTime = now;
        if (!_menuGifConversionPromise) {
          const tmpDir = path.join(process.cwd(), 'tmp');
          if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
          const tmpMp4 = path.join(tmpDir, `menu_gif_cached_${process.pid}_${now}.mp4`);
          _menuGifConversionPromise = (async () => {
            try {
              await _execFileAsync(FFMPEG, [
                '-y', '-i', gifPath,
                '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'fast',
                '-crf', '23', '-movflags', '+faststart', '-an', tmpMp4
              ], { timeout: 25000, windowsHide: true });
              _cachedMenuGifMp4 = fs.readFileSync(tmpMp4);
            } catch {
              _cachedMenuGifMp4 = null;
            } finally {
              try { fs.unlinkSync(tmpMp4); } catch {}
              _menuGifConversionPromise = null;
            }
          })();
        }
      } catch {}
    }
    if (_menuGifConversionPromise) await _menuGifConversionPromise;
    if (_cachedMenuGifMp4) return { type: 'gif', buffer: _cachedMenuGif, mp4Buffer: _cachedMenuGifMp4 };
  }

  if (imgPath) {
    if (!_cachedMenuImage || (now - _cachedMenuImageTime > CACHE_TTL)) {
      try {
        _cachedMenuImage = fs.readFileSync(imgPath);
        _cachedMenuImageTime = now;
      } catch {}
    }
    return { type: 'image', buffer: _cachedMenuImage };
  }

  return null;
}

export function invalidateMenuImageCache() {
  _cachedMenuImage = null;
  _cachedMenuGif = null;
  _cachedMenuGifMp4 = null;
  _cachedMenuImageTime = 0;
}

export default {
  name: "menu",
  description: "Shows the Wolf Command Center in various styles",
  async execute(sock, m, args) {
    const jid = m.key.remoteJid;
    const menuStyleNumber = getCurrentMenuStyle();
    if (menuStyleNumber === 5) {
      const menuName = _getBotName();
      await sock.sendMessage(jid, { text: `\u{26A1} ${menuName} menu loading...`, _skipChannelMode: true }, { quoted: m });
      const ownerName = _menuGetOwnerName();
      const prefix = global.prefix || process.env.PREFIX || '.';
      const uptime = Math.floor(process.uptime());
      const hours = Math.floor(uptime / 3600);
      const minutes = Math.floor((uptime % 3600) / 60);
      const seconds = uptime % 60;
      const mem = process.memoryUsage();
      let botVersion = 'unknown';
      try { botVersion = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')).version || botVersion; } catch {}
      const platform = getPlatformInfo();
      const catalog = getBoxStyleCommands(m);
      const sections = [];
      let activeSection = null;

      for (const line of catalog.split(/\r?\n/)) {
        const heading = line.match(/\*\s*([^*]+?)\s*\*/);
        if (heading) {
          const title = heading[1].replace(/\s+/g, ' ').trim();
          if (title && !/^(prefix|mode|total commands|type|available styles)/i.test(title)) {
            activeSection = { title, commands: [] };
            sections.push(activeSection);
          }
          continue;
        }
        if (activeSection && /[•â€¢]/.test(line)) {
          const command = line.match(/([a-z][a-z0-9_-]*)\s*$/i)?.[1];
          if (command) activeSection.commands.push(command.toLowerCase());
        }
      }

      const readMore = Array.from({ length: 550 }, (_, i) => ['\u200E','\u200F','\u200B','\u200C','\u200D','\u2060','\uFEFF'][i % 7]).join('');
      const renderedSections = sections
        .filter(section => section.commands.length)
        .map(section => `\u256D\u2500\u3014 \u2727 ${section.title} \u2727 \u3015\n\n${section.commands.map(command => `\u2727 ${command}`).join('\n')}\n\n\u2570\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500`);
      const info = `\u256D\u2500\u3014 \u2727 ${menuName} \u2727 \u3015\n\n\u2727 Name: ${menuName}\n\u2727 Owner: ${ownerName}\n\u2727 Mode: ${getBotMode()}\n\u2727 Prefix: ${prefix}\n\u2727 Version: ${botVersion}\n\u2727 Platform: ${platform.name}\n\u2727 Uptime: ${hours}h ${minutes}m ${seconds}s\n\u2727 Runtime: ${process.version}\n\u2727 Memory: ${(mem.heapUsed / 1024 / 1024).toFixed(1)} MB\n\n\u2570\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500`;
      const text = `${info}${readMore}\n\n${renderedSections.join('\n\n')}\n\n${getFooter(m.key.participant || jid)}`;
      const media = await getMenuMedia();
      if (media?.type === 'gif' && media.mp4Buffer) {
        return sock.sendMessage(jid, { video: media.mp4Buffer, gifPlayback: true, caption: text, mimetype: 'video/mp4' }, { quoted: m });
      } else if (media?.buffer) {
        return sock.sendMessage(jid, { image: media.buffer, caption: text, mimetype: 'image/jpeg' }, { quoted: m });
      } else {
        return sock.sendMessage(jid, { text }, { quoted: m });
      }
    }
    // User styles 3 and 4 share the image renderer; style 3 adds CTA buttons.
    const rendererStyle = menuStyleNumber === 1 ? 1 : menuStyleNumber === 2 ? 2 : 3;
    const isStyle3 = menuStyleNumber === 3;

    setLastMenu(menuStyleNumber);


    try {
      switch (rendererStyle) {
case 1: {
  const currentBotName = _getBotName();
  
  // ========== CREATE FAKE CONTACT FUNCTION ==========
  const createFakeContact = (message) => {
    const jid = message.key.participant?.split('@')[0] || message.key.remoteJid.split('@')[0];
    return {
      key: {
        remoteJid: "status@broadcast",
        fromMe: false,
        id: "WOLF-X"
      },
      message: {
        contactMessage: {
          displayName: currentBotName,
          vcard: `BEGIN:VCARD\nVERSION:3.0\nN:Sy;Bot;;;\nFN:${currentBotName}\nitem1.TEL;waid=${jid}:${jid}\nitem1.X-ABLabel:Ponsel\nEND:VCARD`
        }
      },
      participant: "0@s.whatsapp.net"
    };
  };
  
  // Create fake contact for quoted messages
  const fkontak = createFakeContact(m);
  
  await sock.sendMessage(jid, { text: `\u{26A1} ${currentBotName} menu loading...`, _skipChannelMode: true }, { quoted: m });
  await new Promise(resolve => setTimeout(resolve, 800));

  // ========== REST OF YOUR EXISTING CODE ==========
  // \u{1F5BC}️ Full info + image + commands (with individual toggles)
  let finalCaption = "";
  
  // ========== ADD FADED TEXT HELPER FUNCTION ==========
  const createFadedEffect = (text) => {
    /**
     * Creates WhatsApp's "faded/spoiler" text effect
     * @param {string} text - Text to apply faded effect to
     * @returns {string} Formatted text with faded effect
     */
    
    const fadeChars = [
      '\u200D', // ZERO WIDTH JOINER
      '\u200C', // ZERO WIDTH NON-JOINER
      '\u2060', // WORD JOINER
      '\uFEFF', // ZERO WIDTH NO-BREAK SPACE
    ];
    
    // Create initial fade (80-100 characters for good effect)
    const initialFade = Array.from({ length: 90 }, 
      (_, i) => fadeChars[i % fadeChars.length]
    ).join('');
    
    return `${initialFade}${text}`;
  };
  
  // ========== ADD "READ MORE" HELPER FUNCTION ==========
  const createReadMoreEffect = (text1, text2) => {
    /**
     * Creates WhatsApp's "Read more" effect using invisible characters
     * @param {string} text1 - First part (visible before "Read more")
     * @param {string} text2 - Second part (hidden after "Read more")
     * @returns {string} Formatted text with "Read more" effect
     */
    
    // WhatsApp needs MORE invisible characters to trigger "Read more"
    // Use 500+ characters for better reliability
    const invisibleChars = [
      '\u200E',    // LEFT-TO-RIGHT MARK
      '\u200F',    // RIGHT-TO-LEFT MARK
      '\u200B',    // ZERO WIDTH SPACE
      '\u200C',    // ZERO WIDTH NON-JOINER
      '\u200D',    // ZERO WIDTH JOINER
      '\u2060',    // WORD JOINER
      '\uFEFF',    // ZERO WIDTH NO-BREAK SPACE
    ];
    
    // Create a LONG string of invisible characters (500-600 chars)
    // WhatsApp needs enough to break the line detection
    const invisibleString = Array.from({ length: 550 }, 
      (_, i) => invisibleChars[i % invisibleChars.length]
    ).join('');
    
    // Add a newline after invisible characters for cleaner break
    return `${text1}${invisibleString}\n${text2}`;
  };
  // ========== END OF HELPER FUNCTION ==========
  
  // Helper functions (same as case 5)
  const getBotMode = () => {
    try {
      const possiblePaths = [
        './bot_mode.json',
        path.join(__dirname, 'bot_mode.json'),
        path.join(__dirname, '../bot_mode.json'),
        path.join(__dirname, '../../bot_mode.json'),
        path.join(__dirname, '../../../bot_mode.json'),
        path.join(__dirname, '../commands/owner/bot_mode.json'),
      ];
      
      for (const modePath of possiblePaths) {
        if (fs.existsSync(modePath)) {
          try {
            const modeData = JSON.parse(fs.readFileSync(modePath, 'utf8'));
            
            if (modeData.mode) {
              let displayMode;
              switch(modeData.mode.toLowerCase()) {
                case 'public':
                  displayMode = '\u{1F30D} Public';
                  break;
                case 'silent':
                  displayMode = '\u{1F507} Silent';
                  break;
                case 'private':
                  displayMode = '\u{1F512} Private';
                  break;
                case 'group-only':
                  displayMode = '\u{1F465} Group Only';
                  break;
                case 'maintenance':
                  displayMode = '\u{1F6E0}️ Maintenance';
                  break;
                default:
                  displayMode = `\u{2699}️ ${modeData.mode.charAt(0).toUpperCase() + modeData.mode.slice(1)}`;
              }
              return displayMode;
            }
          } catch (parseError) {}
        }
      }
      
      // Fallback to global variables
      if (global.BOT_MODE) {
        return global.BOT_MODE === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      if (global.mode) {
        return global.mode === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      if (process.env.BOT_MODE) {
        return process.env.BOT_MODE === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      
    } catch (error) {}
    
    return '\u{1F30D} Public';
  };
  
  const getOwnerName = () => {
    try {
      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, 'bot_settings.json'),
        path.join(__dirname, '../bot_settings.json'),
        path.join(__dirname, '../../bot_settings.json'),
      ];
      
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            
            if (settings.ownerName && settings.ownerName.trim() !== '') {
              return settings.ownerName.trim();
            }
          } catch (parseError) {}
        }
      }
      
      const ownerPath = path.join(__dirname, '../../owner.json');
      if (fs.existsSync(ownerPath)) {
        const ownerData = fs.readFileSync(ownerPath, 'utf8');
        const ownerInfo = JSON.parse(ownerData);
        
        if (ownerInfo.owner && ownerInfo.owner.trim() !== '') {
          return ownerInfo.owner.trim();
        } else if (ownerInfo.number && ownerInfo.number.trim() !== '') {
          return ownerInfo.number.trim();
        } else if (ownerInfo.phone && ownerInfo.phone.trim() !== '') {
          return ownerInfo.phone.trim();
        } else if (ownerInfo.contact && ownerInfo.contact.trim() !== '') {
          return ownerInfo.contact.trim();
        } else if (Array.isArray(ownerInfo) && ownerInfo.length > 0) {
          const owner = typeof ownerInfo[0] === 'string' ? ownerInfo[0] : 'WOLF';
          return owner;
        }
      }
      
      if (global.OWNER_NAME) {
        return global.OWNER_NAME;
      }
      if (global.owner) {
        return global.owner;
      }
      if (process.env.OWNER_NUMBER) {
        return process.env.OWNER_NUMBER;
      }
      
    } catch (error) {}
    
    return 'WOLF';
  };
  
  const getBotPrefix = () => {
    try {
      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, 'bot_settings.json'),
        path.join(__dirname, '../bot_settings.json'),
        path.join(__dirname, '../../bot_settings.json'),
      ];
      
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            
            if (settings.prefix && settings.prefix.trim() !== '') {
              return settings.prefix.trim();
            }
          } catch (parseError) {}
        }
      }
      
      if (global.prefix) {
        return global.prefix;
      }
      
      if (process.env.PREFIX) {
        return process.env.PREFIX;
      }
      
    } catch (error) {}
    
    return '.';
  };
  
  const getBotVersion = () => {
    try {
      if (global.VERSION) return global.VERSION;
      if (global.version) return global.version;
      if (process.env.VERSION) return process.env.VERSION;

      const ownerPath = path.join(__dirname, '../../owner.json');
      if (fs.existsSync(ownerPath)) {
        const ownerData = fs.readFileSync(ownerPath, 'utf8');
        const ownerInfo = JSON.parse(ownerData);
        if (ownerInfo.version && ownerInfo.version.trim() !== '') {
          return ownerInfo.version.trim();
        }
      }

      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, '../../bot_settings.json'),
      ];
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            if (settings.version && settings.version.trim() !== '') {
              return settings.version.trim();
            }
          } catch (parseError) {}
        }
      }
    } catch (error) {}
    return '1.1.7';
  };
  
  // ========== IMPROVED DEPLOYMENT PLATFORM DETECTION ==========
  const getDeploymentPlatform = () => {
    // Check Heroku FIRST (most specific env variables)
    if (process.env.HEROKU_APP_NAME || 
        process.env.DYNO || 
        process.env.HEROKU_API_KEY ||
        (process.env.PORT && process.env.PORT !== '3000' && process.env.PORT !== '8080')) {
      return {
        name: 'Heroku',
        status: 'Active',
        icon: '\u{1F9B8}'
      };
    }
    // Check Render
    else if (process.env.RENDER_SERVICE_ID || 
             process.env.RENDER_SERVICE_NAME ||
             process.env.RENDER) {
      return {
        name: 'Render',
        status: 'Active',
        icon: '\u{26A1}'
      };
    }
    // Check Railway
    else if (process.env.RAILWAY_ENVIRONMENT ||
             process.env.RAILWAY_PROJECT_NAME ||
             process.env.RAILWAY_SERVICE_NAME) {
      return {
        name: 'Railway',
        status: 'Active',
        icon: '\u{1F682}'
      };
    }
    // Check Replit
    else if (process.env.REPL_ID || 
             process.env.REPLIT_DB_URL ||
             process.env.REPLIT_USER ||
             process.env.REPL_SLUG) {
      return {
        name: 'Replit',
        status: 'Active',
        icon: '\u{1F300}'
      };
    }
    // Check Vercel
    else if (process.env.VERCEL || 
             process.env.VERCEL_ENV ||
             process.env.VERCEL_URL) {
      return {
        name: 'Vercel',
        status: 'Active',
        icon: '▲'
      };
    }
    // Check Glitch
    else if (process.env.GLITCH_PROJECT_REMIX ||
             process.env.PROJECT_REMIX_CHAIN ||
             process.env.GLITCH) {
      return {
        name: 'Glitch',
        status: 'Active',
        icon: '\u{1F38F}'
      };
    }
    // Check Koyeb
    else if (process.env.KOYEB_APP ||
             process.env.KOYEB_REGION ||
             process.env.KOYEB_SERVICE) {
      return {
        name: 'Koyeb',
        status: 'Active',
        icon: '\u{2601}️'
      };
    }
    // Check Cyclic
    else if (process.env.CYCLIC_URL ||
             process.env.CYCLIC_APP_ID ||
             process.env.CYCLIC_DB) {
      return {
        name: 'Cyclic',
        status: 'Active',
        icon: '\u{1F504}'
      };
    }
    // Check Panel/Pterodactyl
    else if (process.env.PANEL ||
             process.env.PTERODACTYL ||
             process.env.NODE_ENV === 'production' && 
             (process.platform === 'linux' && !process.env.SSH_CONNECTION)) {
      return {
        name: 'Panel/VPS',
        status: 'Active',
        icon: '\u{1F5A5}️'
      };
    }
    // Check SSH/VPS
    else if (process.env.SSH_CONNECTION || 
             process.env.SSH_CLIENT ||
             (process.platform === 'linux' && process.env.USER === 'root')) {
      return {
        name: 'VPS/SSH',
        status: 'Active',
        icon: '\u{1F5A5}️'
      };
    }
    // Check OS
    else if (process.platform === 'win32') {
      return {
        name: 'Windows PC',
        status: 'Active',
        icon: '\u{1F4BB}'
      };
    } else if (process.platform === 'darwin') {
      return {
        name: 'MacOS',
        status: 'Active',
        icon: '\u{1F34E}'
      };
    } else if (process.platform === 'linux') {
      return {
        name: 'Linux Local',
        status: 'Active',
        icon: '\u{1F427}'
      };
    } else {
      return {
        name: 'Local Machine',
        status: 'Active',
        icon: '\u{1F3E0}'
      };
    }
  };
  
  // Get current time and date using the configured timezone (set via .settimezone)
  const now = new Date();
  const _tz = globalThis._timezone || 'UTC';
  const currentTime = now.toLocaleTimeString('en-US', { 
    hour12: true, 
    hour: '2-digit', 
    minute: '2-digit',
    second: '2-digit',
    timeZone: _tz
  });
  
  const currentDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: _tz
  });
  
  // Load bot information using helper functions
  const ownerName = getOwnerName();
  const botPrefix = getBotPrefix();
  const botVersion = getBotVersion();
  const botMode = getBotMode();
  const deploymentPlatform = getPlatformInfo();
  
  // ========== IMPROVED REAL-TIME SYSTEM METRICS ==========
  const formatUptime = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    } else {
      return `${secs}s`;
    }
  };
  
  // REAL RAM USAGE CALCULATION WITH VISUAL BAR
  const getRAMUsage = () => {
    try {
      const mem = process.memoryUsage();
      const used = mem.heapUsed / 1024 / 1024; // MB
      const total = mem.heapTotal / 1024 / 1024; // MB
      const percent = Math.round((used / total) * 100);
      
      // Create visual progress bar (10 segments total)
      const barLength = 10;
      const filledBars = Math.round((percent / 100) * barLength);
      const emptyBars = barLength - filledBars;
      
      // Choose different bar styles for better visibility
      const barStyle = '█';
      const emptyStyle = '░';
      
      // Create the visual bar
      const memBar = barStyle.repeat(filledBars) + emptyStyle.repeat(emptyBars);
      
      // Get system RAM info (optional)
      let systemTotal = os.totalmem() / 1024 / 1024 / 1024; // GB
      let systemUsed = (os.totalmem() - os.freemem()) / 1024 / 1024 / 1024; // GB
      let systemPercent = Math.round((systemUsed / systemTotal) * 100);
      
      return {
        bar: memBar,
        percent: percent,
        usedMB: Math.round(used),
        totalMB: Math.round(total),
        systemPercent: systemPercent,
        systemUsedGB: Math.round(systemUsed * 100) / 100,
        systemTotalGB: Math.round(systemTotal * 100) / 100
      };
    } catch (error) {
      // Fallback if something goes wrong
      return {
        bar: '░░░░░░░░░░',
        percent: 0,
        usedMB: 0,
        totalMB: 0,
        systemPercent: 0,
        systemUsedGB: 0,
        systemTotalGB: 0
      };
    }
  };
  
  // Get real RAM usage
  const ramUsage = getRAMUsage();
  
  // ========== UPDATED MENU WITH NEW INFO STYLE ==========
  let infoSection = `╭──⌈ \u{1F43A} ${currentBotName} ⌋
┃ ◆ User: ▣ ${m.pushName || 'Silent Wolf'}
┃ ◆ Owner: ${ownerName}
┃ ◆ Mode: ${botMode}
┃ ◆ Prefix: [ ${botPrefix} ]
┃ ◆ Version: ${botVersion}
┃ ◆ Platform: ${deploymentPlatform.name}
┃ ◆ Timezone: ${getTimezoneFromPhone(m.key.participant || m.key.remoteJid || '')}
┃ ◆ Uptime: ${formatUptime(process.uptime())}
┃ ◆ RAM: ${ramUsage.bar} ${ramUsage.percent}%
┃ ◆ Memory: ${ramUsage.usedMB}MB / ${ramUsage.totalMB}MB
╰────────────────`;

  // Apply faded effect to the info section
  const fadedInfoSection = createFadedEffect(infoSection);

  // ========== COMMANDS SECTION ==========
  const commandsText = `╭─⊷ *\u{1F3E0} GROUP MANAGEMENT*
│
├─⊷ *\u{1F6E1}️ ADMIN & MODERATION*
│  • add
│  • promote
│  • promoteall
│  • demote
│  • demoteall
│  • kick
│  • kickall
│  • ban
│  • unban
│  • ex
│  • clearbanlist
│  • warn
│  • resetwarn
│  • setwarn
│  • warnings
│  • mute
│  • unmute
│  • lock
│  • unlock
│  • archive
│  • unarchive
│  • gctime
│  • antilink
│  • addbadword
│  • removebadword
│  • listbadword
│  • welcome
│  • goodbye
│  • joinapproval
│  • onlyadmins
│  • leave
│  • creategroup
│
├─⊷ *\u{1F6AB} AUTO-MODERATION*
│  • antisticker
│  • antiimage
│  • antivideo
│  • antiaudio
│  • antimention
│  • antistatusmention
│  • antigrouplink
│  • antidemote
│  • antipromote
│  • antibadword
│  • antigroupcall
│  • antispam
│
├─⊷ *\u{1F4CA} GROUP INFO & TOOLS*
│  • groupinfo
│  • grouplink
│  • tagadmin
│  • tagall
│  • hidetag
│  • link
│  • invite
│  • revoke
│  • setdesc
│  • fangtrace
│  • getgpp
│  • getdesc
│  • listadmins
│  • togstatus
│  • getparticipants
│  • listonline
│  • listinactive
│  • approveall
│  • rejectall
│  • disp
│  • theme
│  • wallpaper
│  • poll
│  • event
│  • addai
│  • stickerreact
│  • stickersound
│  • stickerpack
│
╰─⊷

╭─⊷ *\u{1F3A8} MENU COMMANDS*
│
│  • menu
│  • menustyle
│  • togglemenuinfo
│  • setmenuimage
│  • restoremenuimage
│
╰─⊷

╭─⊷ *\u{1F451} OWNER CONTROLS*
│
├─⊷ *\u{26A1} CORE MANAGEMENT*
│  • setbotname
│  • resetbotname
│  • setowner
│  • resetowner
│  • setprefix
│  • prefix
│  • iamowner
│  • about
│  • owner
│  • block
│  • unblock
│  • blockdetect
│  • blockall
│  • unblockall
│  • silent
│  • anticall
│  • mode
│  • setpp
│  • setfooter
│  • repo
│  • pair
│  • antidelete
│  • antideletestatus
│  • antiedit
│  • chatbot
│  • shutdown
│  • broadcast
│
├─⊷ *\u{1F4E1} CHANNEL MODE*
│  • setchannel
│  • resetchannel
│
├─⊷ *\u{1F504} SYSTEM & MAINTENANCE*
│  • restart
│  • workingreload
│  • reloadenv
│  • getsettings
│  • setsetting
│  • test
│  • buttontest
│  • callplay
│  • vidcall
│  • answerplay
│  • disk
│  • hostip
│  • findcommands
│  • latestupdates
│  • platform
│  • deploy
│  • debugchat
│  • ls
│  • pwd
│  • cat
│  • head
│  • tail
│  • find
│  • grep
│  • stat
│  • du
│  • df
│  • ps
│  • envkeys
│  • exec
│  • package
│
├─⊷ *\u{1F512} PRIVACY CONTROLS*
│  • online
│  • privacy
│  • receipt
│  • profilepic
│  • viewer
│  • lastseen
│
╰─⊷

╭─⊷ *\u{1F5A5}️ CPANEL*
│
│  • setlink
│  • setkey
│  • nestconfig
│  • createuser
│  • createpanel
│  • createunlimited
│  • setpayment
│  • prompt
│  • cpanelmenu
│
╰─⊷

╭─⊷ *\u{1F465} SUDO*
│
│  • addsudo
│  • delsudo
│  • listsudo
│  • getsudo
│  • checksudo
│  • clearsudo
│  • sudomode
│  • sudoinfo
│  • mysudo
│  • sudodebug
│  • linksudo
│
╰─⊷

╭─⊷ *\u{2699}️ AUTOMATION*
│
│  • autoread
│  • autotyping
│  • autorecording
│  • autorecordtyping
│  • autoreact
│  • autoreactstatus
│  • autoviewstatus
│  • autobio
│  • autorec
│  • reactowner
│
╰─⊷

╭─⊷ *\u{2728} GENERAL UTILITIES*
│
├─⊷ *\u{1F50D} INFO & SEARCH*
│  • alive
│  • ping
│  • ping2
│  • time
│  • uptime
│  • videocall
│  • voicecall
│  • define
│  • remind
│  • sessioninfo
│  • genmusic
│  • genlyrics
│  • musicprompt
│  • news
│  • covid
│  • weather
│  • wiki
│  • translate
│  • iplookup
│  • getip
│  • getpp
│  • getgpp
│  • getdesc
│  • listadmins
│  • prefixinfo
│  • platform
│  • onwhatsapp
│  • country
│  • autovv
│  • autovv2
│  • pin
│  • unpin
│  • clearchat
│
├─⊷ *\u{1F517} CONVERSION & MEDIA*
│  • shorturl
│  • url
│  • fetch
│  • qrencode
│  • take
│  • imgbb
│  • tiktok
│  • twitter
│  • tgsticker
│  • save
│  • rename
│  • screenshot
│  • inspect
│  • toimage
│  • tosticker
│  • toaudio
│  • tovoice
│  • tts
│  • trebleboost
│  • jarvis
│  • topdf
│  • extractpdf
│  • toword
│  • extractword
│  • toexcel
│  • extractexcel
│  • toppt
│  • extractppt
│
├─⊷ *\u{1F4C7} CONTACT TOOLS*
│  • vcf
│  • viewvcf
│  • vv
│  • vv2
│
╰─⊷

╭─⊷ *\u{1F3B5} MUSIC & MEDIA*
│
│  • play
│  • song
│  • video
│  • videodoc
│  • lyrics
│  • shazam
│  • spotify
│
╰─⊷

╭─⊷ *\u{2B07}️ MEDIA DOWNLOADS*
│
│  • tiktok
│  • instagram
│  • facebook
│  • snapchat
│  • apk
│  • yts
│  • ytplay
│  • ytmp3
│  • ytv
│  • ytmp4
│  • ytvdoc
│  • videodl
│  • playlist
│  • xvideos
│  • xnxx
│  • mediafire
│  • downloadurl
│
╰─⊷

╭─⊷ *\u{1F916} AI COMMANDS*
│
├─⊷ *\u{1F4AC} MAJOR AI MODELS*
│  • gpt
│  • chatgpt
│  • gemini
│  • cohere
│  • copilot
│  • bing
│  • bard
│  • claudeai
│  • grok
│  • groq
│  • blackbox
│  • mistral
│  • metai
│  • perplexity
│  • qwenai
│  • ilama
│  • venice
│  • wormgpt
│  • deepseek
│  • chatbot
│
├─⊷ *\u{1F9E0} OPEN SOURCE AI*
│  • falcon
│  • wizard
│  • vicuna
│  • zephyr
│  • mixtral
│  • dolphin
│  • phi
│  • nous
│  • openchat
│  • orca
│  • codellama
│  • solar
│  • starcoder
│  • yi
│  • internlm
│  • chatglm
│  • nemotron
│  • neural
│  • openhermes
│  • command
│  • tinyllama
│  • replitai
│
├─⊷ *\u{1F3A8} AI GENERATION*
│  • imagine
│  • imagegen
│  • flux
│  • analyze
│  • suno
│  • speechwriter
│  • humanizer
│  • summarize
│  • totext
│  • removebg
│  • enlarger
│  • erase
│  • vision
│  • visionpro
│
├─⊷ *\u{1F3AC} AI TOOLS*
│  • videogen
│  • aiscanner
│  • aimenu
│  • brandlogo
│  • companylogo
│  • logoai
│
╰─⊷

╭─⊷ *\u{1F3AC} AI VIDEO EFFECTS*
│
│  • tigervideo
│  • introvideo
│  • lightningpubg
│  • lovevideo
│  • videogen
│
╰─⊷

╭─⊷ *\u{1F5BC}️ IMAGE TOOLS*
│
│  • image
│  • imagegen
│  • imagine
│  • anime
│  • art
│  • real
│  • remini
│  • vision
│  • visionpro
│
╰─⊷

╭─⊷ *\u{1F3C6} SPORTS*
│
│  • football
│  • matchstats
│  • sportsnews
│  • teamnews
│  • basketball
│  • cricket
│  • f1
│  • nfl
│  • mma
│  • tennis
│  • baseball
│  • hockey
│  • golf
│  • sportsmenu
│
╰─⊷

╭─⊷ *\u{1F6E1}️ ETHICAL HACKING*
│
│  • whois
│  • dnslookup
│  • subdomain
│  • reverseip
│  • geoip
│  • portscan
│  • headers
│  • traceroute
│  • asnlookup
│  • shodan
│  • pinghost
│  • latency
│  • sslcheck
│  • tlsinfo
│  • openports
│  • firewallcheck
│  • maclookup
│  • bandwidthtest
│  • securityheaders
│  • wafdetect
│  • robotscheck
│  • sitemap
│  • cmsdetect
│  • techstack
│  • cookiescan
│  • redirectcheck
│  • xsscheck
│  • sqlicheck
│  • csrfcheck
│  • clickjackcheck
│  • directoryscan
│  • exposedfiles
│  • misconfigcheck
│  • cvecheck
│  • hashidentify
│  • hashcheck
│  • bcryptcheck
│  • passwordstrength
│  • leakcheck
│  • metadata
│  • filehash
│  • malwarecheck
│  • urlscan
│  • phishcheck
│  • nmap
│  • ipinfo
│  • nglattack
│  • securitymenu
│
╰─⊷

╭─⊷ *\u{1F575}️ STALKER COMMANDS*
│
│  • wachannel
│  • tiktokstalk
│  • twitterstalk
│  • ipstalk
│  • igstalk
│  • npmstalk
│  • gitstalk
│  • stalkermenu
│
╰─⊷

╭─⊷ *\u{1F3A8} LOGO DESIGN STUDIO*
│
│  • goldlogo
│  • silverlogo
│  • platinumlogo
│  • chromelogo
│  • diamondlogo
│  • bronzelogo
│  • steelogo
│  • copperlogo
│  • titaniumlogo
│  • firelogo
│  • icelogo
│  • iceglowlogo
│  • lightninglogo
│  • rainbowlogo
│  • sunlogo
│  • moonlogo
│  • dragonlogo
│  • phoenixlogo
│  • wizardlogo
│  • crystallogo
│  • darkmagiclogo
│  • shadowlogo
│  • smokelogo
│  • bloodlogo
│  • neonlogo
│  • glowlogo
│  • gradientlogo
│  • matrixlogo
│  • aqualogo
│  • logomenu
│
╰─⊷

╭─⊷ *\u{1F419} GITHUB COMMANDS*
│
│  • gitclone
│  • repanalyze
│  • zip
│  • update
│  • repo
│
╰─⊷

╭─⊷ *\u{1F338} ANIME COMMANDS*
│
│  • animemenu
│  • awoo
│  • bully
│  • cringe
│  • cry
│  • cuddle
│  • dance
│  • glomp
│  • highfive
│  • hug
│  • kill
│  • kiss
│  • lick
│  • megumin
│  • neko
│  • pat
│  • shinobu
│  • trap
│  • trap2
│  • waifu
│  • wink
│  • yeet
│
╰─⊷

╭─⊷ *\u{1F3AE} GAMES*
│
│  • wordle
│  • hangman
│  • numberguess
│  • memory
│  • slots
│  • blackjack
│  • trivia
│  • chess
│  • snake
│  • quiz
│  • tictactoe
│  • emojimix
│  • truth
│  • dare
│  • truthdetector
│  • joke
│  • quote
│
╰─⊷

╭─⊷ *\u{1F3AD} FUN & TOOLS*
│
│  • bf
│  • gf
│  • couple
│  • gay
│  • getjid
│  • device
│  • movie
│  • trailer
│  • readsite
│  • goodmorning
│  • goodnight
│  • channelstatus
│  • hack
│
╰─⊷

╭─⊷ *\u{1F4B0} ECONOMY*
│
│  • balance
│  • daily
│  • work
│  • deposit
│  • withdraw
│  • pay
│  • rob
│  • gamble
│  • leaderboard
│  • profile
│  • economymenu
│
╰─⊷

╭─⊷ *\u{26A1} QUICK COMMANDS*
│
│
╰─⊷

╭─⊷ *\u{2728} EPHOTO TEXT EFFECTS*
│
├─⊷ *\u{1F4A1} NEON & GLOW*
│  • neon
│  • colorfulglow
│  • advancedglow
│  • neononline
│  • blueneon
│  • neontext
│  • neonlight
│  • greenneon
│  • greenlightneon
│  • blueneonlogo
│  • galaxyneon
│  • retroneon
│  • multicolorneon
│  • hackerneon
│  • devilwings
│  • glowtext
│  • blackpinkneon
│  • neonglitch
│  • colorfulneonlight
│
├─⊷ *\u{1F9CA} 3D TEXT EFFECTS*
│  • wooden3d
│  • cubic3d
│  • wooden3donline
│  • water3d
│  • cuongthi3d
│  • text3d
│  • graffiti3d
│  • silver3d
│  • style3d
│  • metal3d
│  • ruby3d
│  • birthday3d
│  • metallogo3d
│  • pig3d
│  • avengers3d
│  • hologram3d
│  • gradient3d
│  • stone3d
│  • space3d
│  • sand3d
│  • gradienttext3d
│  • lightbulb3d
│  • snow3d
│  • papercut3d
│  • underwater3d
│  • shinymetallic3d
│  • gradientstyle3d
│  • beach3d
│  • crack3d
│  • wood3d
│  • americanflag3d
│  • christmas3d
│  • nigeriaflag3d
│  • christmassnow3d
│  • goldenchristmas3d
│  • decorativemetal3d
│  • colorfulpaint3d
│  • glossysilver3d
│  • balloon3d
│  • comic3d
│
├─⊷ *\u{1F4CB} MENU:* ephotomenu
│
╰─⊷

${getFooter(m.key.participant || m.key.remoteJid)}`;

  // ========== APPLY "READ MORE" EFFECT ==========
  // Combine faded info section (visible) and commands (hidden) with "Read more"
  finalCaption = createReadMoreEffect(fadedInfoSection, commandsText);
  // ========== END "READ MORE" EFFECT ==========

  const media = await getMenuMedia();
  if (!media) {
    await sock.sendMessage(jid, { text: "\u{26A0}️ Menu media not found!" }, { quoted: fkontak });
    return;
  }
  if (media.type === 'gif' && media.mp4Buffer) {
    await sock.sendMessage(jid, { video: media.mp4Buffer, gifPlayback: true, caption: finalCaption, mimetype: "video/mp4" }, { quoted: fkontak });
  } else {
    await sock.sendMessage(jid, { image: media.buffer, caption: finalCaption, mimetype: "image/jpeg" }, { quoted: fkontak });
  }
  
  break;
}

case 2: {
  const currentBotName = _getBotName();
  
  // ========== CREATE FAKE CONTACT FUNCTION ==========
  const createFakeContact = (message) => {
    const jid = message.key.participant?.split('@')[0] || message.key.remoteJid.split('@')[0];
    return {
      key: {
        remoteJid: "status@broadcast",
        fromMe: false,
        id: "WOLF-X"
      },
      message: {
        contactMessage: {
          displayName: currentBotName,
          vcard: `BEGIN:VCARD\nVERSION:3.0\nN:Sy;Bot;;;\nFN:${currentBotName}\nitem1.TEL;waid=${jid}:${jid}\nitem1.X-ABLabel:Ponsel\nEND:VCARD`
        }
      },
      participant: "0@s.whatsapp.net"
    };
  };
  
  // Create fake contact for quoted messages
  const fkontak = createFakeContact(m);

  try {
    await sock.sendMessage(jid, { text: `\u{26A1} ${currentBotName} menu loading...`, _skipChannelMode: true }, { quoted: fkontak });
  } catch {
    // Loading notice is best-effort; the menu itself follows below.
  }
  await new Promise(resolve => setTimeout(resolve, 800));

  // ========== REST OF YOUR EXISTING CODE ==========
  // \u{1F5BC}️ Full info + commands (with individual toggles)
  let finalCaption = "";
  
  // ========== IMPROVED HELPER FUNCTION ==========
  const createReadMoreEffect = (text1, text2) => {
    /**
     * Creates WhatsApp's "Read more" effect using invisible characters
     * @param {string} text1 - First part (visible before "Read more")
     * @param {string} text2 - Second part (hidden after "Read more")
     * @returns {string} Formatted text with "Read more" effect
     */
    
    // WhatsApp needs MORE invisible characters to trigger "Read more"
    // Use 500+ characters for better reliability
    const invisibleChars = [
      '\u200E',    // LEFT-TO-RIGHT MARK
      '\u200F',    // RIGHT-TO-LEFT MARK
      '\u200B',    // ZERO WIDTH SPACE
      '\u200C',    // ZERO WIDTH NON-JOINER
      '\u200D',    // ZERO WIDTH JOINER
      '\u2060',    // WORD JOINER
      '\uFEFF',    // ZERO WIDTH NO-BREAK SPACE
    ];
    
    // Create a LONG string of invisible characters (500-600 chars)
    // WhatsApp needs enough to break the line detection
    const invisibleString = Array.from({ length: 550 }, 
      (_, i) => invisibleChars[i % invisibleChars.length]
    ).join('');
    
    // Add a newline after invisible characters for cleaner break
    return `${text1}${invisibleString}\n${text2}`;
  };
  // ========== END OF HELPER FUNCTION ==========
  
  // Add these helper functions at the start of case 3
  const getBotMode = () => {
    try {
      const possiblePaths = [
        './bot_mode.json',
        path.join(__dirname, 'bot_mode.json'),
        path.join(__dirname, '../bot_mode.json'),
        path.join(__dirname, '../../bot_mode.json'),
        path.join(__dirname, '../../../bot_mode.json'),
        path.join(__dirname, '../commands/owner/bot_mode.json'),
      ];
      
      for (const modePath of possiblePaths) {
        if (fs.existsSync(modePath)) {
          try {
            const modeData = JSON.parse(fs.readFileSync(modePath, 'utf8'));
            
            if (modeData.mode) {
              let displayMode;
              switch(modeData.mode.toLowerCase()) {
                case 'public':
                  displayMode = '\u{1F30D} Public';
                  break;
                case 'silent':
                  displayMode = '\u{1F507} Silent';
                  break;
                case 'private':
                  displayMode = '\u{1F512} Private';
                  break;
                case 'group-only':
                  displayMode = '\u{1F465} Group Only';
                  break;
                case 'maintenance':
                  displayMode = '\u{1F6E0}️ Maintenance';
                  break;
                default:
                  displayMode = `\u{2699}️ ${modeData.mode.charAt(0).toUpperCase() + modeData.mode.slice(1)}`;
              }
              return displayMode;
            }
          } catch (parseError) {}
        }
      }
      
      // Fallback to global variables
      if (global.BOT_MODE) {
        return global.BOT_MODE === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      if (global.mode) {
        return global.mode === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      if (process.env.BOT_MODE) {
        return process.env.BOT_MODE === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      
    } catch (error) {}
    
    return '\u{1F30D} Public';
  };
  
  const getOwnerName = () => {
    try {
      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, 'bot_settings.json'),
        path.join(__dirname, '../bot_settings.json'),
        path.join(__dirname, '../../bot_settings.json'),
      ];
      
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            
            if (settings.ownerName && settings.ownerName.trim() !== '') {
              return settings.ownerName.trim();
            }
          } catch (parseError) {}
        }
      }
      
      const ownerPath = path.join(__dirname, '../../owner.json');
      if (fs.existsSync(ownerPath)) {
        const ownerData = fs.readFileSync(ownerPath, 'utf8');
        const ownerInfo = JSON.parse(ownerData);
        
        if (ownerInfo.owner && ownerInfo.owner.trim() !== '') {
          return ownerInfo.owner.trim();
        } else if (ownerInfo.number && ownerInfo.number.trim() !== '') {
          return ownerInfo.number.trim();
        } else if (ownerInfo.phone && ownerInfo.phone.trim() !== '') {
          return ownerInfo.phone.trim();
        } else if (ownerInfo.contact && ownerInfo.contact.trim() !== '') {
          return ownerInfo.contact.trim();
        } else if (Array.isArray(ownerInfo) && ownerInfo.length > 0) {
          const owner = typeof ownerInfo[0] === 'string' ? ownerInfo[0] : 'WOLF';
          return owner;
        }
      }
      
      if (global.OWNER_NAME) {
        return global.OWNER_NAME;
      }
      if (global.owner) {
        return global.owner;
      }
      if (process.env.OWNER_NUMBER) {
        return process.env.OWNER_NUMBER;
      }
      
    } catch (error) {}
    
    return 'WOLF';
  };
  
  const getBotPrefix = () => {
    try {
      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, 'bot_settings.json'),
        path.join(__dirname, '../bot_settings.json'),
        path.join(__dirname, '../../bot_settings.json'),
      ];
      
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            
            if (settings.prefix && settings.prefix.trim() !== '') {
              return settings.prefix.trim();
            }
          } catch (parseError) {}
        }
      }
      
      if (global.prefix) {
        return global.prefix;
      }
      
      if (process.env.PREFIX) {
        return process.env.PREFIX;
      }
      
    } catch (error) {}
    
    return '.';
  };
  
  const getBotVersion = () => {
    try {
      if (global.VERSION) return global.VERSION;
      if (global.version) return global.version;
      if (process.env.VERSION) return process.env.VERSION;

      const ownerPath = path.join(__dirname, '../../owner.json');
      if (fs.existsSync(ownerPath)) {
        const ownerData = fs.readFileSync(ownerPath, 'utf8');
        const ownerInfo = JSON.parse(ownerData);
        if (ownerInfo.version && ownerInfo.version.trim() !== '') {
          return ownerInfo.version.trim();
        }
      }

      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, '../../bot_settings.json'),
      ];
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            if (settings.version && settings.version.trim() !== '') {
              return settings.version.trim();
            }
          } catch (parseError) {}
        }
      }
    } catch (error) {}
    return '1.1.7';
  };
  
  const getDeploymentPlatform = () => {
    if (process.env.HEROKU_APP_NAME || process.env.DYNO || process.env.HEROKU_API_KEY) {
      return { name: 'Heroku', icon: '\u{1F9B8}', status: 'Active' };
    }
    if (process.env.RENDER_SERVICE_ID || process.env.RENDER_SERVICE_NAME || process.env.RENDER) {
      return { name: 'Render', icon: '\u{26A1}', status: 'Active' };
    }
    if (process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_NAME || process.env.RAILWAY_SERVICE_NAME) {
      return { name: 'Railway', icon: '\u{1F682}', status: 'Active' };
    }
    if (process.env.REPL_ID || process.env.REPLIT_DB_URL || process.env.REPLIT_USER || process.env.REPL_SLUG) {
      return { name: 'Replit', icon: '\u{1F300}', status: 'Active' };
    }
    if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.VERCEL_URL) {
      return { name: 'Vercel', icon: '▲', status: 'Active' };
    }
    if (process.env.GLITCH_PROJECT_REMIX || process.env.PROJECT_REMIX_CHAIN || process.env.GLITCH) {
      return { name: 'Glitch', icon: '\u{1F38F}', status: 'Active' };
    }
    if (process.env.KOYEB_APP || process.env.KOYEB_REGION || process.env.KOYEB_SERVICE) {
      return { name: 'Koyeb', icon: '\u{2601}️', status: 'Active' };
    }
    if (process.env.CYCLIC_URL || process.env.CYCLIC_APP_ID || process.env.CYCLIC_DB) {
      return { name: 'Cyclic', icon: '\u{1F504}', status: 'Active' };
    }
    if (process.env.PANEL || process.env.PTERODACTYL) {
      return { name: 'Panel/Pterodactyl', icon: '\u{1F5A5}️', status: 'Active' };
    }
    if (process.env.SSH_CONNECTION || process.env.SSH_CLIENT || (process.platform === 'linux' && process.env.USER === 'root')) {
      return { name: 'VPS/SSH', icon: '\u{1F5A5}️', status: 'Active' };
    }
    if (process.platform === 'win32') {
      return { name: 'Windows PC', icon: '\u{1F4BB}', status: 'Active' };
    }
    if (process.platform === 'darwin') {
      return { name: 'MacOS', icon: '\u{1F34E}', status: 'Active' };
    }
    if (process.platform === 'android') {
      return { name: 'Termux (Android)', icon: '\u{1F4F1}', status: 'Active' };
    }
    if (process.platform === 'linux') {
      return { name: 'Linux', icon: '\u{1F427}', status: 'Active' };
    }
    return { name: 'Unknown', icon: '\u{1F3E0}', status: 'Active' };
  };
  
  // Get current time and date using the configured timezone (set via .settimezone)
  const now = new Date();
  const _tz2 = globalThis._timezone || 'UTC';
  const currentTime = now.toLocaleTimeString('en-US', { 
    hour12: true, 
    hour: '2-digit', 
    minute: '2-digit',
    second: '2-digit',
    timeZone: _tz2
  });
  
  const currentDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: _tz2
  });
  
  // Load bot information using helper functions
  const ownerName = getOwnerName();
  const botPrefix = getBotPrefix();
  const botVersion = getBotVersion();
  const botMode = getBotMode();
  const deploymentPlatform = getPlatformInfo();
  
  // Add info section only if any field is enabled
  const fieldsStatus = getAllFieldsStatus(menuStyleNumber);
  
  // ========== FIX: Add safety check for fieldsStatus ==========
  let hasInfoFields = false;
  if (fieldsStatus && typeof fieldsStatus === 'object') {
    hasInfoFields = Object.values(fieldsStatus).some(val => val);
  } else {
    // If getAllFieldsStatus doesn't exist or returns invalid, show all info
    hasInfoFields = true;
  }
  
  let infoSection = "";
  
  if (hasInfoFields) {
    const start = performance.now();
    const uptime = process.uptime();
    const h = Math.floor(uptime / 3600);
    const mnt = Math.floor((uptime % 3600) / 60);
    const s = Math.floor(uptime % 60);
    const uptimeStr = `${h}h ${mnt}m ${s}s`;
    const speed = (performance.now() - start).toFixed(2);
    
    const mem = process.memoryUsage();
    const usedMemMB = mem.heapUsed / 1024 / 1024;
    const totalMemMB = mem.heapTotal / 1024 / 1024;
    const usedMem = usedMemMB.toFixed(1);
    const totalMem = totalMemMB.toFixed(1);
    const memPercent = Math.round((usedMemMB / totalMemMB) * 100);
    const memPercentDisplay = memPercent;
    const filledBars = Math.round((memPercent / 100) * 10);
    const emptyBars = 10 - filledBars;
    const memBar = "█".repeat(filledBars) + "░".repeat(emptyBars);
    
    // Calculate command speed in milliseconds
    const commandSpeed = `${speed}ms`;
    
    const infoLines = [];
    
    if ((fieldsStatus && fieldsStatus.user) || (!fieldsStatus)) infoLines.push(`┃ User: ▣『◆』《 ${m.pushName || "Anonymous"} 》『◆』▣`);
    if ((fieldsStatus && fieldsStatus.owner) || (!fieldsStatus)) infoLines.push(`┃ Owner: ${ownerName}`);
    if ((fieldsStatus && fieldsStatus.mode) || (!fieldsStatus)) infoLines.push(`┃ Mode: ${botMode}`);
    if ((fieldsStatus && fieldsStatus.prefix) || (!fieldsStatus)) infoLines.push(`┃ Prefix: [ ${botPrefix} ]`);
    if ((fieldsStatus && fieldsStatus.version) || (!fieldsStatus)) infoLines.push(`┃ Version: ${botVersion}`);
    if ((fieldsStatus && fieldsStatus.host) || (!fieldsStatus)) {
      infoLines.push(`┃ Platform: ${deploymentPlatform.icon} ${deploymentPlatform.name}`);
    }
    if ((fieldsStatus && fieldsStatus.uptime) || (!fieldsStatus)) infoLines.push(`┃ Uptime: ${uptimeStr}`);
    if ((fieldsStatus && fieldsStatus.ram) || (!fieldsStatus)) {
      infoLines.push(`┃ RAM: ${memBar} ${memPercentDisplay}%`);
    }
    if ((fieldsStatus && fieldsStatus.usage) || (!fieldsStatus)) infoLines.push(`┃ Memory: ${usedMem}MB / ${totalMem}MB`);
    if ((fieldsStatus && fieldsStatus.timezone) || (!fieldsStatus)) {
      infoLines.push(`┃ Timezone: ${getTimezoneFromPhone(m.key.participant || m.key.remoteJid || '')}`);
    }

    if (infoLines.length > 0) {
      infoSection = `┌──⌈ \`${currentBotName}\` ⌋\n${infoLines.join('\n')}\n└────────────────\n`;
    }
  } else {
    // If no info fields are enabled, still show basic header
    infoSection = `*No additional information is enabled.*\n*Use .togglemenuinfo to customize*\n\n`;
  }

  const categorySections = [
`┌──⌈ \`GROUP MANAGEMENT\` ⌋
│ add
│ promote
│ promoteall
│ demote
│ demoteall
│ kick
│ kickall
│ ban
│ unban
│ clearbanlist
│ warn
│ resetwarn
│ setwarn
│ warnings
│ mute
│ unmute
│ lock
│ unlock
│ archive
│ unarchive
│ gctime
│ antilink
│ addbadword
│ removebadword
│ listbadword
│ welcome
│ goodbye
│ joinapproval
│ onlyadmins
│ leave
│ creategroup
└───────────────`,
`┌──⌈ \`AUTO MODERATION\` ⌋
│ antisticker
│ antiimage
│ antivideo
│ antiaudio
│ antimention
│ antistatusmention
│ antigrouplink
│ antidemote
│ antipromote
│ antibadword
│ antigroupcall
│ antispam
└───────────────`,
`┌──⌈ \`GROUP INFO & TOOLS\` ⌋
│ groupinfo
│ grouplink
│ tagadmin
│ tagall
│ hidetag
│ link
│ invite
│ revoke
│ setdesc
│ fangtrace
│ getgpp
│ getdesc
│ listadmins
│ togstatus
│ getparticipants
│ listonline
│ listinactive
│ approveall
│ rejectall
│ disp
│ theme
│ wallpaper
│ poll
│ event
│ addai
│ stickerreact
│ stickersound
│ stickerpack
└───────────────`,
`┌──⌈ \`MENU SETTINGS\` ⌋
│ menu
│ menu2
│ menustyle
│ togglemenuinfo
│ setmenuimage
│ restoremenuimage
└───────────────`,
`┌──⌈ \`OWNER CONTROLS\` ⌋
│ setbotname
│ resetbotname
│ setowner
│ resetowner
│ setprefix
│ prefix
│ iamowner
│ about
│ owner
│ block
│ unblock
│ blockdetect
│ blockall
│ unblockall
│ silent
│ anticall
│ mode
│ setpp
│ setfooter
│ repo
│ pair
│ antidelete
│ antideletestatus
│ antiedit
│ chatbot
│ shutdown
│ broadcast
└───────────────`,
`┌──⌈ \`CHANNEL MODE\` ⌋
│ setchannel
│ resetchannel
└───────────────`,
`┌──⌈ \`SYSTEM & MAINTENANCE\` ⌋
│ restart
│ workingreload
│ reloadenv
│ getsettings
│ setsetting
│ test
│ buttontest
│ callplay
│ vidcall
│ answerplay
│ disk
│ hostip
│ findcommands
│ latestupdates
│ panel
│ debugchat
│ ls
│ pwd
│ cat
│ head
│ tail
│ find
│ grep
│ stat
│ du
│ df
│ ps
│ envkeys
│ exec
│ package
└───────────────`,
`┌──⌈ \`SUDO\` ⌋
│ addsudo
│ delsudo
│ listsudo
│ getsudo
│ checksudo
│ clearsudo
│ sudomode
│ sudoinfo
│ mysudo
│ sudodebug
│ linksudo
└───────────────`,
`┌──⌈ \`CPANEL\` ⌋
│ setlink
│ setkey
│ nestconfig
│ createuser
│ createpanel
│ createunlimited
│ setpayment
│ prompt
│ cpanelmenu
└───────────────`,
`┌──⌈ \`AUTOMATION\` ⌋
│ autoread
│ autotyping
│ autorecording
│ autorecordtyping
│ autoreact
│ autoreactstatus
│ autoviewstatus
│ autobio
│ autorec
│ reactowner
└───────────────`,
`┌──⌈ \`PRIVACY CONTROLS\` ⌋
│ online
│ privacy
│ receipt
│ profilepic
│ viewer
│ lastseen
└───────────────`,
`┌──⌈ \`GENERAL UTILITIES\` ⌋
│ alive
│ ping
│ ping2
│ time
│ uptime
│ videocall
│ voicecall
│ define
│ remind
│ sessioninfo
│ genmusic
│ genlyrics
│ musicprompt
│ news
│ covid
│ weather
│ wiki
│ translate
│ iplookup
│ getip
│ getpp
│ getgpp
│ getdesc
│ listadmins
│ prefixinfo
│ platform
│ onwhatsapp
│ country
│ autovv
│ autovv2
│ pin
│ unpin
│ clearchat
└───────────────`,
`┌──⌈ \`CONVERSION & MEDIA\` ⌋
│ shorturl
│ url
│ fetch
│ qrencode
│ take
│ imgbb
│ save
│ rename
│ screenshot
│ inspect
│ toimage
│ tosticker
│ toaudio
│ tovoice
│ tts
│ trebleboost
│ jarvis
│ topdf
│ extractpdf
│ toword
│ extractword
│ toexcel
│ extractexcel
│ toppt
│ extractppt
└───────────────`,
`┌──⌈ \`CONTACT TOOLS\` ⌋
│ vcf
│ viewvcf
│ vv
│ vv2
└───────────────`,
`┌──⌈ \`MUSIC\` ⌋
│ play
│ song
│ video
│ videodoc
│ lyrics
│ shazam
│ spotify
└───────────────`,
`┌──⌈ \`MEDIA DOWNLOADS\` ⌋
│ tiktok
│ instagram
│ facebook
│ snapchat
│ apk
│ yts
│ ytplay
│ ytmp3
│ ytv
│ ytmp4
│ ytvdoc
│ videodl
│ playlist
│ xvideos
│ xnxx
│ mediafire
│ downloadurl
└───────────────`,
`┌──⌈ \`AI COMMANDS\` ⌋
│ gpt
│ chatgpt
│ gemini
│ cohere
│ copilot
│ bing
│ bard
│ claudeai
│ grok
│ groq
│ blackbox
│ mistral
│ metai
│ perplexity
│ qwenai
│ ilama
│ venice
│ wormgpt
│ deepseek
│ chatbot
├─ Open Source AI ─
│ falcon
│ wizard
│ vicuna
│ zephyr
│ mixtral
│ dolphin
│ phi
│ nous
│ openchat
│ orca
│ codellama
│ solar
│ starcoder
│ yi
│ internlm
│ chatglm
│ nemotron
│ neural
│ openhermes
│ command
│ tinyllama
│ replitai
└───────────────`,
`┌──⌈ \`AI GENERATION\` ⌋
│ imagine
│ imagegen
│ flux
│ analyze
│ suno
│ speechwriter
│ humanizer
│ summarize
│ totext
│ removebg
│ enlarger
│ erase
│ vision
│ visionpro
└───────────────`,
`┌──⌈ \`AI TOOLS\` ⌋
│ videogen
│ aiscanner
│ aimenu
│ brandlogo
│ companylogo
│ logoai
└───────────────`,
`┌──⌈ \`AI VIDEO EFFECTS\` ⌋
│ tigervideo
│ introvideo
│ lightningpubg
│ lovevideo
│ videogen
└───────────────`,
`┌──⌈ \`IMAGE TOOLS\` ⌋
│ image
│ imagegen
│ imagine
│ anime
│ art
│ real
│ remini
│ vision
│ visionpro
└───────────────`,
`┌──⌈ \`SPORTS\` ⌋
│ football
│ matchstats
│ sportsnews
│ teamnews
│ basketball
│ cricket
│ f1
│ nfl
│ mma
│ tennis
│ baseball
│ hockey
│ golf
│ sportsmenu
└───────────────`,
`┌──⌈ \`ETHICAL HACKING\` ⌋
│ whois
│ dnslookup
│ subdomain
│ reverseip
│ geoip
│ portscan
│ headers
│ traceroute
│ asnlookup
│ shodan
│ pinghost
│ latency
│ sslcheck
│ tlsinfo
│ openports
│ firewallcheck
│ maclookup
│ bandwidthtest
│ securityheaders
│ wafdetect
│ robotscheck
│ sitemap
│ cmsdetect
│ techstack
│ cookiescan
│ redirectcheck
│ xsscheck
│ sqlicheck
│ csrfcheck
│ clickjackcheck
│ directoryscan
│ exposedfiles
│ misconfigcheck
│ cvecheck
│ hashidentify
│ hashcheck
│ bcryptcheck
│ passwordstrength
│ leakcheck
│ metadata
│ filehash
│ malwarecheck
│ urlscan
│ phishcheck
│ nmap
│ ipinfo
│ nglattack
│ securitymenu
└───────────────`,
`┌──⌈ \`LOGO DESIGN STUDIO\` ⌋
│ goldlogo
│ silverlogo
│ platinumlogo
│ chromelogo
│ diamondlogo
│ bronzelogo
│ steellogo
│ copperlogo
│ titaniumlogo
│ firelogo
│ icelogo
│ iceglowlogo
│ lightninglogo
│ aqualogo
│ rainbowlogo
│ sunlogo
│ moonlogo
│ dragonlogo
│ phoenixlogo
│ wizardlogo
│ crystallogo
│ darkmagiclogo
│ shadowlogo
│ smokelogo
│ bloodlogo
│ neonlogo
│ glowlogo
│ gradientlogo
│ matrixlogo
└───────────────`,
`┌──⌈ \`GITHUB TOOLS\` ⌋
│ gitclone
│ repanalyze
│ zip
│ update
│ repo
└───────────────`,
`┌──⌈ \`ANIME REACTIONS\` ⌋
│ animemenu
│ awoo
│ bully
│ cringe
│ cry
│ cuddle
│ dance
│ glomp
│ highfive
│ hug
│ kill
│ kiss
│ lick
│ megumin
│ neko
│ pat
│ shinobu
│ trap
│ trap2
│ waifu
│ wink
│ yeet
└───────────────`,
`┌──⌈ \`GAMES\` ⌋
│ wordle
│ hangman
│ numberguess
│ memory
│ slots
│ blackjack
│ trivia
│ chess
│ snake
│ quiz
│ tictactoe
│ emojimix
│ truth
│ dare
│ truthdetector
│ joke
│ quote
└───────────────`,
`┌──⌈ \`FUN & TOOLS\` ⌋
│ bf
│ gf
│ couple
│ gay
│ getjid
│ device
│ movie
│ trailer
│ readsite
│ goodmorning
│ goodnight
│ channelstatus
│ hack
└───────────────`,
`┌──⌈ \`ECONOMY\` ⌋
│ balance
│ daily
│ work
│ deposit
│ withdraw
│ pay
│ rob
│ gamble
│ leaderboard
│ profile
│ economymenu
└───────────────`,
`┌──⌈ \`QUICK COMMANDS\` ⌋
│ p
│ up
└───────────────`,
`┌──⌈ \`EPHOTO TEXT EFFECTS\` ⌋
│ neon
│ colorfulglow
│ advancedglow
│ neononline
│ blueneon
│ neontext
│ neonlight
│ greenneon
│ greenlightneon
│ blueneonlogo
│ galaxyneon
│ retroneon
│ multicolorneon
│ hackerneon
│ devilwings
│ glowtext
│ blackpinkneon
│ neonglitch
│ colorfulneonlight
│ wooden3d
│ cubic3d
│ wooden3donline
│ water3d
│ cuongthi3d
│ text3d
│ graffiti3d
│ silver3d
│ style3d
│ metal3d
│ ruby3d
│ birthday3d
│ metallogo3d
│ pig3d
│ avengers3d
│ hologram3d
│ gradient3d
│ stone3d
│ space3d
│ sand3d
│ gradienttext3d
│ lightbulb3d
│ snow3d
│ papercut3d
│ underwater3d
│ shinymetallic3d
│ gradientstyle3d
│ beach3d
│ crack3d
│ wood3d
│ americanflag3d
│ christmas3d
│ nigeriaflag3d
│ christmassnow3d
│ goldenchristmas3d
│ decorativemetal3d
│ colorfulpaint3d
│ glossysilver3d
│ balloon3d
│ comic3d
│ ephotomenu
└───────────────`,
`${getFooter(m.key.participant || m.key.remoteJid)}`
  ];

  const readMoreSep = Array.from({ length: 550 }, (_, i) => ['\u200E','\u200F','\u200B','\u200C','\u200D','\u2060','\uFEFF'][i % 7]).join('');
  const commandsText = categorySections.join(`\n${readMoreSep}\n`);
  
  const menulist = `${infoSection}${readMoreSep}\n${commandsText}`;

  try {
    await sock.sendMessage(jid, { text: menulist }, { quoted: fkontak });

    console.log(`\u{2705} ${currentBotName} menu sent as text message`);
  } catch (error) {
    console.error("Error sending menu:", error);
    await sock.sendMessage(jid, { text: menulist }, { quoted: fkontak });
    console.log(`\u{2705} ${currentBotName} menu sent as text (fallback)`);
  }
  
  break;
}

case 3: {
  const currentBotName = _getBotName();
  await sock.sendMessage(jid, { text: `\u{26A1} ${currentBotName} menu loading...`, _skipChannelMode: true }, { quoted: m });
  await new Promise(resolve => setTimeout(resolve, 800));

  // ========== REST OF YOUR EXISTING CODE ==========
  // \u{1F5BC}️ Full info + image + commands (with individual toggles)
  let finalCaption = "";
  
  // ========== IMPROVED HELPER FUNCTION ==========
  const createReadMoreEffect = (text1, text2) => {
    /**
     * Creates WhatsApp's "Read more" effect using invisible characters
     * @param {string} text1 - First part (visible before "Read more")
     * @param {string} text2 - Second part (hidden after "Read more")
     * @returns {string} Formatted text with "Read more" effect
     */
    
    // WhatsApp needs MORE invisible characters to trigger "Read more"
    // Use 500+ characters for better reliability
    const invisibleChars = [
      '\u200E',    // LEFT-TO-RIGHT MARK
      '\u200F',    // RIGHT-TO-LEFT MARK
      '\u200B',    // ZERO WIDTH SPACE
      '\u200C',    // ZERO WIDTH NON-JOINER
      '\u200D',    // ZERO WIDTH JOINER
      '\u2060',    // WORD JOINER
      '\uFEFF',    // ZERO WIDTH NO-BREAK SPACE
    ];
    
    // Create a LONG string of invisible characters (500-600 chars)
    // WhatsApp needs enough to break the line detection
    const invisibleString = Array.from({ length: 550 }, 
      (_, i) => invisibleChars[i % invisibleChars.length]
    ).join('');
    
    // Add a newline after invisible characters for cleaner break
    return `${text1}${invisibleString}\n${text2}`;
  };
  // ========== END OF HELPER FUNCTION ==========
  
  // Add these helper functions at the start of case 7
  const getBotMode = () => {
    try {
      const possiblePaths = [
        './bot_mode.json',
        path.join(__dirname, 'bot_mode.json'),
        path.join(__dirname, '../bot_mode.json'),
        path.join(__dirname, '../../bot_mode.json'),
        path.join(__dirname, '../../../bot_mode.json'),
        path.join(__dirname, '../commands/owner/bot_mode.json'),
      ];
      
      for (const modePath of possiblePaths) {
        if (fs.existsSync(modePath)) {
          try {
            const modeData = JSON.parse(fs.readFileSync(modePath, 'utf8'));
            
            if (modeData.mode) {
              let displayMode;
              switch(modeData.mode.toLowerCase()) {
                case 'public':
                  displayMode = '\u{1F30D} Public';
                  break;
                case 'silent':
                  displayMode = '\u{1F507} Silent';
                  break;
                case 'private':
                  displayMode = '\u{1F512} Private';
                  break;
                case 'group-only':
                  displayMode = '\u{1F465} Group Only';
                  break;
                case 'maintenance':
                  displayMode = '\u{1F6E0}️ Maintenance';
                  break;
                default:
                  displayMode = `\u{2699}️ ${modeData.mode.charAt(0).toUpperCase() + modeData.mode.slice(1)}`;
              }
              return displayMode;
            }
          } catch (parseError) {}
        }
      }
      
      // Fallback to global variables
      if (global.BOT_MODE) {
        return global.BOT_MODE === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      if (global.mode) {
        return global.mode === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      if (process.env.BOT_MODE) {
        return process.env.BOT_MODE === 'silent' ? '\u{1F507} Silent' : '\u{1F30D} Public';
      }
      
    } catch (error) {}
    
    return '\u{1F30D} Public';
  };
  
  const getOwnerName = () => {
    try {
      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, 'bot_settings.json'),
        path.join(__dirname, '../bot_settings.json'),
        path.join(__dirname, '../../bot_settings.json'),
      ];
      
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            
            if (settings.ownerName && settings.ownerName.trim() !== '') {
              return settings.ownerName.trim();
            }
          } catch (parseError) {}
        }
      }
      
      const ownerPath = path.join(__dirname, '../../owner.json');
      if (fs.existsSync(ownerPath)) {
        const ownerData = fs.readFileSync(ownerPath, 'utf8');
        const ownerInfo = JSON.parse(ownerData);
        
        if (ownerInfo.owner && ownerInfo.owner.trim() !== '') {
          return ownerInfo.owner.trim();
        } else if (ownerInfo.number && ownerInfo.number.trim() !== '') {
          return ownerInfo.number.trim();
        } else if (ownerInfo.phone && ownerInfo.phone.trim() !== '') {
          return ownerInfo.phone.trim();
        } else if (ownerInfo.contact && ownerInfo.contact.trim() !== '') {
          return ownerInfo.contact.trim();
        } else if (Array.isArray(ownerInfo) && ownerInfo.length > 0) {
          const owner = typeof ownerInfo[0] === 'string' ? ownerInfo[0] : 'WOLF';
          return owner;
        }
      }
      
      if (global.OWNER_NAME) {
        return global.OWNER_NAME;
      }
      if (global.owner) {
        return global.owner;
      }
      if (process.env.OWNER_NUMBER) {
        return process.env.OWNER_NUMBER;
      }
      
    } catch (error) {}
    
    return 'WOLF';
  };
  
  const getBotPrefix = () => {
    try {
      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, 'bot_settings.json'),
        path.join(__dirname, '../bot_settings.json'),
        path.join(__dirname, '../../bot_settings.json'),
      ];
      
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            
            if (settings.prefix && settings.prefix.trim() !== '') {
              return settings.prefix.trim();
            }
          } catch (parseError) {}
        }
      }
      
      if (global.prefix) {
        return global.prefix;
      }
      
      if (process.env.PREFIX) {
        return process.env.PREFIX;
      }
      
    } catch (error) {}
    
    return '.';
  };
  
  const getBotVersion = () => {
    try {
      if (global.VERSION) return global.VERSION;
      if (global.version) return global.version;
      if (process.env.VERSION) return process.env.VERSION;

      const ownerPath = path.join(__dirname, '../../owner.json');
      if (fs.existsSync(ownerPath)) {
        const ownerData = fs.readFileSync(ownerPath, 'utf8');
        const ownerInfo = JSON.parse(ownerData);
        if (ownerInfo.version && ownerInfo.version.trim() !== '') {
          return ownerInfo.version.trim();
        }
      }

      const botSettingsPaths = [
        './bot_settings.json',
        path.join(__dirname, '../../bot_settings.json'),
      ];
      for (const settingsPath of botSettingsPaths) {
        if (fs.existsSync(settingsPath)) {
          try {
            const settingsData = fs.readFileSync(settingsPath, 'utf8');
            const settings = JSON.parse(settingsData);
            if (settings.version && settings.version.trim() !== '') {
              return settings.version.trim();
            }
          } catch (parseError) {}
        }
      }
    } catch (error) {}
    return '1.1.7';
  };
  
  // ========== IMPROVED DEPLOYMENT PLATFORM DETECTION ==========
  const getDeploymentPlatform = () => {
    // Check Heroku FIRST (most specific env variables)
    if (process.env.HEROKU_APP_NAME ||
        process.env.DYNO ||
        process.env.HEROKU_API_KEY ||
        (process.env.PORT && process.env.PORT !== '3000' && process.env.PORT !== '8080')) {
      return {
        name: 'Heroku',
        status: 'Active',
        icon: '\u{1F9B8}'
      };
    }
    // Check Render
    else if (process.env.RENDER_SERVICE_ID ||
             process.env.RENDER_SERVICE_NAME ||
             process.env.RENDER) {
      return {
        name: 'Render',
        status: 'Active',
        icon: '\u{26A1}'
      };
    }
    // Check Railway
    else if (process.env.RAILWAY_ENVIRONMENT ||
             process.env.RAILWAY_PROJECT_NAME ||
             process.env.RAILWAY_SERVICE_NAME) {
      return {
        name: 'Railway',
        status: 'Active',
        icon: '\u{1F682}'
      };
    }
    // Check Replit
    else if (process.env.REPL_ID ||
             process.env.REPLIT_DB_URL ||
             process.env.REPLIT_USER ||
             process.env.REPL_SLUG) {
      return {
        name: 'Replit',
        status: 'Active',
        icon: '\u{1F300}'
      };
    }
    // Check Vercel
    else if (process.env.VERCEL ||
             process.env.VERCEL_ENV ||
             process.env.VERCEL_URL) {
      return {
        name: 'Vercel',
        status: 'Active',
        icon: '▲'
      };
    }
    // Check Glitch
    else if (process.env.GLITCH_PROJECT_REMIX ||
             process.env.PROJECT_REMIX_CHAIN ||
             process.env.GLITCH) {
      return {
        name: 'Glitch',
        status: 'Active',
        icon: '\u{1F38F}'
      };
    }
    // Check Koyeb
    else if (process.env.KOYEB_APP ||
             process.env.KOYEB_REGION ||
             process.env.KOYEB_SERVICE) {
      return {
        name: 'Koyeb',
        status: 'Active',
        icon: '\u{2601}️'
      };
    }
    // Check Cyclic
    else if (process.env.CYCLIC_URL ||
             process.env.CYCLIC_APP_ID ||
             process.env.CYCLIC_DB) {
      return {
        name: 'Cyclic',
        status: 'Active',
        icon: '\u{1F504}'
      };
    }
    // Check Panel/Pterodactyl
    else if (process.env.PANEL ||
             process.env.PTERODACTYL ||
             process.env.NODE_ENV === 'production' &&
             (process.platform === 'linux' && !process.env.SSH_CONNECTION)) {
      return {
        name: 'Panel/VPS',
        status: 'Active',
        icon: '\u{1F5A5}️'
      };
    }
    // Check SSH/VPS
    else if (process.env.SSH_CONNECTION ||
             process.env.SSH_CLIENT ||
             (process.platform === 'linux' && process.env.USER === 'root')) {
      return {
        name: 'VPS/SSH',
        status: 'Active',
        icon: '\u{1F5A5}️'
      };
    }
    // Check OS
    else if (process.platform === 'win32') {
      return {
        name: 'Windows PC',
        status: 'Active',
        icon: '\u{1F4BB}'
      };
    } else if (process.platform === 'darwin') {
      return {
        name: 'MacOS',
        status: 'Active',
        icon: '\u{1F34E}'
      };
    } else if (process.platform === 'linux') {
      return {
        name: 'Linux Local',
        status: 'Active',
        icon: '\u{1F427}'
      };
    } else {
      return {
        name: 'Local Machine',
        status: 'Active',
        icon: '\u{1F3E0}'
      };
    }
  };
  
  // Load bot information using helper functions
  const ownerName = getOwnerName();
  const botPrefix = getBotPrefix();
  const botVersion = getBotVersion();
  const botMode = getBotMode();
  const deploymentPlatform = getPlatformInfo();
  
//   // Add bot name header before the info section
//   let infoSection = `┌────────────────
// │ \u{1F43A} *${currentBotName} MENU* \u{1F43A}
// └────────────────\n\n`;
  


  let infoSection = "";

  const fieldsStatus = getAllFieldsStatus(menuStyleNumber);

  let hasInfoFields = false;
  if (fieldsStatus && typeof fieldsStatus === 'object') {
    hasInfoFields = Object.values(fieldsStatus).some(val => val);
  } else {
    hasInfoFields = true;
  }

  if (hasInfoFields) {
    const uptime = process.uptime();
    const h = Math.floor(uptime / 3600);
    const mnt = Math.floor((uptime % 3600) / 60);
    const s = Math.floor(uptime % 60);
    const uptimeStr = `${h}h ${mnt}m ${s}s`;

    const mem = process.memoryUsage();
    const usedMemMB = mem.heapUsed / 1024 / 1024;
    const totalMemMB = mem.heapTotal / 1024 / 1024;
    const usedMem = usedMemMB.toFixed(1);
    const totalMem = totalMemMB.toFixed(1);
    const memPercent = Math.round((usedMemMB / totalMemMB) * 100);
    const memPercentDisplay = memPercent;
    const filledBars = Math.round((memPercent / 100) * 10);
    const emptyBars = 10 - filledBars;
    const memBar = "█".repeat(filledBars) + "░".repeat(emptyBars);

    const infoLines = [];

    if ((fieldsStatus && fieldsStatus.user) || (!fieldsStatus)) infoLines.push(`┃ User: ▣ ${m.pushName || "Anonymous"}`);
    if ((fieldsStatus && fieldsStatus.owner) || (!fieldsStatus)) infoLines.push(`┃ Owner: ${ownerName}`);
    if ((fieldsStatus && fieldsStatus.mode) || (!fieldsStatus)) infoLines.push(`┃ Mode: ${botMode}`);
    if ((fieldsStatus && fieldsStatus.prefix) || (!fieldsStatus)) infoLines.push(`┃ Prefix: [ ${botPrefix} ]`);
    if ((fieldsStatus && fieldsStatus.version) || (!fieldsStatus)) infoLines.push(`┃ Version: ${botVersion}`);
    if ((fieldsStatus && fieldsStatus.host) || (!fieldsStatus)) {
      infoLines.push(`┃ Platform: ${deploymentPlatform.icon} ${deploymentPlatform.name}`);
    }
    if ((fieldsStatus && fieldsStatus.timezone) || (!fieldsStatus)) {
      infoLines.push(`┃ Timezone: ${getTimezoneFromPhone(m.key.participant || m.key.remoteJid || '')}`);
    }
    if ((fieldsStatus && fieldsStatus.uptime) || (!fieldsStatus)) infoLines.push(`┃ Uptime: ${uptimeStr}`);
    if ((fieldsStatus && fieldsStatus.ram) || (!fieldsStatus)) infoLines.push(`┃ RAM: ${memBar} ${memPercentDisplay}%`);
    if ((fieldsStatus && fieldsStatus.usage) || (!fieldsStatus)) infoLines.push(`┃ Memory: ${usedMem}MB / ${totalMem}MB`);

    if (infoLines.length > 0) {
      infoSection = `┌──⌈ \`${currentBotName}\` ⌋\n${infoLines.join('\n')}\n└────────────────\n\n`;
    }
  } else {
    infoSection = `*No additional information is enabled.*\n*Use .togglemenuinfo to customize*\n\n`;
  }

  const categorySections = [
`┌──⌈ \`GROUP MANAGEMENT\` ⌋
│ add
│ promote
│ promoteall
│ demote
│ demoteall
│ kick
│ kickall
│ ban
│ unban
│ clearbanlist
│ warn
│ resetwarn
│ setwarn
│ warnings
│ mute
│ unmute
│ lock
│ unlock
│ archive
│ unarchive
│ gctime
│ antilink
│ addbadword
│ removebadword
│ listbadword
│ welcome
│ goodbye
│ joinapproval
│ onlyadmins
│ leave
│ creategroup
└───────────────`,
`┌──⌈ \`AUTO MODERATION\` ⌋
│ antisticker
│ antiimage
│ antivideo
│ antiaudio
│ antimention
│ antistatusmention
│ antigrouplink
│ antidemote
│ antipromote
│ antibadword
│ antigroupcall
│ antispam
└───────────────`,
`┌──⌈ \`GROUP INFO & TOOLS\` ⌋
│ groupinfo
│ grouplink
│ tagadmin
│ tagall
│ hidetag
│ link
│ invite
│ revoke
│ setdesc
│ fangtrace
│ getgpp
│ getdesc
│ listadmins
│ togstatus
│ getparticipants
│ listonline
│ listinactive
│ approveall
│ rejectall
│ disp
│ theme
│ wallpaper
│ poll
│ event
│ addai
│ stickerreact
│ stickersound
│ stickerpack
└───────────────`,
`┌──⌈ \`MENU SETTINGS\` ⌋
│ menu
│ menu2
│ menustyle
│ togglemenuinfo
│ setmenuimage
│ restoremenuimage
└───────────────`,
`┌──⌈ \`OWNER CONTROLS\` ⌋
│ setbotname
│ resetbotname
│ setowner
│ resetowner
│ setprefix
│ prefix
│ iamowner
│ about
│ owner
│ block
│ unblock
│ blockdetect
│ blockall
│ unblockall
│ silent
│ anticall
│ mode
│ setpp
│ setfooter
│ repo
│ pair
│ antidelete
│ antideletestatus
│ antiedit
│ chatbot
│ shutdown
│ broadcast
└───────────────`,
`┌──⌈ \`CHANNEL MODE\` ⌋
│ setchannel
│ resetchannel
└───────────────`,
`┌──⌈ \`SYSTEM & MAINTENANCE\` ⌋
│ restart
│ workingreload
│ reloadenv
│ getsettings
│ setsetting
│ test
│ buttontest
│ callplay
│ vidcall
│ answerplay
│ disk
│ hostip
│ findcommands
│ latestupdates
│ panel
│ debugchat
│ ls
│ pwd
│ cat
│ head
│ tail
│ find
│ grep
│ stat
│ du
│ df
│ ps
│ envkeys
│ exec
│ package
└───────────────`,
`┌──⌈ \`CPANEL\` ⌋
│ setlink
│ setkey
│ nestconfig
│ createuser
│ createpanel
│ createunlimited
│ setpayment
│ prompt
│ cpanelmenu
└───────────────`,
`┌──⌈ \`SUDO\` ⌋
│ addsudo
│ delsudo
│ listsudo
│ getsudo
│ checksudo
│ clearsudo
│ sudomode
│ sudoinfo
│ mysudo
│ sudodebug
│ linksudo
└───────────────`,
`┌──⌈ \`AUTOMATION\` ⌋
│ autoread
│ autotyping
│ autorecording
│ autorecordtyping
│ autoreact
│ autoreactstatus
│ autoviewstatus
│ autobio
│ autorec
│ reactowner
└───────────────`,
`┌──⌈ \`PRIVACY CONTROLS\` ⌋
│ online
│ privacy
│ receipt
│ profilepic
│ viewer
│ lastseen
└───────────────`,
`┌──⌈ \`GENERAL UTILITIES\` ⌋
│ alive
│ ping
│ ping2
│ time
│ uptime
│ videocall
│ voicecall
│ define
│ remind
│ sessioninfo
│ genmusic
│ genlyrics
│ musicprompt
│ news
│ covid
│ weather
│ wiki
│ translate
│ iplookup
│ getip
│ getpp
│ getgpp
│ getdesc
│ listadmins
│ prefixinfo
│ platform
│ onwhatsapp
│ country
│ autovv
│ autovv2
│ pin
│ unpin
│ clearchat
└───────────────`,
`┌──⌈ \`CONVERSION & MEDIA\` ⌋
│ shorturl
│ url
│ fetch
│ qrencode
│ take
│ imgbb
│ save
│ rename
│ screenshot
│ inspect
│ toimage
│ tosticker
│ toaudio
│ tovoice
│ tts
│ trebleboost
│ jarvis
│ topdf
│ extractpdf
│ toword
│ extractword
│ toexcel
│ extractexcel
│ toppt
│ extractppt
└───────────────`,
`┌──⌈ \`CONTACT TOOLS\` ⌋
│ vcf
│ viewvcf
│ vv
│ vv2
└───────────────`,
`┌──⌈ \`MUSIC\` ⌋
│ play
│ song
│ video
│ videodoc
│ lyrics
│ shazam
│ spotify
└───────────────`,
`┌──⌈ \`MEDIA DOWNLOADS\` ⌋
│ tiktok
│ instagram
│ facebook
│ snapchat
│ apk
│ yts
│ ytplay
│ ytmp3
│ ytv
│ ytmp4
│ ytvdoc
│ videodl
│ playlist
│ xvideos
│ xnxx
│ mediafire
│ downloadurl
└───────────────`,
`┌──⌈ \`AI COMMANDS\` ⌋
│ gpt
│ chatgpt
│ gemini
│ cohere
│ copilot
│ bing
│ bard
│ claudeai
│ grok
│ groq
│ blackbox
│ mistral
│ metai
│ perplexity
│ qwenai
│ ilama
│ venice
│ wormgpt
│ deepseek
│ chatbot
├─ Open Source AI ─
│ falcon
│ wizard
│ vicuna
│ zephyr
│ mixtral
│ dolphin
│ phi
│ nous
│ openchat
│ orca
│ codellama
│ solar
│ starcoder
│ yi
│ internlm
│ chatglm
│ nemotron
│ neural
│ openhermes
│ command
│ tinyllama
│ replitai
└───────────────`,
`┌──⌈ \`AI GENERATION\` ⌋
│ imagine
│ imagegen
│ flux
│ analyze
│ suno
│ speechwriter
│ humanizer
│ summarize
│ totext
│ removebg
│ enlarger
│ erase
│ vision
│ visionpro
└───────────────`,
`┌──⌈ \`AI TOOLS\` ⌋
│ videogen
│ aiscanner
│ aimenu
│ brandlogo
│ companylogo
│ logoai
└───────────────`,
`┌──⌈ \`AI VIDEO EFFECTS\` ⌋
│ tigervideo
│ introvideo
│ lightningpubg
│ lovevideo
│ videogen
└───────────────`,
`┌──⌈ \`IMAGE TOOLS\` ⌋
│ image
│ imagegen
│ imagine
│ anime
│ art
│ real
│ remini
│ vision
│ visionpro
└───────────────`,
`┌──⌈ \`SPORTS\` ⌋
│ football
│ matchstats
│ sportsnews
│ teamnews
│ basketball
│ cricket
│ f1
│ nfl
│ mma
│ tennis
│ baseball
│ hockey
│ golf
│ sportsmenu
└───────────────`,
`┌──⌈ \`ETHICAL HACKING\` ⌋
│ whois
│ dnslookup
│ subdomain
│ reverseip
│ geoip
│ portscan
│ headers
│ traceroute
│ asnlookup
│ shodan
│ pinghost
│ latency
│ sslcheck
│ tlsinfo
│ openports
│ firewallcheck
│ maclookup
│ bandwidthtest
│ securityheaders
│ wafdetect
│ robotscheck
│ sitemap
│ cmsdetect
│ techstack
│ cookiescan
│ redirectcheck
│ xsscheck
│ sqlicheck
│ csrfcheck
│ clickjackcheck
│ directoryscan
│ exposedfiles
│ misconfigcheck
│ cvecheck
│ hashidentify
│ hashcheck
│ bcryptcheck
│ passwordstrength
│ leakcheck
│ metadata
│ filehash
│ malwarecheck
│ urlscan
│ phishcheck
│ nmap
│ ipinfo
│ nglattack
│ securitymenu
└───────────────`,
`┌──⌈ \`LOGO DESIGN STUDIO\` ⌋
│ goldlogo
│ silverlogo
│ platinumlogo
│ chromelogo
│ diamondlogo
│ bronzelogo
│ steellogo
│ copperlogo
│ titaniumlogo
│ firelogo
│ icelogo
│ iceglowlogo
│ lightninglogo
│ aqualogo
│ rainbowlogo
│ sunlogo
│ moonlogo
│ dragonlogo
│ phoenixlogo
│ wizardlogo
│ crystallogo
│ darkmagiclogo
│ shadowlogo
│ smokelogo
│ bloodlogo
│ neonlogo
│ glowlogo
│ gradientlogo
│ matrixlogo
└───────────────`,
`┌──⌈ \`GITHUB TOOLS\` ⌋
│ gitclone
│ repanalyze
│ zip
│ update
│ repo
└───────────────`,
`┌──⌈ \`ANIME REACTIONS\` ⌋
│ animemenu
│ awoo
│ bully
│ cringe
│ cry
│ cuddle
│ dance
│ glomp
│ highfive
│ hug
│ kill
│ kiss
│ lick
│ megumin
│ neko
│ pat
│ shinobu
│ trap
│ trap2
│ waifu
│ wink
│ yeet
└───────────────`,
`┌──⌈ \`GAMES\` ⌋
│ wordle
│ hangman
│ numberguess
│ memory
│ slots
│ blackjack
│ trivia
│ chess
│ snake
│ quiz
│ tictactoe
│ emojimix
│ truth
│ dare
│ truthdetector
│ joke
│ quote
└───────────────`,
`┌──⌈ \`FUN & TOOLS\` ⌋
│ bf
│ gf
│ couple
│ gay
│ getjid
│ device
│ movie
│ trailer
│ readsite
│ goodmorning
│ goodnight
│ channelstatus
│ hack
└───────────────`,
`┌──⌈ \`ECONOMY\` ⌋
│ balance
│ daily
│ work
│ deposit
│ withdraw
│ pay
│ rob
│ gamble
│ leaderboard
│ profile
│ economymenu
└───────────────`,
`┌──⌈ \`QUICK COMMANDS\` ⌋
│ p
│ up
└───────────────`,
`┌──⌈ \`EPHOTO TEXT EFFECTS\` ⌋
│ neon
│ colorfulglow
│ advancedglow
│ neononline
│ blueneon
│ neontext
│ neonlight
│ greenneon
│ greenlightneon
│ blueneonlogo
│ galaxyneon
│ retroneon
│ multicolorneon
│ hackerneon
│ devilwings
│ glowtext
│ blackpinkneon
│ neonglitch
│ colorfulneonlight
│ wooden3d
│ cubic3d
│ wooden3donline
│ water3d
│ cuongthi3d
│ text3d
│ graffiti3d
│ silver3d
│ style3d
│ metal3d
│ ruby3d
│ birthday3d
│ metallogo3d
│ pig3d
│ avengers3d
│ hologram3d
│ gradient3d
│ stone3d
│ space3d
│ sand3d
│ gradienttext3d
│ lightbulb3d
│ snow3d
│ papercut3d
│ underwater3d
│ shinymetallic3d
│ gradientstyle3d
│ beach3d
│ crack3d
│ wood3d
│ americanflag3d
│ christmas3d
│ nigeriaflag3d
│ christmassnow3d
│ goldenchristmas3d
│ decorativemetal3d
│ colorfulpaint3d
│ glossysilver3d
│ balloon3d
│ comic3d
│ ephotomenu
└───────────────`,
`${getFooter(m.key.participant || m.key.remoteJid)}`
  ];

  const readMoreSep = Array.from({ length: 550 }, (_, i) => ['\u200E','\u200F','\u200B','\u200C','\u200D','\u2060','\uFEFF'][i % 7]).join('');
  const commandsText = categorySections.join(`\n${readMoreSep}\n`);
  finalCaption = `${infoSection}${readMoreSep}\n${commandsText}`;

  const media = await getMenuMedia();
  if (!media) {
    await sock.sendMessage(jid, { text: "\u{26A0}️ Menu media not found!" }, { quoted: m });
    return;
  }
  if (isStyle3) {
    const style3Buttons = [
      { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: 'Open Repository', url: REPO_URL, merchant_url: REPO_URL }) },
      { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: 'Deploy with nodeX', url: 'https://nodex.wolvarex.com', merchant_url: 'https://nodex.wolvarex.com' }) }
    ];
    const { sendInteractiveWithImage } = await import('../../lib/buttonHelper.js');
    await sendInteractiveWithImage(sock, jid, {
      bodyText: finalCaption,
      footerText: '',
      buttons: style3Buttons,
      imageBuffer: media.type === 'image' ? media.buffer : null,
      videoBuffer: media.type === 'gif' && media.mp4Buffer ? media.mp4Buffer : null
    });
  } else if (media.type === 'gif' && media.mp4Buffer) {
    await sock.sendMessage(jid, { video: media.mp4Buffer, gifPlayback: true, caption: finalCaption, mimetype: "video/mp4" }, { quoted: m });
  } else {
    await sock.sendMessage(jid, { image: media.buffer, caption: finalCaption, mimetype: "image/jpeg" }, { quoted: m });
  }
  
  console.log(`\u{2705} ${currentBotName} menu sent with "Read more" effect`);
  break;
}
      }

      console.log(`\x1b[32m\u{2705} Menu sent\x1b[0m`);

    } catch (err) {
      if (err?.code === 'ENOSPC') throw err;
      console.error("\u{274C} [MENU] ERROR:", err);
      try { await sock.sendMessage(jid, { text: "\u{26A0} Failed to load menu." }, { quoted: m }); } catch {}
    }
  },
};
