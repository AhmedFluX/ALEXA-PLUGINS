
import { cmd } from '../command.js';

cmd({
    pattern: 'ping',
    alias: ['speed', 'pong'],
    desc: 'Check bot response',
    category: 'main',
    react: '⚡'
}, async (conn, mek, m, { from }) => {
    const start = Date.now();

    await conn.sendMessage(from, {
        text:
`╭━━〔 𝐀𝐋𝐄𝐗𝐀-𝐌𝐃 〕━━╮
┃ ⚡ ᴘᴏɴɢ!
┃ 📶 ʀᴇsᴘᴏɴsᴇ: ${Date.now() - start} ms
╰━━━━━━━━━━━━━━╯

© 𝐏oᴡᴇʀᴇᴅ 𝐁ʏ 𝐀нᴍᴇᴅ`
    }, { quoted: mek });
});
