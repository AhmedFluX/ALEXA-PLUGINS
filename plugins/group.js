
import { cmd } from '../command.js';
import config from '../config.js';
import { MongoClient } from 'mongodb';
import { downloadContentFromMessage } from '@whiskeysockets/baileys';

const FOOTER = '\n\n© 𝐏oᴡᴇʀᴇᴅ 𝐁ʏ 𝐀нᴍᴇᴅ';
const HEADER = '╭━━〔 𝐀𝐋𝐄𝐗𝐀-𝐌𝐃 〕━━╮';
const BORDER = '╰━━━━━━━━━━━━━━╯';

const DEFAULTS = {
    antilink: false,
    antibadword: false,
    antibot: false,
    antigroupstatus: false,
    antimedia: false,
    antipromote: false,
    antispam: false,
    antisticker: false,
    antitag: false,
    antiemoji: false,
    antiforward: false,
    antistatus: false,
    welcome: false,
    goodbye: false,
    admin_action: false,
    badwords: [],
    welcome_message: '╭━━〔 𝐀𝐋𝐄𝐗𝐀-𝐌𝐃 〕━━╮\n┃ 👋 ᴡᴇʟᴄᴏᴍᴇ @user!\n┃ 🎉 ᴡᴇʟᴄᴏᴍᴇ ᴛᴏ @group\n┃ 👥 ᴍᴇᴍʙᴇʀs: @count\n╰━━━━━━━━━━━━━━╯\n© 𝐏oᴡᴇʀᴇᴅ 𝐁ʏ 𝐀нᴍᴇᴅ',
    goodbye_message: '╭━━〔 𝐀𝐋𝐄𝐗𝐀-𝐌𝐃 〕━━╮\n┃ 👋 ɢᴏᴏᴅʙʏᴇ @user!\n┃ 💫 ᴛʜᴀɴᴋ ʏᴏᴜ ғᴏʀ ʙᴇɪɴɢ ᴡɪᴛʜ @group\n╰━━━━━━━━━━━━━━╯\n© 𝐏oᴡᴇʀᴇᴅ 𝐁ʏ 𝐀нᴍᴇᴅ'
};

const PROTECTIONS = {
    antilink: ['antilink', 'anti-link'],
    antibadword: ['antibadword', 'anti-badword'],
    antibot: ['antibot', 'anti-bot'],
    antigroupstatus: ['antigroupstatus', 'antigstatus', 'antigcstatus'],
    antimedia: ['antimedia', 'anti-media'],
    antipromote: ['antipromote', 'antimod', 'anti-promote'],
    antispam: ['antispam', 'anti-spam'],
    antisticker: ['antisticker', 'anti-sticker'],
    antitag: ['antitag', 'anti-tag'],
    antiemoji: ['antiemoji', 'anti-emoji'],
    antiforward: ['antiforward', 'anti-forward'],
    antistatus: ['antistatus', 'antistatusmention']
};

let mongoClient;
let collection;
let modeCache = { value: 'separate', at: 0 };

const attachedConnections = new WeakSet();
const spamMap = new Map();

function format(title, lines = []) {
    return `${HEADER}\n┃ ${title}\n${lines.map(x => `┃ ${x}`).join('\n')}\n${BORDER}${FOOTER}`;
}

async function getCollection() {
    if (collection) return collection;

    const uri = config.MONGODB_URL ||
        process.env.MONGODB_URL ||
        process.env.MONGODB_URI;

    if (!uri) throw new Error('MongoDB URL is missing in existing bot config.');

    mongoClient = new MongoClient(uri);
    await mongoClient.connect();

    const database = mongoClient.db(config.DB_NAME);
    collection = database.collection('alexa_group_manager');

    await collection.createIndex({ _id: 1 }, { unique: true });

    return collection;
}

async function getMode(force = false) {
    if (!force && Date.now() - modeCache.at < 3000) {
        return modeCache.value;
    }

    const db = await getCollection();
    const doc = await db.findOne({ _id: '__mode__' });

    modeCache = {
        value: doc?.value === 'global' ? 'global' : 'separate',
        at: Date.now()
    };

    return modeCache.value;
}

async function setMode(mode) {
    const db = await getCollection();

    await db.updateOne(
        { _id: '__mode__' },
        { $set: { value: mode, updatedAt: new Date() } },
        { upsert: true }
    );

    modeCache = { value: mode, at: Date.now() };
}

async function getSettings(group) {
    const db = await getCollection();
    const mode = await getMode();

    const id = mode === 'global' ? '__global__' : group;
    const doc = await db.findOne({ _id: id });

    return { ...DEFAULTS, ...(doc?.settings || {}) };
}

async function updateSettings(group, changes) {
    const db = await getCollection();
    const mode = await getMode();

    const id = mode === 'global' ? '__global__' : group;

    await db.updateOne(
        { _id: id },
        {
            $set: Object.fromEntries(
                Object.entries(changes).map(([key, value]) => [
                    `settings.${key}`,
                    value
                ])
            )
        },
        { upsert: true }
    );
}

async function updateWarnings(group, jid, action) {
    const db = await getCollection();
    const id = `warn:${group}:${jid}`;

    const doc = await db.findOne({ _id: id });

    if (action === 'reset') {
        await db.deleteOne({ _id: id });
        return 0;
    }

    const count = (doc?.count || 0) + 1;

    await db.updateOne(
        { _id: id },
        { $set: { count, updatedAt: new Date() } },
        { upsert: true }
    );

    return count;
}

function register(pattern, alias, desc, handler, extra = {}) {
    cmd({
        pattern,
        alias,
        desc,
        category: 'group',
        ...extra
    }, handler);
}

function isOwner(c) {
    return Boolean(c.isCreator || c.isRealOwner);
}

function isAdmin(c) {
    return Boolean(c.isAdmins || isOwner(c));
}

async function groupOnly(c) {
    if (c.isGroup) return true;

    await c.reply(format('❌ ᴛʜɪs ᴄᴏᴍᴍᴀɴᴅ ᴏɴʟʏ ᴡᴏʀᴋs ɪɴ ɢʀᴏᴜᴘs.'));
    return false;
}

async function adminOnly(c, needBotAdmin = false) {
    if (!await groupOnly(c)) return false;

    if (!isAdmin(c)) {
        await c.reply(format('❌ ᴏɴʟʏ ɢʀᴏᴜᴘ ᴀᴅᴍɪɴs ᴄᴀɴ ᴜsᴇ ᴛʜɪs.'));
        return false;
    }

    if (needBotAdmin && !c.isBotAdmins) {
        await c.reply(format('❌ ᴍᴀᴋᴇ ᴛʜᴇ ʙᴏᴛ ᴀɴ ᴀᴅᴍɪɴ ғɪʀsᴛ.'));
        return false;
    }

    return true;
}

function getMentions(mek) {
    return mek.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
}

function getQuotedParticipant(mek) {
    return mek.message?.extendedTextMessage?.contextInfo?.participant || null;
}

function getTargets(c, mek) {
    const mentions = getMentions(mek);

    if (mentions.length) return mentions;

    const quoted = getQuotedParticipant(mek);

    if (quoted) return [quoted];

    const number = String(c.q || '').replace(/[^0-9]/g, '');

    return number ? [`${number}@s.whatsapp.net`] : [];
}

function getMessageText(mek) {
    const msg = mek.message || {};

    return msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        msg.documentMessage?.caption || '';
}

function getContextInfo(mek) {
    const msg = mek.message || {};

    return msg.extendedTextMessage?.contextInfo ||
        msg.imageMessage?.contextInfo ||
        msg.videoMessage?.contextInfo ||
        msg.documentMessage?.contextInfo ||
        msg.stickerMessage?.contextInfo || {};
}

async function deleteMessage(conn, mek, from) {
    return conn.sendMessage(from, { delete: mek.key });
}

async function sendProtectionNotice(conn, from, reason, mek) {
    return conn.sendMessage(from, {
        text: format('🛡️ ᴘʀᴏᴛᴇᴄᴛɪᴏɴ ᴀᴄᴛɪᴠᴇ', [
            `ʀᴇᴀsᴏɴ: ${reason}`,
            'ᴍᴇssᴀɢᴇ ᴅᴇʟᴇᴛᴇᴅ.'
        ])
    }, mek ? { quoted: mek } : {});
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GLOBAL / SEPARATE MODE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register(
    'gpmode',
    ['groupmode', 'protectionmode'],
    'Switch global or separate protection mode',
    async (conn, mek, m, c) => {
        if (!isOwner(c)) {
            return c.reply(format('❌ ᴏɴʟʏ ʙᴏᴛ ᴏᴡɴᴇʀ ᴄᴀɴ ᴄʜᴀɴɢᴇ ᴍᴏᴅᴇ.'));
        }

        const mode = String(c.q || '').trim().toLowerCase();

        if (!['global', 'separate'].includes(mode)) {
            const current = await getMode(true);

            return c.reply(format('⚙️ ᴘʀᴏᴛᴇᴄᴛɪᴏɴ ᴍᴏᴅᴇ', [
                `ᴄᴜʀʀᴇɴᴛ ᴍᴏᴅᴇ: ${current.toUpperCase()}`,
                '',
                '.gpmode global',
                '.gpmode separate'
            ]));
        }

        await setMode(mode);

        return c.reply(format('✅ ᴍᴏᴅᴇ ᴜᴘᴅᴀᴛᴇᴅ', [
            `ɴᴇᴡ ᴍᴏᴅᴇ: ${mode.toUpperCase()}`,
            mode === 'global'
                ? 'ᴀʟʟ ɢʀᴏᴜᴘs ᴜsᴇ ᴏɴᴇ sᴇᴛᴛɪɴɢ.'
                : 'ᴇᴀᴄʜ ɢʀᴏᴜᴘ ᴜsᴇs ɪᴛs ᴏᴡɴ sᴇᴛᴛɪɴɢs.'
        ]));
    }
);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PROTECTION ON / OFF COMMANDS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

for (const [key, aliases] of Object.entries(PROTECTIONS)) {
    register(
        key,
        aliases.slice(1),
        `Enable or disable ${key}`,
        async (conn, mek, m, c) => {
            if (!await adminOnly(c)) return;

            const value = String(c.q || '').trim().toLowerCase();
            const settings = await getSettings(c.from);

            if (!['on', 'off'].includes(value)) {
                return c.reply(format(`🛡️ ${key.toUpperCase()}`, [
                    `sᴛᴀᴛᴜs: ${settings[key] ? 'ᴏɴ ✅' : 'ᴏғғ ❌'}`,
                    `ᴜsᴀɢᴇ: .${key} on`,
                    `ᴜsᴀɢᴇ: .${key} off`
                ]));
            }

            await updateSettings(c.from, {
                [key]: value === 'on'
            });

            const mode = await getMode(true);

            return c.reply(format('✅ ᴘʀᴏᴛᴇᴄᴛɪᴏɴ ᴜᴘᴅᴀᴛᴇᴅ', [
                `${key.toUpperCase()}: ${value.toUpperCase()}`,
                `ᴍᴏᴅᴇ: ${mode.toUpperCase()}`
            ]));
        }
    );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PROTECTION STATUS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register(
    'protection',
    ['protectionlist', 'gprotection'],
    'Show all protection settings',
    async (conn, mek, m, c) => {
        if (!await groupOnly(c)) return;

        const settings = await getSettings(c.from);
        const mode = await getMode(true);

        const lines = Object.keys(PROTECTIONS).map(key =>
            `${key}: ${settings[key] ? 'ᴏɴ ✅' : 'ᴏғғ ❌'}`
        );

        return c.reply(format('🛡️ ɢʀᴏᴜᴘ ᴘʀᴏᴛᴇᴄᴛɪᴏɴ', [
            `ᴍᴏᴅᴇ: ${mode.toUpperCase()}`,
            ...lines
        ]));
    }
);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// WELCOME / GOODBYE SETTINGS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register(
    'setwelcome',
    ['welcome'],
    'Enable or disable welcome messages',
    async (conn, mek, m, c) => {
        if (!await adminOnly(c)) return;

        const value = String(c.q || '').trim().toLowerCase();

        if (!['on', 'off'].includes(value)) {
            const settings = await getSettings(c.from);

            return c.reply(format('👋 ᴡᴇʟᴄᴏᴍᴇ sᴇᴛᴛɪɴɢ', [
                `sᴛᴀᴛᴜs: ${settings.welcome ? 'ᴏɴ ✅' : 'ᴏғғ ❌'}`,
                '.setwelcome on',
                '.setwelcome off'
            ]));
        }

        await updateSettings(c.from, { welcome: value === 'on' });

        return c.reply(format(`✅ ᴡᴇʟᴄᴏᴍᴇ ${value.toUpperCase()}`));
    }
);

register(
    'setgoodbye',
    ['goodbye'],
    'Enable or disable goodbye messages',
    async (conn, mek, m, c) => {
        if (!await adminOnly(c)) return;

        const value = String(c.q || '').trim().toLowerCase();

        if (!['on', 'off'].includes(value)) {
            const settings = await getSettings(c.from);

            return c.reply(format('👋 ɢᴏᴏᴅʙʏᴇ sᴇᴛᴛɪɴɢ', [
                `sᴛᴀᴛᴜs: ${settings.goodbye ? 'ᴏɴ ✅' : 'ᴏғғ ❌'}`,
                '.setgoodbye on',
                '.setgoodbye off'
            ]));
        }

        await updateSettings(c.from, { goodbye: value === 'on' });

        return c.reply(format(`✅ ɢᴏᴏᴅʏᴇ ${value.toUpperCase()}`));
    }
);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// CUSTOM WELCOME / GOODBYE TEXT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register(
    'welcomemsg',
    ['setwelcomemsg'],
    'Set custom welcome message',
    async (conn, mek, m, c) => {
        if (!await adminOnly(c)) return;

        if (!c.q) {
            return c.reply(format('📝 ᴡᴇʟᴄᴏᴍᴇ ᴍᴇssᴀɢᴇ', [
                '.welcomemsg Welcome @user to @group!',
                '',
                '@user = member mention',
                '@group = group name',
                '@count = member count'
            ]));
        }

        await updateSettings(c.from, {
            welcome_message: c.q
        });

        return c.reply(format('✅ ᴡᴇʟᴄᴏᴍᴇ ᴍᴇssᴀɢᴇ sᴀᴠᴇᴅ.'));
    }
);

register(
    'goodbyemsg',
    ['setgoodbyemsg'],
    'Set custom goodbye message',
    async (conn, mek, m, c) => {
        if (!await adminOnly(c)) return;

        if (!c.q) {
            return c.reply(format('📝 ɢᴏᴏᴅʙʏᴇ ᴍᴇssᴀɢᴇ', [
                '.goodbyemsg Goodbye @user!',
                '',
                '@user = member mention',
                '@group = group name'
            ]));
        }

        await updateSettings(c.from, {
            goodbye_message: c.q
        });

        return c.reply(format('✅ ɢᴏᴏᴅʙʏᴇ ᴍᴇssᴀɢᴇ sᴀᴠᴇᴅ.'));
    }
);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// BAD WORD MANAGEMENT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register(
    'badwords',
    ['badword'],
    'Manage blocked words',
    async (conn, mek, m, c) => {
        if (!await adminOnly(c)) return;

        const args = String(c.q || '').trim().split(/\s+/);
        const action = args.shift()?.toLowerCase();
        const word = args.join(' ').trim();

        const settings = await getSettings(c.from);
        const words = [...(settings.badwords || [])];

        if (action === 'list') {
            return c.reply(format('🚫 ʙʟᴏᴄᴋᴇᴅ ᴡᴏʀᴅs', [
                ...(words.length ? words.map((w, i) => `${i + 1}. ${w}`) : ['ɴᴏ ᴡᴏʀᴅs ᴀᴅᴅᴇᴅ.'])
            ]));
        }

        if (action === 'add' && word) {
            if (words.includes(word.toLowerCase())) {
                return c.reply(format('⚠️ ᴡᴏʀᴅ ᴀʟʀᴇᴀᴅʏ ᴇxɪsᴛs.'));
            }

            words.push(word.toLowerCase());

            await updateSettings(c.from, { badwords: words });

            return c.reply(format('✅ ʙᴀᴅ ᴡᴏʀᴅ ᴀᴅᴅᴇᴅ', [word]));
        }

        if (action === 'remove' && word) {
            const updated = words.filter(w => w !== word.toLowerCase());

            await updateSettings(c.from, { badwords: updated });

            return c.reply(format('✅ ʙᴀᴅ ᴡᴏʀᴅ ʀᴇᴍᴏᴠᴇᴅ', [word]));
        }

        return c.reply(format('📝 ʙᴀᴅ ᴡᴏʀᴅ ᴍᴀɴᴀɢᴇʀ', [
            '.badwords add word',
            '.badwords remove word',
            '.badwords list'
        ]));
    }
);

function containsEmoji(text) {
    try {
        return /\p{Extended_Pictographic}/u.test(text);
    } catch {
        return false;
    }
}

function getMediaType(message) {
    return Boolean(
        message.imageMessage ||
        message.videoMessage ||
        message.audioMessage ||
        message.documentMessage
    );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// AUTOMATIC GROUP PROTECTION
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

cmd({
    pattern: 'groupguard',
    on: 'body',
    dontAddCommandList: true
}, async (conn, mek, m, c) => {
    try {
        if (!c.isGroup) return;
        if (c.isAdmins || isOwner(c)) return;
        if (c.sender === c.botNumber) return;

        const settings = await getSettings(c.from);
        const message = mek.message || {};
        const body = getMessageText(mek);
        const info = getContextInfo(mek);

        let reason = '';

        if (
            settings.antilink &&
            /(https?:\/\/|www\.|chat\.whatsapp\.com\/)/i.test(body)
        ) {
            reason = 'ʟɪɴᴋs ᴀʀᴇ ɴᴏᴛ ᴀʟʟᴏᴡᴇᴅ';
        }

        if (settings.antimedia && getMediaType(message)) {
            reason = 'ᴍᴇᴅɪᴀ ɪs ɴᴏᴛ ᴀʟʟᴏᴡᴇᴅ';
        }

        if (settings.antisticker && message.stickerMessage) {
            reason = 'sᴛɪᴄᴋᴇʀs ᴀʀᴇ ɴᴏᴛ ᴀʟʟᴏᴡᴇᴅ';
        }

        if (settings.antiforward && info.isForwarded) {
            reason = 'ғᴏʀᴡᴀʀᴅᴇᴅ ᴍᴇssᴀɢᴇs ᴀʀᴇ ɴᴏᴛ ᴀʟʟᴏᴡᴇᴅ';
        }

        if (settings.antitag && (info.mentionedJid || []).length >= 5) {
            reason = 'ᴍᴀss ᴛᴀɢɢɪɴɢ ɪs ɴᴏᴛ ᴀʟʟᴏᴡᴇᴅ';
        }

        if (settings.antiemoji && containsEmoji(body)) {
            reason = 'ᴇᴍᴏᴊɪs ᴀʀᴇ ɴᴏᴛ ᴀʟʟᴏᴡᴇᴅ';
        }

        if (
            settings.antibadword &&
            (settings.badwords || []).some(word =>
                body.toLowerCase().includes(word.toLowerCase())
            )
        ) {
            reason = 'ʙʟᴏᴄᴋᴇᴅ ᴡᴏʀᴅ ᴅᴇᴛᴇᴄᴛᴇᴅ';
        }

        if (settings.antispam) {
            const key = `${c.from}:${c.sender}`;
            const now = Date.now();

            const recent = (spamMap.get(key) || [])
                .filter(time => now - time < 5000);

            recent.push(now);
            spamMap.set(key, recent);

            if (recent.length >= 6) {
                reason = 'sᴘᴀᴍ ᴅᴇᴛᴇᴄᴛᴇᴅ';
            }
        }

        if (!reason || !c.isBotAdmins) return;

        await deleteMessage(conn, mek, c.from);
        await sendProtectionNotice(conn, c.from, reason, mek);

    } catch (error) {
        console.error('[ALEXA GROUP GUARD]', error);
    }
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PROMOTE / DEMOTE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('promote', ['admin'], 'Promote group member', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    const targets = getTargets(c, mek);
    if (!targets.length) {
        return c.reply(format('❌ ᴛᴀɢ ᴏʀ ʀᴇᴘʟʏ ᴛᴏ ᴀ ᴍᴇᴍʙᴇʀ.'));
    }

    await conn.groupParticipantsUpdate(c.from, targets, 'promote');

    return c.reply(format('✅ ᴍᴇᴍʙᴇʀ ᴘʀᴏᴍᴏᴛᴇᴅ.'));
});

register('demote', ['removeadmin'], 'Demote group admin', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    const targets = getTargets(c, mek);
    if (!targets.length) {
        return c.reply(format('❌ ᴛᴀɢ ᴏʀ ʀᴇᴘʟʏ ᴛᴏ ᴀɴ ᴀᴅᴍɪɴ.'));
    }

    await conn.groupParticipantsUpdate(c.from, targets, 'demote');

    return c.reply(format('✅ ᴀᴅᴍɪɴ ᴅᴇᴍᴏᴛᴇᴅ.'));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// KICK / ADD
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('kick', ['remove'], 'Remove group member', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    const targets = getTargets(c, mek);
    if (!targets.length) {
        return c.reply(format('❌ ᴛᴀɢ ᴏʀ ʀᴇᴘʟʏ ᴛᴏ ᴀ ᴍᴇᴍʙᴇʀ.'));
    }

    await conn.groupParticipantsUpdate(c.from, targets, 'remove');

    return c.reply(format('✅ ᴍᴇᴍʙᴇʀ ʀᴇᴍᴏᴠᴇᴅ.'));
});

register('add', ['inviteuser'], 'Add group member', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    const number = String(c.q || '').replace(/[^0-9]/g, '');

    if (!number) {
        return c.reply(format('❌ ᴜsᴀɢᴇ: .add ᴘʜᴏɴᴇɴᴜᴍʙᴇʀ'));
    }

    await conn.groupParticipantsUpdate(
        c.from,
        [`${number}@s.whatsapp.net`],
        'add'
    );

    return c.reply(format('✅ ᴀᴅᴅ ʀᴇǫᴜᴇsᴛ sᴇɴᴛ.'));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MUTE / UNMUTE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('mute', [], 'Only admins can send messages', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    await conn.groupSettingUpdate(c.from, 'announcement');

    return c.reply(format('🔒 ɢʀᴏᴜᴘ ᴍᴜᴛᴇᴅ.'));
});

register('unmute', [], 'Allow everyone to send messages', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    await conn.groupSettingUpdate(c.from, 'not_announcement');

    return c.reply(format('🔓 ɢʀᴏᴜᴘ ᴜɴᴍᴜᴛᴇᴅ.'));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GROUP SUBJECT / DESCRIPTION
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('subject', ['setsubject'], 'Change group name', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    if (!c.q) {
        return c.reply(format('❌ ɴᴇᴡ ɢʀᴏᴜᴘ ɴᴀᴍᴇ ᴅᴀʟᴏ.'));
    }

    await conn.groupUpdateSubject(c.from, c.q);

    return c.reply(format('✅ ɢʀᴏᴜᴘ ɴᴀᴍᴇ ᴜᴘᴅᴀᴛᴇᴅ.'));
});

register('desc', ['setdesc'], 'Change group description', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    if (!c.q) {
        return c.reply(format('❌ ɴᴇᴡ ɢʀᴏᴜᴘ ᴅᴇsᴄʀɪᴘᴛɪᴏɴ ᴅᴀʟᴏ.'));
    }

    await conn.groupUpdateDescription(c.from, c.q);

    return c.reply(format('✅ ɢʀᴏᴜᴘ ᴅᴇsᴄʀɪᴘᴛɪᴏɴ ᴜᴘᴅᴀᴛᴇᴅ.'));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GROUP INVITE LINK
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('invite', ['link', 'grouplink'], 'Get group invite link', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    const code = await conn.groupInviteCode(c.from);

    return c.reply(format('🔗 ɢʀᴏᴜᴘ ɪɴᴠɪᴛᴇ ʟɪɴᴋ', [
        `https://chat.whatsapp.com/${code}`
    ]));
});

register('revoke', ['resetlink'], 'Reset group invite link', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    await conn.groupRevokeInvite(c.from);

    const code = await conn.groupInviteCode(c.from);

    return c.reply(format('✅ ɪɴᴠɪᴛᴇ ʟɪɴᴋ ʀᴇsᴇᴛ', [
        `https://chat.whatsapp.com/${code}`
    ]));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAG ALL / HIDE TAG
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('tagall', ['everyone', 'tagadmins'], 'Tag group members', async (conn, mek, m, c) => {
    if (!await adminOnly(c)) return;

    const metadata = await conn.groupMetadata(c.from);
    const participants = metadata.participants.map(user => user.id);

    return conn.sendMessage(c.from, {
        text: c.q || '📢 ᴀᴛᴛᴇɴᴛɪᴏɴ ᴇᴠᴇʀʏᴏɴᴇ',
        mentions: participants
    }, { quoted: mek });
});

register('rtag', ['randomtag'], 'Random group member tag', async (conn, mek, m, c) => {
    if (!await adminOnly(c)) return;

    const metadata = await conn.groupMetadata(c.from);
    const members = metadata.participants
        .filter(user => !user.admin)
        .map(user => user.id);

    if (!members.length) {
        return c.reply(format('❌ ɴᴏ ᴍᴇᴍʙᴇʀs ғᴏᴜɴᴅ.'));
    }

    const target = members[Math.floor(Math.random() * members.length)];

    return conn.sendMessage(c.from, {
        text: c.q || '📢 ʏᴏᴜ ʜᴀᴠᴇ ʙᴇᴇɴ sᴇʟᴇᴄᴛᴇᴅ!',
        mentions: [target]
    }, { quoted: mek });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GROUP INFORMATION
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('groupinfo', ['gjid'], 'Show group information', async (conn, mek, m, c) => {
    if (!await groupOnly(c)) return;

    const metadata = await conn.groupMetadata(c.from);
    const admins = metadata.participants.filter(user => user.admin).length;

    return c.reply(format('📋 ɢʀᴏᴜᴘ ɪɴғᴏ', [
        `ɴᴀᴍᴇ: ${metadata.subject}`,
        `ᴍᴇᴍʙᴇʀs: ${metadata.participants.length}`,
        `ᴀᴅᴍɪɴs: ${admins}`,
        `ɢʀᴏᴜᴘ ɪᴅ: ${c.from}`
    ]));
});

register('groupstats', ['groupstats', 'gstats'], 'Show group statistics', async (conn, mek, m, c) => {
    if (!await groupOnly(c)) return;

    const metadata = await conn.groupMetadata(c.from);
    const admins = metadata.participants.filter(user => user.admin).length;

    return c.reply(format('📊 ɢʀᴏᴜᴘ sᴛᴀᴛs', [
        `ᴛᴏᴛᴀʟ ᴍᴇᴍʙᴇʀs: ${metadata.participants.length}`,
        `ᴀᴅᴍɪɴs: ${admins}`,
        `ᴍᴇᴍʙᴇʀs: ${metadata.participants.length - admins}`
    ]));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// LEAVE GROUP
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('leave', [], 'Make bot leave group', async (conn, mek, m, c) => {
    if (!await groupOnly(c)) return;

    if (!isOwner(c)) {
        return c.reply(format('❌ ᴏɴʟʏ ʙᴏᴛ ᴏᴡɴᴇʀ ᴄᴀɴ ᴜsᴇ ᴛʜɪs.'));
    }

    await c.reply(format('👋 ʟᴇᴀᴠɪɴɢ ɢʀᴏᴜᴘ...'));

    await conn.groupLeave(c.from);
});
 
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// WELCOME / GOODBYE EVENT HANDLER
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function handleParticipantUpdate(conn, update) {
    try {
        const group = update.id;
        if (!group?.endsWith('@g.us')) return;

        const settings = await getSettings(group);
        const metadata = await conn.groupMetadata(group).catch(() => null);
        if (!metadata) return;

        for (const participant of update.participants || []) {
            const jid = typeof participant === 'string'
                ? participant
                : participant.id;

            if (!jid) continue;

            if (update.action === 'add' || update.action === 'invite') {
                if (!settings.welcome) continue;

                const text = String(settings.welcome_message)
                    .replace(/@user/g, `@${jid.split('@')[0]}`)
                    .replace(/@group/g, metadata.subject || 'Group')
                    .replace(/@count/g, String(metadata.participants.length));

                await conn.sendMessage(group, {
                    text,
                    mentions: [jid]
                });
            }

            if (update.action === 'remove' && settings.goodbye) {
                const text = String(settings.goodbye_message)
                    .replace(/@user/g, `@${jid.split('@')[0]}`)
                    .replace(/@group/g, metadata.subject || 'Group')
                    .replace(/@count/g, String(metadata.participants.length));

                await conn.sendMessage(group, {
                    text,
                    mentions: [jid]
                });
            }
        }
    } catch (error) {
        console.error('[ALEXA GROUP EVENTS]', error);
    }
}

export function attachGroupEvents(conn) {
    if (attachedConnections.has(conn)) return;

    attachedConnections.add(conn);

    conn.ev.on('group-participants.update', update => {
        handleParticipantUpdate(conn, update);
    });
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// WARN SYSTEM
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('warn', ['warning'], 'Warn a group member', async (conn, mek, m, c) => {
    if (!await adminOnly(c)) return;

    const targets = getTargets(c, mek);

    if (!targets.length) {
        return c.reply(format('❌ ᴛᴀɢ ᴏʀ ʀᴇᴘʟʏ ᴛᴏ ᴀ ᴍᴇᴍʙᴇʀ.'));
    }

    for (const jid of targets) {
        const count = await updateWarnings(c.from, jid, 'add');

        await conn.sendMessage(c.from, {
            text: format('⚠️ ᴡᴀʀɴɪɴɢ ɪssᴜᴇᴅ', [
                `ᴍᴇᴍʙᴇʀ: @${jid.split('@')[0]}`,
                `ᴡᴀʀɴɪɴɢs: ${count}/3`
            ]),
            mentions: [jid]
        }, { quoted: mek });

        if (count >= 3) {
            await conn.sendMessage(c.from, {
                text: format('⚠️ ᴡᴀʀɴɪɴɢ ʟɪᴍɪᴛ ʀᴇᴀᴄʜᴇᴅ', [
                    `@${jid.split('@')[0]} ʜᴀs ʀᴇᴀᴄʜᴇᴅ 3 ᴡᴀʀɴɪɴɢs.`,
                    'ᴀɴ ᴀᴅᴍɪɴ ᴍᴜsᴛ ʀᴇᴠɪᴇᴡ ᴛʜᴇ ᴍᴇᴍʙᴇʀ.'
                ]),
                mentions: [jid]
            });
        }
    }
});

register('warncount', ['warnings'], 'Check member warnings', async (conn, mek, m, c) => {
    if (!await groupOnly(c)) return;

    const targets = getTargets(c, mek);

    if (!targets.length) {
        return c.reply(format('❌ ᴛᴀɢ ᴏʀ ʀᴇᴘʟʏ ᴛᴏ ᴀ ᴍᴇᴍʙᴇʀ.'));
    }

    const db = await getCollection();
    const lines = [];

    for (const jid of targets) {
        const doc = await db.findOne({
            _id: `warn:${c.from}:${jid}`
        });

        lines.push(`${jid.split('@')[0]}: ${doc?.count || 0}/3`);
    }

    return c.reply(format('⚠️ ᴡᴀʀɴɪɴɢ ᴄᴏᴜɴᴛ', lines));
});

register('warnreset', ['resetwarn'], 'Reset member warnings', async (conn, mek, m, c) => {
    if (!await adminOnly(c)) return;

    const targets = getTargets(c, mek);

    if (!targets.length) {
        return c.reply(format('❌ ᴛᴀɢ ᴏʀ ʀᴇᴘʟʏ ᴛᴏ ᴀ ᴍᴇᴍʙᴇʀ.'));
    }

    for (const jid of targets) {
        await updateWarnings(c.from, jid, 'reset');
    }

    return c.reply(format('✅ ᴡᴀʀɴɪɴɢs ʀᴇsᴇᴛ.'));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GROUP APPROVAL REQUESTS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('requests', ['joinrequests'], 'Show pending join requests', async (conn, mek, m, c) => {
    if (!await adminOnly(c)) return;

    const requests = await conn.groupRequestParticipantsList(c.from);

    if (!requests.length) {
        return c.reply(format('📭 ɴᴏ ᴘᴇɴᴅɪɴɢ ʀᴇǫᴜᴇsᴛs.'));
    }

    return c.reply(format('📨 ᴘᴇɴᴅɪɴɢ ʀᴇǫᴜᴇsᴛs', [
        ...requests.map((user, i) => `${i + 1}. ${user.jid || user.id}`),
        '',
        '.approve all',
        '.reject all'
    ]));
});

async function processRequests(conn, group, action, input) {
    const requests = await conn.groupRequestParticipantsList(group);

    if (!requests.length) return 0;

    let selected = requests;

    if (input && input !== 'all') {
        const count = Number(input);

        if (!Number.isInteger(count) || count < 1) return -1;

        selected = requests.slice(0, Math.min(count, 100));
    }

    const jids = selected.map(user => user.jid || user.id).filter(Boolean);

    if (!jids.length) return 0;

    await conn.groupRequestParticipantsUpdate(group, jids, action);

    return jids.length;
}

register('approve', ['acceptrequest'], 'Approve join requests', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    const input = String(c.q || '').trim().toLowerCase();

    if (!input) {
        return c.reply(format('📝 ᴀᴘᴘʀᴏᴠᴇ ʀᴇǫᴜᴇsᴛs', [
            '.approve all',
            '.approve 10',
            '.approve 20'
        ]));
    }

    const count = await processRequests(conn, c.from, 'approve', input);

    if (count === -1) {
        return c.reply(format('❌ ɪɴᴠᴀʟɪᴅ ʀᴇǫᴜᴇsᴛ ᴄᴏᴜɴᴛ.'));
    }

    return c.reply(format('✅ ʀᴇǫᴜᴇsᴛs ᴀᴘᴘʀᴏᴠᴇᴅ', [
        `ᴛᴏᴛᴀʟ: ${count}`
    ]));
});

register('reject', ['rejectrequest'], 'Reject join requests', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    const input = String(c.q || '').trim().toLowerCase();

    if (!input) {
        return c.reply(format('📝 ʀᴇᴊᴇᴄᴛ ʀᴇǫᴜᴇsᴛs', [
            '.reject all',
            '.reject 10',
            '.reject 20'
        ]));
    }

    const count = await processRequests(conn, c.from, 'reject', input);

    if (count === -1) {
        return c.reply(format('❌ ɪɴᴠᴀʟɪᴅ ʀᴇǫᴜᴇsᴛ ᴄᴏᴜɴᴛ.'));
    }

    return c.reply(format('✅ ʀᴇǫᴜᴇsᴛs ʀᴇᴊᴇᴄᴛᴇᴅ', [
        `ᴛᴏᴛᴀʟ: ${count}`
    ]));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GROUP POLL
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('poll', [], 'Create a group poll', async (conn, mek, m, c) => {
    if (!await groupOnly(c)) return;

    const args = String(c.q || '').split('|').map(x => x.trim());

    const question = args.shift();
    const options = args.filter(Boolean);

    if (!question || options.length < 2 || options.length > 12) {
        return c.reply(format('📝 ᴘᴏʟʟ ᴜsᴀɢᴇ', [
            '.poll Question | Option 1 | Option 2',
            '2 ᴛᴏ 12 ᴏᴘᴛɪᴏɴs ᴀʟʟᴏᴡᴇᴅ.'
        ]));
    }

    return conn.sendMessage(c.from, {
        poll: {
            name: question,
            values: options,
            selectableCount: 1
        }
    }, { quoted: mek });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DISAPPEARING MESSAGES
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

register('disappear', ['ephemeral'], 'Set disappearing messages', async (conn, mek, m, c) => {
    if (!await adminOnly(c, true)) return;

    const value = String(c.q || '').trim().toLowerCase();

    const durations = {
        off: 0,
        '24h': 86400,
        '7d': 604800,
        '90d': 7776000
    };

    if (!(value in durations)) {
        return c.reply(format('⏱️ ᴅɪsᴀᴘᴘᴇᴀʀɪɴɢ ᴍᴇssᴀɢᴇs', [
            '.disappear off',
            '.disappear 24h',
            '.disappear 7d',
            '.disappear 90d'
        ]));
    }

    await conn.sendMessage(c.from, {
        disappearingMessagesInChat: durations[value]
    });

    return c.reply(format('✅ ᴅɪsᴀᴘᴘᴇᴀʀɪɴɢ sᴇᴛᴛɪɴɢ ᴜᴘᴅᴀᴛᴇᴅ.'));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// BOT LEAVE / GROUP LINK RESET COMPLETE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// Load group participant listeners when this plugin is imported.
// Your index.js must import attachGroupEvents and call it for each socket.
