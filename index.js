const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, Collection, REST, Routes, AttachmentBuilder } = require('discord.js');
require('dotenv').config();
const { restoreVoiceConnections } = require('./voiceManager');
const { describeDatabaseError } = require('./db');
const { handleMusicButton } = require('./musicControls');

const token = process.env.DISCORD_TOKEN?.trim();
if (!token || token === 'PASTE_YOUR_NEW_DISCORD_BOT_TOKEN_HERE') {
  console.error('DISCORD_TOKEN belum diatur. Isi token bot baru di file .env.');
  process.exit(1);
}

const configuredWelcomeChannelId = process.env.WELCOME_CHANNEL_ID?.trim();
const welcomeChannelId = configuredWelcomeChannelId && /^\d{17,20}$/.test(configuredWelcomeChannelId)
  ? configuredWelcomeChannelId
  : '';

// === Auto-Reconnect Configuration ===
const RECONNECT_DELAYS = [5000, 10000, 30000, 60000, 120000]; // Delay bertahap: 5s, 10s, 30s, 1m, 2m
let reconnectAttempt = 0;
let isShuttingDown = false;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    ...(welcomeChannelId ? [GatewayIntentBits.GuildMembers] : [])
  ]
});

client.commands = new Collection();
const commandsArray = [];

const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
  const filePath = path.join(commandsPath, file);
  const command = require(filePath);
  if ('data' in command && 'execute' in command) {
    client.commands.set(command.data.name, command);
    commandsArray.push(command.data.toJSON());
  }
}

client.on('interactionCreate', async interaction => {
  if (interaction.isButton() && interaction.customId.startsWith('music-control:')) {
    try {
      await handleMusicButton(interaction);
    } catch (error) {
      console.error('[MUSIC ERROR] Gagal memproses tombol kontrol musik:', error);
      const replyOptions = {
        content: '❌ Terjadi kesalahan saat menjalankan kontrol musik.',
        ephemeral: true
      };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(replyOptions);
      } else {
        await interaction.reply(replyOptions);
      }
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
  } catch (error) {
    console.error(`Error executing ${interaction.commandName}:`, error);
    const replyOptions = { content: '❌ Terjadi kesalahan saat menjalankan perintah ini.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(replyOptions);
    } else {
      await interaction.reply(replyOptions);
    }
  }
});

if (!welcomeChannelId) {
  console.warn('WELCOME_CHANNEL_ID belum diatur atau tidak valid; welcome/goodbye tidak aktif dan Server Members Intent tidak diminta.');
}

client.on('guildMemberAdd', async member => {
  if (!welcomeChannelId) return;

  try {
    const channel = await member.guild.channels.fetch(welcomeChannelId);
    if (!channel?.isTextBased() || !channel.messages) {
      console.error(`[WELCOME ERROR] Channel ${welcomeChannelId} tidak ditemukan atau bukan text channel.`);
      return;
    }

    await channel.send({
      content: `${member}`,
      embeds: [{
        color: 0x9B59FF,
        title: `Selamat datang di ${member.guild.name}!`,
        description: `Selamat bergabung! Kamu adalah anggota ke-${member.guild.memberCount}.`,
        thumbnail: { url: member.user.displayAvatarURL({ size: 256 }) },
        image: { url: 'attachment://welcome.png' },
        footer: { text: 'Jangan lupa baca peraturan server dan selamat bersenang-senang!' },
        timestamp: new Date().toISOString()
      }],
      files: [
        new AttachmentBuilder(path.join(__dirname, 'assets', 'welcome.png'), { name: 'welcome.png' })
      ],
      allowedMentions: { users: [member.id] }
    });
  } catch (error) {
    console.error(`[WELCOME ERROR] Gagal mengirim welcome message untuk ${member.user.tag}:`, error);
  }
});

client.on('guildMemberRemove', async member => {
  if (!welcomeChannelId) return;

  try {
    const channel = await member.guild.channels.fetch(welcomeChannelId);
    if (!channel?.isTextBased() || !channel.messages) {
      console.error(`[GOODBYE ERROR] Channel ${welcomeChannelId} tidak ditemukan atau bukan text channel.`);
      return;
    }

    await channel.send({
      content: `${member}`,
      embeds: [{
        color: 0x6B39A8,
        title: 'Sampai jumpa lagi!',
        description: `**${member.user.tag}** telah meninggalkan **${member.guild.name}**. Terima kasih sudah menjadi bagian dari komunitas kami!`,
        thumbnail: { url: member.user.displayAvatarURL({ size: 256 }) },
        image: { url: 'attachment://goodbye.png' },
        footer: { text: `Sekarang ada ${member.guild.memberCount} anggota.` },
        timestamp: new Date().toISOString()
      }],
      files: [
        new AttachmentBuilder(path.join(__dirname, 'assets', 'goodbye.png'), { name: 'goodbye.png' })
      ],
      allowedMentions: { users: [member.id] }
    });
  } catch (error) {
    console.error(`[GOODBYE ERROR] Gagal mengirim pesan perpisahan untuk ${member.user.tag}:`, error);
  }
});

client.once('clientReady', async () => {
  console.log(`[BOT READY] Logged in as ${client.user.tag}`);
  reconnectAttempt = 0; // Reset counter saat berhasil konek

  const rest = new REST({ version: '10' }).setToken(token);
  const guildId = process.env.GUILD_ID?.trim();
  const registrationRoute = guildId && /^\d{17,20}$/.test(guildId)
    ? Routes.applicationGuildCommands(client.user.id, guildId)
    : Routes.applicationCommands(client.user.id);

  try {
    if (guildId && /^\d{17,20}$/.test(guildId)) {
      console.log(`Registering ${commandsArray.length} slash commands to server ${guildId}...`);
    } else {
      console.warn('GUILD_ID is missing or invalid; registering commands globally. Global commands may take time to appear.');
    }

    await rest.put(registrationRoute, { body: commandsArray });
    console.log(`Slash commands registered successfully: ${commandsArray.map(command => `/${command.name}`).join(', ')}`);
  } catch (err) {
    console.error('Failed to register slash commands. Check CLIENT_ID, GUILD_ID, bot token, and bot access to the server:', err);
  }

  // Database outage must not turn this async event handler into an unhandled rejection.
  try {
    await restoreVoiceConnections(client);
  } catch (error) {
    console.error(`[VOICE LOCK ERROR] ${describeDatabaseError(error)} Bot tetap online, tetapi Voice Lock tidak dipulihkan.`, error);
  }
});

// === Auto-Reconnect: Saat WebSocket Discord terputus ===
client.on('shardDisconnect', (closeEvent, shardId) => {
  console.warn(`[SHARD ${shardId}] Terputus dari Discord Gateway (code: ${closeEvent.code}). Bot akan mencoba reconnect...`);
});

client.on('shardReconnecting', (shardId) => {
  console.log(`[SHARD ${shardId}] Mencoba reconnect ke Discord Gateway...`);
});

client.on('shardResume', (shardId, replayedEvents) => {
  console.log(`[SHARD ${shardId}] Berhasil resume. ${replayedEvents} event di-replay.`);
  reconnectAttempt = 0;
});

client.on('shardReady', async (shardId) => {
  console.log(`[SHARD ${shardId}] Shard ready.`);
  reconnectAttempt = 0;

  // Re-restore voice connections setelah reconnect
  try {
    await restoreVoiceConnections(client);
  } catch (error) {
    console.error(`[VOICE LOCK ERROR] Gagal restore voice setelah reconnect: ${describeDatabaseError(error)}`);
  }
});

client.on('shardError', (error, shardId) => {
  console.error(`[SHARD ${shardId}] WebSocket error:`, error.message);
});

// === Penanganan error/crash invalidated session – auto-reconnect login ===
client.on('invalidated', () => {
  console.error('[SESSION] Session invalidated oleh Discord. Melakukan login ulang...');
  if (!isShuttingDown) {
    attemptReconnect();
  }
});

/**
 * Auto-reconnect login dengan exponential backoff
 */
function attemptReconnect() {
  if (isShuttingDown) return;

  const delay = RECONNECT_DELAYS[Math.min(reconnectAttempt, RECONNECT_DELAYS.length - 1)];
  reconnectAttempt++;

  console.log(`[RECONNECT] Percobaan ke-${reconnectAttempt}, menunggu ${delay / 1000} detik...`);

  setTimeout(() => {
    if (isShuttingDown) return;

    client.login(token).then(() => {
      console.log('[RECONNECT] Berhasil login kembali ke Discord!');
      reconnectAttempt = 0;
    }).catch(error => {
      console.error(`[RECONNECT] Gagal login: ${error.message}`);
      attemptReconnect(); // Coba lagi
    });
  }, delay);
}

// === Graceful Shutdown (SIGINT & SIGTERM untuk PM2/systemd) ===
function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[SHUTDOWN] Menerima ${signal}. Mematikan bot dengan aman...`);

  // Berikan waktu 10 detik untuk cleanup
  const forceExitTimeout = setTimeout(() => {
    console.error('[SHUTDOWN] Force exit setelah timeout.');
    process.exit(1);
  }, 10000);
  forceExitTimeout.unref();

  try {
    client.destroy();
  } catch (err) {
    console.error('[SHUTDOWN] Error saat destroy client:', err.message);
  }
  console.log('[SHUTDOWN] Bot berhasil dimatikan.');
  process.exit(0);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// === Penanganan Error Global (mencegah crash total) ===
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[UNCAUGHT EXCEPTION]', error);
  // Jangan langsung exit — biarkan PM2 yang handle restart jika perlu
  // Tapi jika error kritis, biarkan crash agar PM2 restart
  if (error.code === 'ERR_SOCKET_CANNOT_SEND' || error.code === 'ECONNRESET') {
    console.warn('[RECOVERY] Error koneksi terdeteksi, bot tetap berjalan...');
    return;
  }
  // Error lain yang tidak dikenal, biarkan crash agar PM2 restart
  console.error('[FATAL] Unrecoverable error. Process akan restart oleh PM2...');
  process.exit(1);
});

// === Login Awal ===
console.log('[STARTUP] Memulai Xyra Bot...');
client.login(token).catch(error => {
  if (error.code === 4014 || /disallowed intents/i.test(error.message || '')) {
    console.error('Discord menolak privileged intent. Jika WELCOME_CHANNEL_ID sudah diisi, aktifkan Server Members Intent di Developer Portal > Bot > Privileged Gateway Intents. Jika tidak memakai welcome/goodbye, kosongkan WELCOME_CHANNEL_ID di .env.');
  } else {
    console.error('Login Discord gagal. Pastikan DISCORD_TOKEN di .env adalah token bot yang valid dan terbaru.');
  }
  console.error(error.message);

  // Coba reconnect jika bukan error token
  if (error.code !== 4014 && !/TOKEN_INVALID/i.test(error.code || '')) {
    console.log('[STARTUP] Mencoba auto-reconnect...');
    attemptReconnect();
  } else {
    process.exitCode = 1;
  }
});
