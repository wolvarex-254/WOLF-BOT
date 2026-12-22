import { getFooter } from '../../lib/menuHelper.js';
export const getBoxStyleCommands = (m = {}) => {
  return `╭─⊷ * GROUP MANAGEMENT*
│
├─⊷ * ADMIN & MODERATION*
│  • add
│  • promote
│  • promoteall
│  • demote
│  • demoteall
│  • kick
│  • kickall
│  • ban
│  • unban
│  • clearbanlist
│  • warn
│  • mute
│  • unmute
│  • lock
│  • unlock
│  • archive
│  • unarchive
│  • gctime
│  • antileave
│  • welcome
│  • joinapproval
│  • onlyadmins
│  • creategroup
│  • leave
│  • ex
│
├─⊷ * AUTO-MODERATION*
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
│
├─⊷ * GROUP INFO & TOOLS*
│  • groupinfo
│  • grouplink
│  • tagadmin
│  • tagall
│  • poll
│  • hidetag
│  • link
│  • invite
│  • revoke
│  • setdesc
│  • fangtrace
│  • getgpp
│  • togstatus
│  • listinactive
│  • online
│  • disp
│  • theme
│  • wallpaper
│  • event
│  • addai
│  • stickerreact
│  • stickersound
│  • stickerpack
│
╰─⊷

╭─⊷ * MENU COMMANDS*
│
│  • menu
│  • menustyle
│  • togglemenuinfo
│  • setmenuimage
│  • restoremenuimage
│
╰─⊷

╭─⊷ * OWNER CONTROLS*
│
├─⊷ * CORE MANAGEMENT*
│  • setbotname
│  • resetbotname
│  • checkbotname
│  • setowner
│  • resetowner
│  • setprefix
│  • iamowner
│  • about
│  • block
│  • unblock
│  • blockdetect
│  • silent
│  • anticall
│  • antidelete
│  • antiedit
│  • mode
│  • setpp
│  • repo
│  • ownermenu
│  • platform
│  • disp
│  • shutdown
│  • broadcast
│
├─⊷ * SYSTEM & MAINTENANCE*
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
│  • debugchat
│  • ultimatefix
│  • update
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

╭─⊷ * AUTOMATION*
│
│  • autoread
│  • autotyping
│  • autorecording
│  • autoreact
│  • autoreactstatus
│  • autoviewstatus
│  • autobio
│  • autorec
│  • autojoin
│
╰─⊷

╭─⊷ * MUSIC & MEDIA*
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

╭─⊷ * DOWNLOADERS*
│
│  • ytmp3
│  • ytmp4
│  • ytv
│  • yts
│  • ytplay
│  • ytvdoc
│  • videodl
│  • apk
│  • downloadurl
│  • facebook
│  • instagram
│  • snapchat
│  • tiktok
│  • twitter
│  • tgsticker
│  • tiksearch
│  • playlist
│
╰─⊷

╭─⊷ * AI COMMANDS*
│
├─⊷ * AI CHAT*
│  • gpt
│  • chatgpt
│  • chatbot
│  • copilot
│  • bard
│  • bing
│  • claudeai
│  • grok
│  • blackbox
│  • mistral
│  • metai
│  • perplexity
│  • venice
│  • wormgpt
│  • deepseek+
│  • ilama
│  • qwenai
│
├─⊷ * AI TOOLS*
│  • analyze
│  • aiscanner
│  • humanizer
│  • summarize
│  • speechwriter
│  • suno
│  • flux
│  • removebg
│  • enlarger
│  • erase
│  • aimenu
│
├─⊷ * IMAGE GEN*
│  • imagine
│  • imagegen
│  • image
│  • anime
│  • art
│  • real
│  • remini
│  • vision
│
├─⊷ * LOGO AI*
│  • logoai
│  • brandlogo
│  • companylogo
│
├─⊷ * VIDEO GEN*
│  • videogen
│  • introvideo
│  • lovevideo
│  • tigervideo
│  • lightningpubg
│
╰─⊷

╭─⊷ * LOGO DESIGN STUDIO*
│
├─⊷ * PREMIUM METALS*
│  • goldlogo
│  • silverlogo
│  • platinumlogo
│  • chromelogo
│  • diamondlogo
│  • bronzelogo
│  • steelogo
│  • copperlogo
│  • titaniumlogo
│
├─⊷ * ELEMENTAL EFFECTS*
│  • firelogo
│  • icelogo
│  • iceglowlogo
│  • lightninglogo
│  • rainbowlogo
│  • sunlogo
│  • moonlogo
│
├─⊷ * MYTHICAL & MAGICAL*
│  • dragonlogo
│  • phoenixlogo
│  • wizardlogo
│  • crystallogo
│  • darkmagiclogo
│
├─⊷ * DARK & GOTHIC*
│  • shadowlogo
│  • smokelogo
│  • bloodlogo
│
├─⊷ * GLOW & NEON EFFECTS*
│  • neonlogo
│  • glowlogo
│  • gradientlogo
│
├─⊷ * TECH & FUTURISTIC*
│  • matrixlogo
│
├─⊷ * BASE*
│  • logo
│
╰─⊷

╭─⊷ * UTILITY*
│
│  • alive
│  • ping
│  • ping2
│  • covid
│  • remind
│  • sessioninfo
│  • genmusic
│  • genlyrics
│  • musicprompt
│  • define
│  • fetch
│  • getpp
│  • getgpp
│  • getip
│  • inspect
│  • iplookup
│  • news
│  • citizennews
│  • bbcnews
│  • ntvnews
│  • kbcnews
│  • technews
│  • prefixinfo
│  • qrencode
│  • qrdecode
│  • topdf
│  • extractpdf
│  • toword
│  • extractword
│  • toexcel
│  • extractexcel
│  • toppt
│  • extractppt
│  • resetwarn
│  • save
│  • rename
│  • screenshot
│  • setwarn
│  • shorturl
│  • take
│  • tiktok
│  • autobio
│  • autovv
│  • autovv2
│  • pin
│  • unpin
│  • clearchat
│
╰─⊷

╭─⊷ * MEDIA CONVERSION*
│
│  • toimage
│  • tosticker
│  • toaudio
│  • tovoice
│  • tts
│  • trebleboost
│  • jarvis
│
╰─⊷

╭─⊷ * GAMES*
│
│  • coinflip
│  • dare
│  • dice
│  • emojimix
│  • joke
│  • quiz
│  • rps
│  • snake
│  • tetris
│  • truth
│  • tictactoe
│
╰─⊷

╭─⊷ * ANIME*
│
│  • awoo
│  • bj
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
│  • animemenu
│
╰─⊷

╭─⊷ * GITHUB*
│
│  • gitclone
│  • repanalyze
│  • update
│
╰─⊷

╭─⊷ * ETHICAL HACKING*
│
│  • ipinfo
│  • nglflood
│  • nmap
│  • shodan
│
╰─⊷

╭─⊷ * GREETINGS*
│
│  • goodmorning
│  • goodnight
│
╰─⊷

╭─⊷ * TOOLS*
│
│  • movie
│  • trailer
│  • couple
│  • bf
│  • gf
│  • gay
│  • getjid
│
╰─⊷

╭─⊷ * FUN*
│
│  • quote
│
╰─⊷

╭─⊷ * CHANNEL*
│
│  • channelstatus
│
╰─⊷

╭─⊷ * QUICK COMMANDS*
│
│
╰─⊷

${getFooter(m?.key?.participant || m?.key?.remoteJid || "")}`;
};
