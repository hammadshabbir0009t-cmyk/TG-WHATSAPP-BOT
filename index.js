import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason
} from '@whiskeysockets/baileys';

import { Telegraf } from 'telegraf';
import pino from 'pino';

const bot = new Telegraf(process.env.BOT_TOKEN);
const OWNER = Number(process.env.OWNER_ID);

let sock;
let pairingRequested = false;

bot.start(ctx => {
  ctx.reply('👑 MR ALONE WA-TG BRIDGE\n\n/connect 923XXXXXXXXX\n/id');
});

bot.command('id', ctx => {
  ctx.reply(`Your Telegram ID: ${ctx.from.id}`);
});

bot.command('connect', async ctx => {
  if (ctx.from.id !== OWNER) return;

  const number = ctx.message.text.split(' ')[1];

  if (!number || !/^\d{10,15}$/.test(number)) {
    return ctx.reply('Use: /connect 923XXXXXXXXX');
  }

  try {
    const { state, saveCreds } =
      await useMultiFileAuthState('./session');

    sock = makeWASocket({
      auth: state,
      logger: pino({ level: 'silent' })
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async ({ qr, connection }) => {
      if (qr && !state.creds.registered && !pairingRequested) {
        pairingRequested = true;

        try {
          const code = await sock.requestPairingCode(number);
          await ctx.reply(`🔐 WhatsApp Pairing Code:\n\n${code}`);
        } catch (error) {
          pairingRequested = false;
          await ctx.reply('Pairing failed. Please try again.');
        }
      }

      if (connection === 'open') {
        await ctx.reply('✅ WhatsApp Connected Successfully!');
      }

      if (connection === 'close') {
        await ctx.reply('⚠️ WhatsApp connection closed.');
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;

      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;

        const jid = msg.key.remoteJid;

        // Group messages are excluded in this initial version.
        if (jid.endsWith('@g.us')) continue;

        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text;

        if (text) {
          await bot.telegram.sendMessage(
            OWNER,
            `📩 WhatsApp Message\n\nFrom: ${jid}\n\n${text}`
          );
        }
      }
    });

  } catch (error) {
    ctx.reply('Error: ' + error.message);
  }
});

bot.launch();
console.log('MR ALONE Bridge Started');
