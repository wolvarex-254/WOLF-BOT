import { sendSubMenu, getBotName } from '../../lib/menuHelper.js';

export default {
  name: "ownermenu",
  alias: ["omenu"],
  desc: "Shows owner-only commands",
  category: "Owner",
  usage: ".ownermenu",

  async execute(sock, m, args, PREFIX) {
    const jid = m.key.remoteJid;
    const botName = getBotName();

    const commandsText = `╭─⊷ *${EMOJI.LIGHTNING} CORE MANAGEMENT*
│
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
│  • silent
│  • anticall
│  • mode
│  • setpp
│  • setfooter
│  • repo
│  • pair
│
╰─⊷

╭─⊷ *${EMOJI.LOCK_WITH_KEY} PROTECTION SYSTEMS*
│
│  • antidelete
│  • antideletestatus
│  • antiedit
│  • antispam
│
╰─⊷

╭─⊷ *${EMOJI.REFRESH} SYSTEM & MAINTENANCE*
│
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
│  • panel
│  • checkbotname
│  • disp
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
╰─⊷

╭─⊷ *${EMOJI.SETTINGS} AUTOMATION*
│
│  • autoread
│  • autotyping
│  • autorecording
│  • autoreact
│  • autoreactstatus
│  • autoviewstatus
│  • autobio
│  • autorec
│  • reactowner
│
╰─⊷

╭─⊷ *${EMOJI.PEOPLE} SUDO MANAGEMENT*
│
│  • addsudo
│  • delsudo
│  • listsudo
│  • checksudo
│  • clearsudo
│  • sudomode
│  • sudoinfo
│  • mysudo
│  • sudodebug
│  • linksudo
│
╰─⊷

╭─⊷ *${EMOJI.LOCKED} PRIVACY CONTROLS*
│
│  • online
│  • privacy
│  • receipt
│  • profilepic
│  • viewer
│
╰─⊷

╭─⊷ *${EMOJI.GITHUB} GITHUB TOOLS*
│
│  • gitclone
│  • update
│
╰─⊷`;

    await sendSubMenu(sock, jid, 'Owner Menu', commandsText, m, PREFIX);
  }
};
import EMOJI from '../../lib/emojis.js';
