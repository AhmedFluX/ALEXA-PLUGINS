
import { cmd } from '../command.js';
import config from '../config.js';
import events from '../command.js';
import os from 'os';

const BOT_NAME = config.BOT_NAME || '𝐀𝐋𝐄𝐗𝐀-𝐌𝐃';
const VERSION = config.VERSION || '1.0.0';

const HEADER = '╭━━〔 𝐀𝐋𝐄𝐗𝐀-𝐌𝐃 〕━━╮';
const BOTTOM = '╰━━━━━━━━━━━━━━━━━━╯';
const POWERED = '© 𝐏oᴡᴇʀᴇᴅ 𝐁ʏ 𝐀нᴍᴇᴅ';

const smallCaps = (text) => String(text)
    .replace(/a/g, 'ᴀ').replace(/b/g, 'ʙ')
    .replace(/c/g, 'ᴄ').replace(/d/g, 'ᴅ')
    .replace(/e/g, 'ᴇ').replace(/f/g, 'ғ')
    .replace(/g/g, 'ɢ').replace(/h/g, 'ʜ')
    .replace(/i/g, 'ɪ').replace(/j/g, 'ᴊ')
    .replace(/k/g, 'ᴋ').replace(/l/g, 'ʟ')
    .replace(/m/g, 'ᴍ').replace(/n/g, 'ɴ')
    .replace(/o/g, 'ᴏ').replace(/p/g, 'ᴘ')
    .replace(/q/g, 'ǫ').replace(/r/g, 'ʀ')
    .replace(/s/g, 's').replace(/t/g, 'ᴛ')
    .replace(/u/g, 'ᴜ').replace(/v/g, 'ᴠ')
    .replace(/w/g, 'ᴡ').replace(/x/g, 'x')
    .replace(/y/g, 'ʏ').replace(/z/g, 'ᴢ');

const replyBox = (text) =>
    `${HEADER}\n${text}\n\n${POWERED}\n${BOTTOM}`;

const formatTime = (seconds) => {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);

    return `${d}d ${h}h ${m}m ${s}s`;
};

const getUptime = () => formatTime(process.uptime());

// MENU
cmd({
    pattern: 'menu',
    alias: ['help', 'list'],
    desc: 'Show all bot commands',
    category: 'main',
    react: '📜'
}, async (conn, mek, m, { reply, pushname }) => {
    const commands = events.commands || [];
    const categories = {};

    for (const command of commands) {
        const category = command.category || 'other';
        if (!categories[category]) categories[category] = [];
        if (command.pattern) categories[category].push(command.pattern);
    }

    let menu = `${HEADER}
┃ 💎 ʙᴏᴛ: ${BOT_NAME}
┃ 👤 ᴜsᴇʀ: ${pushname || 'User'}
┃ ⚙️ ᴠᴇʀsɪᴏɴ: ${VERSION}
┃ ⏱️ ᴜᴘᴛɪᴍᴇ: ${getUptime()}
┃
`;

    for (const [category, list] of Object.entries(categories)) {
        menu += `╭━━〔 ${smallCaps(category)} 〕━━╮\n`;
        menu += list.map(command => `┃ ➤ .${smallCaps(command)}`).join('\n');
        menu += '\n╰━━━━━━━━━━━━━━╯\n';
    }

    menu += `\n${POWERED}\n${BOTTOM}`;
    return reply(menu);
});

// PING
cmd({
    pattern: 'ping',
    alias: ['speed', 'pong'],
    desc: 'Check bot response speed',
    category: 'main',
    react: '⚡'
}, async (conn, mek, m, { from, reply }) => {
    const start = Date.now();
    await reply(replyBox('┃ ⚡ ʀᴇsᴘᴏɴsᴇ: ᴍᴇᴀsᴜʀɪɴɢ...'));
    const speed = Date.now() - start;

    return reply(replyBox(
        `┃ ⚡ ʀᴇsᴘᴏɴsᴇ: ${speed} ms\n┃ 💎 sᴛᴀᴛᴜs: ᴏɴʟɪɴᴇ`
    ));
});

// ALIVE
cmd({
    pattern: 'alive',
    alias: ['online', 'status'],
    desc: 'Check bot online status',
    category: 'main',
    react: '💚'
}, async (conn, mek, m, { reply, pushname }) => {
    return reply(replyBox(
        `┃ 💚 ${BOT_NAME} ɪs ᴀᴄᴛɪᴠᴇ\n┃ 👤 ʜᴇʟʟᴏ: ${pushname || 'User'}\n┃ ⏱️ ᴜᴘᴛɪᴍᴇ: ${getUptime()}\n┃ 💎 sᴛᴀᴛᴜs: ᴏɴʟɪɴᴇ`
    ));
});

// UPTIME
cmd({
    pattern: 'uptime',
    alias: ['runtime'],
    desc: 'Show bot running time',
    category: 'main',
    react: '⏱️'
}, async (conn, mek, m, { reply }) => {
    return reply(replyBox(
        `┃ ⏱️ ʙᴏᴛ ᴜᴘᴛɪᴍᴇ\n┃ ${getUptime()}`
    ));
});

// BOT INFO
cmd({
    pattern: 'botinfo',
    alias: ['about', 'info'],
    desc: 'Show bot information',
    category: 'main',
    react: '💎'
}, async (conn, mek, m, { reply }) => {
    return reply(replyBox(
        `┃ 🤖 ɴᴀᴍᴇ: ${BOT_NAME}\n┃ ⚙️ ᴠᴇʀsɪᴏɴ: ${VERSION}\n┃ ⏱️ ᴜᴘᴛɪᴍᴇ: ${getUptime()}\n┃ 💎 ᴛʏᴘᴇ: ᴡʜᴀᴛsᴀᴘᴘ ʙᴏᴛ`
    ));
});

// OWNER
cmd({
    pattern: 'owner',
    alias: ['creator'],
    desc: 'Show bot owner',
    category: 'main',
    react: '👑'
}, async (conn, mek, m, { from, reply }) => {
    const owner = String(config.OWNER_NUMBER || '').replace(/[^0-9]/g, '');

    if (!owner) {
        return reply(replyBox('┃ ⚠️ ᴏᴡɴᴇʀ ɴᴜᴍʙᴇʀ ɴᴏᴛ sᴇᴛ'));
    }

    await conn.sendMessage(from, {
        contacts: {
            displayName: 'Bot Owner',
            contacts: [{
                displayName: config.OWNER_NAME || 'Bot Owner',
                vcard: `BEGIN:VCARD
VERSION:3.0
FN:${config.OWNER_NAME || 'Bot Owner'}
TEL;type=CELL;type=VOICE;waid=${owner}:+${owner}
END:VCARD`
            }]
        }
    }, { quoted: mek });

    return reply(replyBox('┃ 👑 ᴏᴡɴᴇʀ ᴄᴏɴᴛᴀᴄᴛ'));
});

// VERSION
cmd({
    pattern: 'version',
    alias: ['ver'],
    desc: 'Show bot version',
    category: 'main',
    react: '📌'
}, async (conn, mek, m, { reply }) => {
    return reply(replyBox(`┃ ⚙️ ᴠᴇʀsɪᴏɴ: ${VERSION}`));
});

// SYSTEM
cmd({
    pattern: 'system',
    alias: ['server'],
    desc: 'Show server information',
    category: 'main',
    react: '🖥️'
}, async (conn, mek, m, { reply }) => {
    const memory = process.memoryUsage();

    return reply(replyBox(
        `┃ 🖥️ ᴘʟᴀᴛғᴏʀᴍ: ${os.platform()}\n┃ ⚙️ ᴀʀᴄʜ: ${os.arch()}\n┃ 🧠 ʀᴀᴍ: ${(memory.rss / 1024 / 1024).toFixed(2)} MB\n┃ ⏱️ ᴜᴘᴛɪᴍᴇ: ${getUptime()}`
    ));
});

// JID
cmd({
    pattern: 'jid',
    alias: ['chatid'],
    desc: 'Show current chat ID',
    category: 'main',
    react: '🆔'
}, async (conn, mek, m, { from, reply }) => {
    return reply(replyBox(`┃ 🆔 ᴄʜᴀᴛ ɪᴅ:\n┃ ${from}`));
});
