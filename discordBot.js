
"use strict";

const { Client, GatewayIntentBits } = require("discord.js");
const { addLog } = require("./logger");

const TOKEN = process.env.DISCORD_BOT_TOKEN;
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID;
const MESSAGE = process.env.DISCORD_MESSAGE;

const DELETE_KEYWORDS = (process.env.DISCORD_DELETE_KEYWORDS || "")
  .split(",")
  .map((keyword) => keyword.trim().toLocaleLowerCase())
  .filter(Boolean);

const INTERVAL_MS = 3000;

let client = null;
let sendTimer = null;
let isSending = false;
let stopping = false;

async function sendMessage(channel) {
  if (stopping || isSending) return;

  isSending = true;

  try {
    await channel.send({ content: MESSAGE });
    addLog("[Discord] Message sent successfully.");
  } catch (error) {
    addLog(`[Discord] Message send failed: ${error.message}`);
  } finally {
    isSending = false;

    if (!stopping) {
      sendTimer = setTimeout(() => sendMessage(channel), INTERVAL_MS);
    }
  }
}

async function startDiscordBot() {
  if (!TOKEN && !CHANNEL_ID && !MESSAGE) {
    addLog("[Discord] Disabled: Discord environment variables are not configured.");
    return;
  }

  if (!TOKEN || !CHANNEL_ID || !MESSAGE) {
    addLog("[Discord] Not started: set DISCORD_BOT_TOKEN, DISCORD_CHANNEL_ID, and DISCORD_MESSAGE.");
    return;
  }

  client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });

  // 指定チャンネルの新着メッセージを監視
  client.on("messageCreate", async (message) => {
    if (!DELETE_KEYWORDS.length) return;

    // 指定チャンネル以外とBot自身のメッセージは無視
    if (message.channelId !== CHANNEL_ID || message.author?.bot) return;

    const content = (message.content || "").toLocaleLowerCase();

    const matchedKeyword = DELETE_KEYWORDS.find((keyword) =>
      content.includes(keyword)
    );

    if (!matchedKeyword) return;

    try {
      await message.delete();

      addLog(
        `[Discord] Deleted a message matching a configured keyword in channel ${CHANNEL_ID}.`
      );
    } catch (error) {
      addLog(
        `[Discord] Could not delete a matching message: ${error.message}`
      );
    }
  });

  if (DELETE_KEYWORDS.length) {
    addLog(
      `[Discord] Keyword moderation enabled for ${DELETE_KEYWORDS.length} keyword(s) in channel ${CHANNEL_ID}.`
    );
  } else {
    addLog(
      "[Discord] Keyword moderation disabled: DISCORD_DELETE_KEYWORDS is empty."
    );
  }

  client.on("error", (error) => {
    addLog(`[Discord] Client error: ${error.message}`);
  });

  client.once("ready", async () => {
    addLog(`[Discord] Logged in as ${client.user.tag}.`);

    try {
      const channel = await client.channels.fetch(CHANNEL_ID);

      if (
        !channel ||
        !channel.isTextBased() ||
        typeof channel.send !== "function"
      ) {
        addLog(
          "[Discord] Configured channel is missing or cannot receive messages."
        );
        return;
      }

      addLog(
        `[Discord] Repeating message every ${INTERVAL_MS / 1000} seconds in channel ${CHANNEL_ID}.`
      );

      await sendMessage(channel);
    } catch (error) {
      addLog(
        `[Discord] Could not access configured channel: ${error.message}`
      );
    }
  });

  try {
    await client.login(TOKEN);
  } catch (error) {
    addLog(`[Discord] Login failed: ${error.message}`);
    client.destroy();
    client = null;
  }
}

function stopDiscordBot() {
  stopping = true;

  if (sendTimer) {
    clearTimeout(sendTimer);
    sendTimer = null;
  }

  if (client) {
    client.destroy();
    client = null;
  }
}

module.exports = {
  startDiscordBot,
  stopDiscordBot,
};
