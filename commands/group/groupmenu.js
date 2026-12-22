import { sendSubMenu, getBotName } from '../../lib/menuHelper.js';
import { GROUP } from '../../lib/emojis.js';

export default {
  name: "groupmenu",
  alias: ["gmenu", "grouphelp", "groupcmds"],
  desc: "Shows group management commands",
  category: "Group",
  usage: ".groupmenu",

  async execute(sock, m, args, PREFIX) {
    const jid = m.key.remoteJid;
    const botName = getBotName();

    const commandsText = `╭─⊷ *${GROUP.SHIELD} ADMIN & MODERATION*
│
│  • add
│  • promote
│  • promoteall
│  • demote
│  • demoteall
│  • kick
│  • kickall
│  • kickinactive
│  • ban
│  • unban
│  • clearbanlist
│  • warn
│  • resetwarn
│  • setwarn
│  • warnings
│  • mute
│  • unmute
│  • welcome
│  • goodbye
│  • joinapproval
│  • onlyadmins
│  • leave
│  • join
│  • creategroup
│
╰─⊷

╭─⊷ *${GROUP.BAN} AUTO-MODERATION*
│
│  • antibot
│  • antilink
│  • antisticker
│  • antiimage
│  • antivideo
│  • antiaudio
│  • antimention
│  • antistatusmention
│  • antigrouplink
│  • antidemote
│  • antipromote
│  • antileave
│
╰─⊷

╭─⊷ *${GROUP.CHART} GROUP INFO & TOOLS*
│
│  • groupinfo
│  • grouplink
│  • tagall
│  • tagadmin
│  • hidetag
│  • link
│  • revoke
│  • setdesc
│  • getparticipants
│  • listonline
│  • listinactive
│  • approveall
│  • rejectall
│  • disp
│  • poll
│  • event
│  • addai
│  • stickerreact
│  • stickersound
│  • stickerpack
│
╰─⊷`;

    await sendSubMenu(sock, jid, `${GROUP.HOME} GROUP MENU`, commandsText, m, PREFIX);
  }
};
